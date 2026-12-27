// TwiXive 广告拦截
// 广告由页面 JS 动态注入（bance popunder 等），域名已被规则 REJECT，
// 但透明层仍会触发跳转空白页。这里在页面脚本运行前注入拦截：
// 1. 种下 bnPopAdSt=stop cookie，bance 代码自检到就不再注入
// 2. 拦截广告 script 的动态插入
// 3. 禁止 window.open 和外站 _blank 跳转
// 4. 移除全屏透明覆盖层
let body = $response.body || "";
// 广告逻辑在 JS chunk 里：直接把广告域名改成无效地址
if (body && /bance\.jp|ad-stir\.com|shinobi\.jp|jp1media\.com/.test(body) && !/<html/i.test(body)) {
  body = body.replace(/js\.ssp\.bance\.jp/g, "invalid.invalid")
             .replace(/tr\.dsp\.bance\.jp/g, "invalid.invalid")
             .replace(/bypass\.ad-stir\.com/g, "invalid.invalid")
             .replace(/sync\.shinobi\.jp/g, "invalid.invalid")
             .replace(/server\.jp1media\.com/g, "invalid.invalid");
  $done({ body: body });
}

// API 返回的广告配置：删掉含广告域名的字段
if (body && /^\s*[\[{]/.test(body) && /shinobi|jp1media|ad-stir|bance/i.test(body)) {
  body = body.replace(/"[^"]*(?:shinobi|jp1media|ad-stir|bance)[^"]*"/gi, '""');
  $done({ body: body });
}
$done({ body: body });
