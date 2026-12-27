// 今日油价（Loon 版，改自 Quantumult 脚本，原作者 @RS0485 / Toperlock）
// 插件参数：REGION 省份 / CITY 城市 / BRAND 优惠品牌 / CRONEXP 运行时间
let args = {};
if (typeof $argument === "object" && $argument) args = $argument;
else if (typeof $argument === "string" && $argument) { try { args = JSON.parse($argument); } catch (e) {} }
const region = String(args.REGION || "hainan");
const city = String(args.CITY || "海口市");
const brand = String(args.BRAND || "gulf"); // gulf 海湾 / shell 壳牌 / any 不限品牌 / none 不查优惠
const query_addr = "http://m.qiyoujiage.com/" + region + ".shtml";
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

function get(url, direct) {
  return new Promise((resolve) => {
    const opt = { url: url, timeout: 10000, headers: { referer: "http://m.qiyoujiage.com/", "user-agent": UA } };
    if (direct) opt.node = "DIRECT"; // 脚本直连数据源，不影响浏览器走代理规则（避免弹窗广告）
    $httpClient.get(opt, (err, resp, body) => resolve({ err: err, status: resp ? (resp.status || resp.statusCode) : 0, body: body }));
  });
}

// 小熊油耗城市页：筛品牌优惠站，取最便宜一家；无则返回当地普遍优惠价
async function fetchDiscount() {
  if (brand === "none") return "";
  const url = "https://www.xiaoxiongyouhao.com/fprice/cityprice.php?city=" + encodeURIComponent(city);
  let r = await get(url, false);
  if (r.err || !r.body) r = await get(url, false);
  if (r.err || !r.body) { console.log("优惠价请求失败 err=" + r.err); return ""; }
  const html = r.body;
  const table = html.match(/id="discount-rank-table"[\s\S]*?<\/table>/);
  const rows = [];
  if (table) {
    const re = /<tr>\s*<td>\d+<\/td>\s*<td>([^<]*)<\/td>[\s\S]*?<a[^>]*>([^<]+)<\/a>[\s\S]*?<td>\d+<\/td>\s*<td>([\d.]+)<\/td>/g;
    let m;
    while ((m = re.exec(table[0])) !== null) rows.push({ district: m[1].trim(), name: m[2].trim(), price: parseFloat(m[3]) });
  }
  const kw = brand === "gulf" ? /海湾|Gulf/i : brand === "shell" ? /壳牌|Shell/i : null;
  const brandName = brand === "gulf" ? "海湾石油" : brand === "shell" ? "壳牌" : "";
  const hit = kw ? rows.filter(x => kw.test(x.name)) : rows;
  console.log(city + " 优惠排名 " + rows.length + " 家，" + (brandName || "不限") + "命中 " + hit.length + " 家");
  if (hit.length) {
    hit.sort((a, b) => a.price - b.price);
    const s = hit[0];
    return "\n" + (brandName || "最优惠") + " " + s.name + "(" + s.district + ") 92# " + s.price.toFixed(2) + " 元/L";
  }
  // 优惠排名无该品牌：去人气排名找该品牌站点页，抓实测价
  if (kw) {
    const pop = html.match(/id="popular-rank-table"[\s\S]*?<\/table>/);
    const stations = [];
    if (pop) {
      const re2 = /<a href="\/station\/station_home\.php\?rid=(\d+)">([^<]+)<\/a>/g;
      let mm;
      while ((mm = re2.exec(pop[0])) !== null) if (kw.test(mm[2])) stations.push({ rid: mm[1], name: mm[2].trim() });
    }
    console.log(city + " 人气排名中" + brandName + "站 " + stations.length + " 家");
    let best = null;
    for (const st of stations.slice(0, 3)) {
      const sr = await get("https://www.xiaoxiongyouhao.com/station/station_home.php?rid=" + st.rid, false);
      if (sr.body) {
        const pm = sr.body.match(/车友实测价[\s\S]{0,80}?([\d.]+)\s*元\/升/);
        if (pm) { const price = parseFloat(pm[1]); if (!best || price < best.price) best = { name: st.name, price: price }; }
      }
    }
    if (best) return "\n" + brandName + " " + best.name + " 92# " + best.price.toFixed(2) + " 元/L(站点实测)";
  }
  // 无该品牌站：显示当地普遍优惠价
  const common = html.match(/92#<\/td>\s*<td>([\d.]+)<\/td>\s*<td>([\d.]+)<\/td>/) || html.match(/92#\s*([\d.]+)\s*([\d.]+)/);
  if (common) return "\n" + city + "无" + brandName + "优惠数据，普遍优惠价 92# " + common[2] + " 元/L";
  return brandName ? "\n" + city + "暂无" + brandName + "优惠数据" : "";
}

(async () => {
  let r = await get(query_addr, true);
  if (r.err || !r.body) { console.log("first fetch failed err=" + r.err + " status=" + r.status + ", retrying"); r = await get(query_addr, true); }
  // 直连返回的是广告 iframe 包装页，真实内容在 iframe 地址里
  if (r.body) {
    const iframe = r.body.match(/<iframe[^>]*src="([^"]+)"/);
    if (iframe) { console.log("following iframe wrapper"); r = await get(iframe[1], true); }
  }
  if (r.err || !r.body) {
    console.log("油价请求失败: " + query_addr + " err=" + r.err);
    $notification.post("⛽ 油价查询", "请求失败", "数据源暂时无法访问，请稍后再试");
    return $done();
  }
  const data = r.body;
  const reg_price = /<dl>[\s\S]+?<dt>(.*油)<\/dt>[\s\S]+?<dd>(.*)\(元\)<\/dd>/gm;
  const prices = [];
  let m;
  while ((m = reg_price.exec(data)) !== null) {
    if (m.index === reg_price.lastIndex) reg_price.lastIndex++;
    prices.push({ name: m[1], value: m[2] + " 元/L" });
  }
  let adjust_date = "", adjust_trend = "", adjust_value = "";
  const tip = data.match(/<div class="tishi"> <span>(.*)<\/span><br\/>([\s\S]+?)<br\/>/);
  if (tip && tip.length === 3) {
    adjust_date = tip[1].split("价")[1].slice(0, -2);
    adjust_value = tip[2];
    adjust_trend = (adjust_value.indexOf("下调") > -1 || adjust_value.indexOf("下跌") > -1) ? "↓" : "↑";
    const vm = adjust_value.match(/([\d\.]+)元\/升-([\d\.]+)元\/升/);
    if (vm) adjust_value = vm[1] + "-" + vm[2] + "元/L";
    else { const vm2 = adjust_value.match(/[\d\.]+元\/吨/); if (vm2) adjust_value = vm2[0]; }
  }
  console.log(region + " 解析到 " + prices.length + " 条油价");
  if (prices.length !== 4) {
    $notification.post("⛽ 油价查询", "解析失败", "解析到 " + prices.length + " 条，请检查数据源");
  } else {
    let content = prices.map(p => p.name + "\t" + p.value).join("\n");
    try { content += await fetchDiscount(); } catch (e) { console.log("优惠价异常 " + e); }
    $notification.post("⛽ 油价查询", adjust_date + "\t" + adjust_trend + " " + adjust_value, content);
  }
  $done();
})();
