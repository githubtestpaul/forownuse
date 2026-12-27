// TwiXive 广告拦截
if (/<html/i.test(body)) $notification.post("TwiXive去广告已运行","",($request.url||"").slice(0,80)+" len="+body.length);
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
// 页面注入：cookie + 禁弹窗 + CSS 隐藏广告容器
if (body && /<html/i.test(body)) {
  const inject = `<script>document.cookie="bnPopAdSt=stop; path=/; max-age=31536000";window.open=function(){return null;}<\/script><style>iframe[src*="bance"],iframe[src*="ad-stir"],iframe[src*="shinobi"],iframe[src*="jp1media"],[id^="bnc_ad_"]{display:none!important}</style>`;
  if (/<head[^>]*>/i.test(body)) body = body.replace(/<head[^>]*>/i, m => m + inject);
}
$done({ body: body });
