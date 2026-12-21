/**
 * 航迹开雾 · Flight2Fog —— Cloudflare Worker（页面 + 接口同源部署）
 *
 * 路由：
 *   /api/track  → 本文件处理，转发飞常准 MCP
 *   其它路径     → 交给静态资源（public/index.html 等）
 *
 * 因为页面和接口同源，正常情况下根本不会触发 CORS。下面的来源判断只用于
 * 两种情况：本地用 file:// 双击打开调试、以及你想额外放行别的域名。
 *
 * 零存储：不写 KV / D1 / R2，不打日志。Key 只在单次请求的内存里存在。
 */

// file:// 双击打开时 Origin 是字符串 "null"。本地调试需要放行；
// 页面分享出去后可以改成 false。
const ALLOW_NULL_ORIGIN = true;

// 需要额外放行的域名（同源永远自动放行，不用写在这里）
const EXTRA_ORIGINS = [
  // "https://your-name.pages.dev",
];

const UPSTREAM = "https://c-gw.variflight.com/chat_message/mcp/api";
const PROTOCOL = "2025-03-26";
const SESSION_TTL = 10 * 60 * 1000;
const API_PATH = "/api/track";

/** keyHash -> { sid, exp } */
const sessions = new Map();

function normalizeOrigin(value) {
  return String(value || "").trim().replace(/\/+$/, "").toLowerCase();
}

function isAllowed(origin, requestUrl) {
  const o = normalizeOrigin(origin);
  if (!o) return true; // 非浏览器客户端（curl 等）没有 Origin
  if (o === normalizeOrigin(requestUrl.origin)) return true; // 同源：本地 localhost 与线上域名都自动放行
  if (o === "null") return ALLOW_NULL_ORIGIN;               // file:// 打开
  return EXTRA_ORIGINS.some((item) => normalizeOrigin(item) === o);
}

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": normalizeOrigin(origin) || "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function hashKey(key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function jsonOut(payload, status, origin) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders(origin),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function parseBody(text, contentType) {
  const t = (text || "").trim();
  if (!t) return null;
  try {
    return JSON.parse(t);
  } catch (_) {}
  if (contentType.includes("event-stream") || t.startsWith("data:")) {
    const lines = t.split(/\r?\n/).filter((l) => l.startsWith("data:"));
    for (let i = lines.length - 1; i >= 0; i--) {
      const chunk = lines[i].slice(5).trim();
      if (!chunk || chunk === "[DONE]") continue;
      try {
        return JSON.parse(chunk);
      } catch (_) {}
    }
  }
  return null;
}

async function callUpstream(key, payload, sessionId) {
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    Authorization: "Bearer " + key,
  };
  if (sessionId) {
    headers["Mcp-Session-Id"] = sessionId;
    headers["MCP-Protocol-Version"] = PROTOCOL;
  }

  const res = await fetch(UPSTREAM, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  return {
    status: res.status,
    sessionId: res.headers.get("mcp-session-id"),
    parsed: parseBody(text, res.headers.get("content-type") || ""),
    text,
  };
}

async function openSession(key) {
  const h = hashKey(key);
  const cached = sessions.get(h);
  if (cached && cached.exp > Date.now()) return cached.sid;

  const r = await callUpstream(key, {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: PROTOCOL,
      capabilities: {},
      clientInfo: { name: "flight2fog-worker", version: "1.0" },
    },
  });

  if (r.status === 401 || r.status === 403) {
    throw { code: "AUTH", status: r.status, message: "MCP Key 无效或已过期" };
  }
  if (r.status < 200 || r.status >= 300) {
    throw { code: "HANDSHAKE", status: r.status, message: "握手失败：" + r.text.slice(0, 300) };
  }
  if (!r.sessionId) {
    throw { code: "NO_SESSION", status: r.status, message: "服务端没有下发会话标识" };
  }

  sessions.set(h, { sid: r.sessionId, exp: Date.now() + SESSION_TTL });

  try {
    await callUpstream(key, { jsonrpc: "2.0", method: "notifications/initialized" }, r.sessionId);
  } catch (_) {}

  return r.sessionId;
}

async function callTool(key, toolName, args) {
  const body = {
    jsonrpc: "2.0",
    id: 2,
    method: "tools/call",
    params: { name: toolName, arguments: args },
  };

  let sid = await openSession(key);
  let r = await callUpstream(key, body, sid);

  const stale = r.status === 404 || (r.status === 400 && /session/i.test(r.text || ""));
  if (stale) {
    sessions.delete(hashKey(key));
    sid = await openSession(key);
    r = await callUpstream(key, body, sid);
  }

  if (r.status === 401 || r.status === 403) {
    throw { code: "AUTH", status: r.status, message: "MCP Key 无效或已过期" };
  }
  if (r.status < 200 || r.status >= 300) {
    const detail =
      (r.parsed && (r.parsed.message || (r.parsed.error && r.parsed.error.message))) ||
      r.text.slice(0, 300) ||
      "上游返回 " + r.status;
    throw { code: "UPSTREAM", status: r.status, message: detail };
  }
  if (!r.parsed) throw { code: "BAD_BODY", status: r.status, message: "上游响应无法解析" };
  if (r.parsed.error) {
    throw { code: "RPC", status: r.status, message: r.parsed.error.message || JSON.stringify(r.parsed.error) };
  }

  // 工具级失败（HTTP 仍是 200）：额度用完、参数不匹配等都会走到这里，
  // 必须靠 result.isError 判断，否则会被上层当成"查到了但结果为空"。
  const result = r.parsed.result;
  if (result && result.isError) {
    const errObj = (result.structuredContent && result.structuredContent.error) || {};
    const textParts = (result.content || [])
      .filter((c) => c && c.type === "text")
      .map((c) => c.text)
      .filter((t) => t && !t.startsWith("结果数据"));
    const detail = errObj.message || textParts.join(" ") || "飞常准工具执行失败";
    const isQuota = /额度|quota|Pro\+/i.test(detail);
    throw { code: isQuota ? "QUOTA" : "TOOL_ERROR", status: r.status, message: detail };
  }
  return result;
}

async function handleApi(request, origin) {
  if (!isAllowed(origin, new URL(request.url))) {
    return jsonOut({ ok: false, code: "ORIGIN", message: "来源不在白名单：" + (origin || "(无 Origin)") }, 403, origin);
  }
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (request.method !== "POST") {
    return jsonOut({ ok: false, message: "只接受 POST" }, 405, origin);
  }

  let body;
  try {
    body = await request.json();
  } catch (_) {
    return jsonOut({ ok: false, code: "BAD_REQUEST", message: "请求体不是合法 JSON" }, 400, origin);
  }

  const key = String(body.key || "").trim();
  const fnum = String(body.fnum || "").trim().toUpperCase();
  const dep = String(body.dep || "").trim().toUpperCase();
  const arr = String(body.arr || "").trim().toUpperCase();
  const date = String(body.date || "").trim();
  const isFull = body.isFull === 1 || body.isFull === "1" ? 1 : 0;

  if (!key) return jsonOut({ ok: false, code: "NO_KEY", message: "缺少 key" }, 400, origin);
  if (!fnum || !dep || !arr || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return jsonOut({ ok: false, code: "BAD_PARAMS", message: "航班号 / 出发 / 到达 / 日期（yyyy-MM-dd）必须齐全" }, 400, origin);
  }

  try {
    const result =
      body.tool === "getFlightTrackLine"
        ? await callTool(key, "getFlightTrackLine", { flightStr: `${fnum}_${dep}_${arr}_${date}_0` })
        : await callTool(key, "getFlightTrackDetail", { fnum, dep, arr, date, isFull });
    return jsonOut({ ok: true, result }, 200, origin);
  } catch (err) {
    return jsonOut(
      { ok: false, code: err.code || "UNKNOWN", status: err.status || 0, message: err.message || String(err) },
      err.code === "AUTH" ? 401 : 502,
      origin
    );
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";

    if (url.pathname === API_PATH) return handleApi(request, origin);

    // 其余请求交给静态资源（public/ 目录）
    return env.ASSETS.fetch(request);
  },
};
