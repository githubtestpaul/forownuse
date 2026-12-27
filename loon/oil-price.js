// 今日油价（Loon 版，改自 Quantumult 脚本，原作者 @RS0485 / Toperlock）
// 插件参数：REGION 地区 / CRONEXP 运行时间
const args = (typeof $argument === "object" && $argument) ? $argument : {};
const region = String(args.REGION || "hainan");
const query_addr = "http://m.qiyoujiage.com/" + region + ".shtml";

function fetchOnce(url) {
  return new Promise((resolve) => {
    $httpClient.get({
      url: url || query_addr,
      node: "DIRECT", // 脚本直连数据源，不影响浏览器走代理规则（避免弹窗广告）
      timeout: 10000,
      headers: {
        referer: "http://m.qiyoujiage.com/",
        "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
      }
    }, (err, resp, body) => resolve({ err: err, status: resp ? (resp.status || resp.statusCode) : 0, body: body }));
  });
}

(async () => {
  let r = await fetchOnce();
  if (r.err || !r.body) { console.log("first fetch failed err=" + r.err + " status=" + r.status + ", retrying"); r = await fetchOnce(); }
  // 直连返回的是广告 iframe 包装页，真实内容在 iframe 地址里
  if (r.body) {
    const iframe = r.body.match(/<iframe[^>]*src="([^"]+)"/);
    if (iframe) { console.log("following iframe wrapper"); r = await fetchOnce(iframe[1]); }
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
    const content = prices.map(p => p.name + "\t" + p.value).join("\n");
    $notification.post("⛽ 油价查询", adjust_date + "\t" + adjust_trend + " " + adjust_value, content);
  }
  $done();
})();
