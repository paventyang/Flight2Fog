/**
 * 合并机场数据，生成 public/airports.js
 *
 * 数据源：
 *  1. ip2location/ip2location-iata-icao（IATA/ICAO/英文名/国家码/经纬度）
 *     https://github.com/ip2location/ip2location-iata-icao  (CC BY-SA 4.0)
 *  2. aszhc/go-faker-cn/data/airports.go（国内机场中文名 / 城市 / 拼音）
 *
 * 输出格式（紧凑分隔符，体积最小）：
 *   window.AIRPORTS = "PEK;ZBAA;Beijing Capital International;北京首都国际机场;北京;BEIJING|..."
 *   记录用 | 分隔，字段用 ; 分隔，顺序 iata;icao;en;zh;city;py（zh/city/py 可空）
 *   英文名结尾冗余的 " Airport" 会被去掉，不影响搜索与展示。
 *
 * 用法：node tools/build-airports.js
 */
const fs = require('fs');
const path = require('path');

const CSV_URL = 'https://raw.githubusercontent.com/ip2location/ip2location-iata-icao/master/iata-icao.csv';
const GO_URL = 'https://raw.githubusercontent.com/aszhc/go-faker-cn/main/data/airports.go';

const CACHE_DIR = path.join(__dirname, '.cache');
const OUT_DIR = path.join(__dirname, '..', 'public');
const OUT_FILE = path.join(OUT_DIR, 'airports.js');

async function fetchText(url, cacheName) {
  const cacheFile = path.join(CACHE_DIR, cacheName);
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const text = await res.text();
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(cacheFile, text, 'utf8');
    return text;
  } catch (e) {
    if (fs.existsSync(cacheFile)) {
      console.warn(`拉取失败（${e.message}），使用本地缓存 ${cacheName}`);
      return fs.readFileSync(cacheFile, 'utf8');
    }
    throw e;
  }
}

/* 人工订正/补充：go-faker 表缺失或名称过时的重要机场
 * [zh, city, pinyin] */
const OVERRIDES = {
  TFU: ['成都天府国际机场', '成都', 'CHENGDU TIANFU'],
  PKX: ['北京大兴国际机场', '北京', 'BEIJING DAXING'],
  TAO: ['青岛胶东国际机场', '青岛', 'QINGDAO JIAODONG'],
  CTU: ['成都双流国际机场', '成都', 'CHENGDU SHUANGLIU'],
  KMG: ['昆明长水国际机场', '昆明', 'KUNMING'],
  NGB: ['宁波栎社国际机场', '宁波', 'NINGBO'],
  DLC: ['大连周水子国际机场', '大连', 'DALIAN'],
  SHE: ['沈阳桃仙国际机场', '沈阳', 'SHENYANG'],
  WUH: ['武汉天河国际机场', '武汉', 'WUHAN'],
  CSX: ['长沙黄花国际机场', '长沙', 'CHANGSHA'],
  HGH: ['杭州萧山国际机场', '杭州', 'HANGZHOU'],
  FOC: ['福州长乐国际机场', '福州', 'FUZHOU'],
  XMN: ['厦门高崎国际机场', '厦门', 'XIAMEN'],
  NKG: ['南京禄口国际机场', '南京', 'NANJING'],
  XIY: ['西安咸阳国际机场', '西安', 'XIAN XIANYANG'],
  URC: ['乌鲁木齐地窝堡国际机场', '乌鲁木齐', 'URUMQI DIWOPU'],
  HAK: ['海口美兰国际机场', '海口', 'HAIKOU'],
  SYX: ['三亚凤凰国际机场', '三亚', 'SANYA'],
  CAN: ['广州白云国际机场', '广州', 'GUANGZHOU BAIYUN'],
  SZX: ['深圳宝安国际机场', '深圳', 'SHENZHEN BAOAN'],
  CKG: ['重庆江北国际机场', '重庆', 'CHONGQING JIANGBEI'],
  PEK: ['北京首都国际机场', '北京', 'BEIJING CAPITAL'],
  PVG: ['上海浦东国际机场', '上海', 'SHANGHAI PUDONG'],
  SHA: ['上海虹桥国际机场', '上海', 'SHANGHAI HONGQIAO'],
  /* 第二批：国内支线民用机场（go-faker 表未收录） */
  BFU: ['蚌埠滕湖机场', '蚌埠', 'BENGBU'],
  WHA: ['芜湖宣州机场', '芜湖', 'WUHU XUANZHOU'],
  LNL: ['陇南成县机场', '陇南', 'LONGNAN'],
  HCJ: ['河池金城江机场', '河池', 'HECHI'],
  YLX: ['玉林福绵机场', '玉林', 'YULIN'],
  LPF: ['六盘水月照机场', '六盘水', 'LIUPANSHUI'],
  WMT: ['遵义茅台机场', '遵义', 'ZUNYI MAOTAI'],
  BAR: ['琼海博鳌国际机场', '琼海', 'QIONGHAI BOAO'],
  BPE: ['秦皇岛北戴河机场', '秦皇岛', 'QINHUANGDAO BEIDAIHE'],
  CDE: ['承德普宁机场', '承德', 'CHENGDE'],
  EHU: ['鄂州花湖机场', '鄂州', 'EZHOU HUAHU'],
  HPG: ['神农架红坪机场', '神农架', 'SHENNONGJIA'],
  WDS: ['十堰武当山机场', '十堰', 'SHIYAN WUDANGSHAN'],
  HCZ: ['郴州北湖机场', '郴州', 'CHENZHOU'],
  YYA: ['岳阳三荷机场', '岳阳', 'YUEYANG'],
  DXJ: ['湘西边城机场', '湘西', 'XIANGXI'],
  HNY: ['衡阳南岳机场', '衡阳', 'HENGYANG'],
  WGN: ['邵阳武冈机场', '邵阳', 'SHAOYANG'],
  SQD: ['上饶三清山机场', '上饶', 'SHANGRAO'],
  DBC: ['白城长安机场', '白城', 'BAICHENG'],
  JIL: ['吉林二台子机场', '吉林', 'JILIN'],
  YSQ: ['松原查干湖机场', '松原', 'SONGYUAN'],
  XEN: ['兴城机场', '兴城', 'XINGCHENG'],
  YKH: ['营口兰旗机场', '营口', 'YINGKOU'],
  AEQ: ['阿鲁科尔沁机场', '赤峰', 'AR HORQIN'],
  HUO: ['霍林河机场', '通辽', 'HUOLINGOL'],
  NZL: ['扎兰屯成吉思汗机场', '呼伦贝尔', 'ZHALANTUN'],
  UCB: ['乌兰察布集宁机场', '乌兰察布', 'ULANQAB'],
  HZA: ['菏泽牡丹机场', '菏泽', 'HEZE'],
  RIZ: ['日照山字河机场', '日照', 'RIZHAO'],
  LFQ: ['临汾尧都机场', '临汾', 'LINFEN'],
  SZH: ['朔州滋润机场', '朔州', 'SHUOZHOU'],
  WUT: ['忻州五台山机场', '忻州', 'XINZHOU'],
  DZH: ['达州金垭机场', '达州', 'DAZHOU JINYA'],
  AHJ: ['红原机场', '阿坝', 'HONGYUAN'],
  BZX: ['巴中恩阳机场', '巴中', 'BAZHONG'],
  GZG: ['甘孜格萨尔机场', '甘孜', 'GARZE'],
  ACF: ['阿拉尔塔里木机场', '阿拉尔', 'ARAL'],
  HQL: ['塔什库尔干机场', '喀什', 'TASHKURGAN'],
  RQA: ['若羌楼兰机场', '若羌', 'RUOQIANG'],
  SHF: ['石河子花园机场', '石河子', 'SHIHEZI'],
  SXJ: ['鄯善机场', '吐鲁番', 'SHANSHAN'],
  TWC: ['图木舒克唐王城机场', '图木舒克', 'TUMUSHUKE'],
  LGZ: ['山南隆子机场', '山南', 'SHANNAN'],
  CWJ: ['沧源佤山机场', '临沧', 'CANGYUAN'],
  JMJ: ['澜沧景迈机场', '普洱', 'LANCANG'],
  NLH: ['宁蒗泸沽湖机场', '丽江', 'NINGLANG'],
  CQW: ['重庆仙女山机场', '重庆', 'CHONGQING XIANNVUSHAN'],
  WSK: ['重庆巫山机场', '重庆', 'CHONGQING WUSHAN'],
  XAI: ['信阳明港机场', '信阳', 'XINYANG'],
  LHK: ['老河口机场', '襄阳', 'LAOHEKOU'],
  SHS: ['沙市机场', '荆州', 'SHASHI'],
  DTU: ['五大连池德都机场', '黑河', 'WUDALIANCHI'],
  FYJ: ['抚远东极机场', '佳木斯', 'FUYUAN'],
  JSJ: ['建三江湿地机场', '佳木斯', 'JIANSANJIANG'],
  YLN: ['依兰机场', '哈尔滨', 'YILAN'],
  HBQ: ['海北祁连机场', '海北', 'HAIBEI'],
  GMQ: ['果洛玛沁机场', '果洛', 'GOLOG'],
  HTT: ['花土沟机场', '海西', 'HUATUGOU'],
  HXD: ['德令哈机场', '海西', 'DELINGHA'],
  QSZ: ['莎车机场', '喀什', 'SHACHE'],
  JBK: ['奇台江布拉克机场', '昌吉', 'QITAI'],
  YTW: ['于田万方机场', '和田', 'YUTIAN'],
  ZFL: ['昭苏天马机场', '伊犁', 'ZHAOSU'],
  DDR: ['定日机场', '日喀则', 'DINGRI'],
  /* 第三批：热门国际枢纽（人工收录常见出境航线机场） */
  SIN: ['新加坡樟宜机场', '新加坡', 'SINGAPORE CHANGI'],
  KUL: ['吉隆坡国际机场', '吉隆坡', 'KUALA LUMPUR'],
  BKK: ['曼谷素万那普机场', '曼谷', 'BANGKOK SUVARNABHUMI'],
  DMK: ['曼谷廊曼国际机场', '曼谷', 'BANGKOK DON MUEANG'],
  HKT: ['普吉国际机场', '普吉', 'PHUKET'],
  MNL: ['马尼拉国际机场', '马尼拉', 'MANILA'],
  CEB: ['宿务麦克坦国际机场', '宿务', 'CEBU'],
  DPS: ['巴厘岛伍拉·赖国际机场', '巴厘岛', 'BALI DPS'],
  CGK: ['雅加达苏加诺-哈达国际机场', '雅加达', 'JAKARTA'],
  SUB: ['泗水朱安达国际机场', '泗水', 'SURABAYA'],
  HAN: ['河内内排国际机场', '河内', 'HANOI'],
  SGN: ['胡志明市新山一国际机场', '胡志明市', 'HO CHI MINH'],
  RGN: ['仰光国际机场', '仰光', 'YANGON'],
  PNH: ['金边国际机场', '金边', 'PHNOM PENH'],
  REP: ['暹粒吴哥国际机场', '暹粒', 'SIEM REAP'],
  VTE: ['万象瓦岱国际机场', '万象', 'VIENTIANE'],
  KIX: ['大阪关西国际机场', '大阪', 'OSAKA KANSAI'],
  ITM: ['大阪伊丹国际机场', '大阪', 'OSAKA ITAMI'],
  NRT: ['东京成田国际机场', '东京', 'TOKYO NARITA'],
  HND: ['东京羽田国际机场', '东京', 'TOKYO HANEDA'],
  FUK: ['福冈国际机场', '福冈', 'FUKUOKA'],
  CTS: ['札幌新千岁国际机场', '札幌', 'SAPPORO'],
  OKA: ['冲绳那霸国际机场', '冲绳', 'OKINAWA NAHA'],
  NGO: ['名古屋中部国际机场', '名古屋', 'NAGOYA'],
  ICN: ['首尔仁川国际机场', '首尔', 'SEOUL INCHEON'],
  GMP: ['首尔金浦国际机场', '首尔', 'SEOUL GIMPO'],
  CJU: ['济州国际机场', '济州', 'JEJU'],
  DXB: ['迪拜国际机场', '迪拜', 'DUBAI'],
  AUH: ['阿布扎比国际机场', '阿布扎比', 'ABU DHABI'],
  DOH: ['多哈哈马德国际机场', '多哈', 'DOHA HAMAD'],
  RUH: ['利雅得哈立德国王国际机场', '利雅得', 'RIYADH'],
  JED: ['吉达阿卜杜勒-阿齐兹国王国际机场', '吉达', 'JEDDAH'],
  IST: ['伊斯坦布尔国际机场', '伊斯坦布尔', 'ISTANBUL'],
  TLV: ['特拉维夫本古里安国际机场', '特拉维夫', 'TEL AVIV'],
  LHR: ['伦敦希思罗国际机场', '伦敦', 'LONDON HEATHROW'],
  LGW: ['伦敦盖特威克机场', '伦敦', 'LONDON GATWICK'],
  CDG: ['巴黎戴高乐国际机场', '巴黎', 'PARIS CDG'],
  ORY: ['巴黎奥利机场', '巴黎', 'PARIS ORLY'],
  FRA: ['法兰克福国际机场', '法兰克福', 'FRANKFURT'],
  MUC: ['慕尼黑国际机场', '慕尼黑', 'MUNICH'],
  AMS: ['阿姆斯特丹史基浦国际机场', '阿姆斯特丹', 'AMSTERDAM SCHIPHOL'],
  ZRH: ['苏黎世国际机场', '苏黎世', 'ZURICH'],
  MXP: ['米兰马尔彭萨国际机场', '米兰', 'MILAN MALPENSA'],
  FCO: ['罗马菲乌米奇诺国际机场', '罗马', 'ROME FIUMICINO'],
  MAD: ['马德里巴拉哈斯机场', '马德里', 'MADRID'],
  BCN: ['巴塞罗那埃尔普拉特机场', '巴塞罗那', 'BARCELONA'],
  VIE: ['维也纳国际机场', '维也纳', 'VIENNA'],
  CPH: ['哥本哈根国际机场', '哥本哈根', 'COPENHAGEN'],
  ARN: ['斯德哥尔摩阿兰达机场', '斯德哥尔摩', 'STOCKHOLM'],
  HEL: ['赫尔辛基万塔机场', '赫尔辛基', 'HELSINKI'],
  JFK: ['纽约约翰·肯尼迪国际机场', '纽约', 'NEW YORK JFK'],
  EWR: ['纽瓦克自由国际机场', '纽约', 'NEWARK'],
  LAX: ['洛杉矶国际机场', '洛杉矶', 'LOS ANGELES'],
  SFO: ['旧金山国际机场', '旧金山', 'SAN FRANCISCO'],
  ORD: ['芝加哥奥黑尔国际机场', '芝加哥', 'CHICAGO OHARE'],
  YYZ: ['多伦多皮尔逊国际机场', '多伦多', 'TORONTO'],
  YVR: ['温哥华国际机场', '温哥华', 'VANCOUVER'],
  SYD: ['悉尼金斯福德·史密斯机场', '悉尼', 'SYDNEY'],
  MEL: ['墨尔本国际机场', '墨尔本', 'MELBOURNE'],
  AKL: ['奥克兰国际机场', '奥克兰', 'AUCKLAND'],
  GUM: ['关岛国际机场', '关岛', 'GUAM'],
};

function parseCsvLine(line) {
  const out = [];
  let cur = '', inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"') {
        if (line[i + 1] === '"') { cur += '"'; i++; } else inQ = false;
      } else cur += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ',') { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

function parseCsv(text) {
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  const rows = [];
  for (const line of lines.slice(1)) {
    const [country_code, region_name, iata, icao, airport, latitude, longitude] = parseCsvLine(line);
    if (!iata) continue;
    rows.push({ iata: iata.trim(), icao: (icao || '').trim(), en: (airport || '').trim(), cc: (country_code || '').trim() });
  }
  return rows;
}

function parseGoZh(text) {
  const map = {};
  const re = /"iata_code=([^,]+),city=([^,]*),icao_code=([^,]*),name=([^,]*),pinyin=([^"]*)"/g;
  let m;
  while ((m = re.exec(text))) {
    const [, iata, city, , name, py] = m;
    map[iata.trim()] = { zh: name.trim(), city: city.trim(), py: py.trim() };
  }
  return map;
}

async function main() {
  const [csvText, goText] = await Promise.all([
    fetchText(CSV_URL, 'iata-icao.csv'),
    fetchText(GO_URL, 'airports.go'),
  ]);

  const rows = parseCsv(csvText);
  const zhMap = parseGoZh(goText);
  for (const [iata, v] of Object.entries(OVERRIDES)) zhMap[iata] = { zh: v[0], city: v[1], py: v[2] };

  const seen = new Set();
  const records = [];
  let withZh = 0, cnWithoutZh = 0;

  for (const r of rows) {
    const code = r.iata.toUpperCase();
    if (seen.has(code)) continue; // 同一三字码去重，保留第一条
    seen.add(code);

    const zh = zhMap[code];
    if (zh) withZh++;
    if (r.cc === 'CN' && !zh) cnWithoutZh++;

    if (zh) {
      records.push([code, r.icao, r.en, zh.zh, zh.city, zh.py]);
    } else {
      records.push([code, r.icao, r.en, '', '', '']);
    }
  }

  const header = `/* 机场码表 · 由 tools/build-airports.js 生成，请勿手改
 * 数据源：https://github.com/ip2location/ip2location-iata-icao (CC BY-SA 4.0)
 * 中文名参考：https://github.com/aszhc/go-faker-cn
 * 格式：记录用 | 分隔，字段用 ; 分隔，顺序 iata;icao;en;zh;city;py（zh/city/py 可空）
 */
window.AIRPORTS = `;
  const rows = records.map(r => {
    const en = String(r[2] || '').replace(/\s+Airport$/i, '').trim();
    return [r[0] || '', r[1] || '', en, r[3] || '', r[4] || '', r[5] || ''].join(';');
  });
  const body = JSON.stringify(rows.join('|'));
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_FILE, header + body + ';\n', 'utf8');

  console.log(`总机场数: ${records.length}`);
  console.log(`含中文名: ${withZh}`);
  console.log(`国内无中文名(回退英文名): ${cnWithoutZh}`);
  console.log(`输出: ${path.relative(process.cwd(), OUT_FILE)} (${(fs.statSync(OUT_FILE).size / 1024).toFixed(0)} KB)`);
}

main().catch(e => { console.error(e); process.exit(1); });
