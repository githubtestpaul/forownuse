// TwiXive 广告拦截
let body = $response.body || "";
// 广告逻辑在 JS chunk 里：直接把广告域名改成无效地址
if (body && /bance\.jp|ad-stir\.com|shinobi\.jp|jp1media\.com/.test(body) && !/<html/i.test(body) && !/^\s*[\[{]/.test(body)) {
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
// 页面注入：只种 cookie 和禁弹窗，不动 DOM 结构
if (body && /<html/i.test(body)) {
  const inject = `<script>document.cookie="bnPopAdSt=stop; path=/; max-age=31536000";window.open=function(){return null;}<\/script>`;
  if (/<head[^>]*>/i.test(body)) body = body.replace(/<head[^>]*>/i, m => m + inject);
}
$done({ body: body });
