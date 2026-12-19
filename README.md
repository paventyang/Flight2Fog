# 航迹开雾 · Flight2Fog

> GPX generator for Fog of World.

把航班轨迹转成迷雾世界（Fog of World）可导入的 GPX。静态页面 + 一个 Cloudflare Worker：Worker 只负责转发飞常准 MCP，轨迹增密与导出全部在浏览器里完成，服务端不存储数据。

![界面截图](界面截图.png)

## 使用

1. 填入飞常准 [MCP Key](https://app.variflight.com/html/mcp/)（可勾选「记住 Key」，仅存本机 localStorage）。
2. 填航班号、出发 / 到达机场、日期。机场支持中文、拼音或三字码模糊搜索，也可直接手填三字码。
3. 下载 GPX → 传到手机 → 用世界迷雾导入。

已有 KML 文件的话用页面里的「KML 转 GPX」，可直接转换或轨迹增密后转换，不消耗额度。

## 自己部署

需要 Node 20+ 与一个 Cloudflare 账号。

```bash
npm install
npx wrangler login
npm run dev      # 本地 http://localhost:8787，行为与线上一致
npm run deploy   # 部署到 Cloudflare
```

Worker 名称在 `wrangler.toml`，默认 `flight2fog`，部署后地址形如 `https://flight2fog.<你的子域>.workers.dev`。

也可以把仓库连到 Cloudflare Workers Builds，每次 push 自动构建：部署命令 `npx wrangler deploy`，根目录 `/`。

## 接口

`POST /api/track`，供自定义前端调用：

```json
{ "key": "MCP Key", "fnum": "MU5107", "dep": "SHA", "arr": "PEK", "date": "2026-10-25", "isFull": 1 }
```

成功返回 `{ "ok": true, "result": ... }`，结构与飞常准 `tools/call` 一致；失败返回 `{ "ok": false, "code": "...", "message": "..." }`。

## 配置

- **MCP Key** 由用户在页面填写，不要写进代码或提交仓库。
- `ALLOW_NULL_ORIGIN`：允许 `file://` 双击打开调试，站点公开后可设为 `false`。
- `EXTRA_ORIGINS`：除同源外额外放行的域名，一般留空。

## 数据与许可

机场码表由 `node tools/build-airports.js` 生成，来源 [ip2location/ip2location-iata-icao](https://github.com/ip2location/ip2location-iata-icao)（CC BY-SA 4.0）与 [aszhc/go-faker-cn](https://github.com/aszhc/go-faker-cn)，中文名为人工订正。

本项目以 [MIT License](./LICENSE) 开源。
