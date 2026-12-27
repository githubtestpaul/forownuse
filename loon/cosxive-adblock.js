// TwiXive / cosxive 广告拦截
let body = $response.body || "";
const url = ($request && $request.url) || "";
const isCosxive = /cosxive\.net/.test(url);

// 广告逻辑在 JS chunk 里：直接把广告域名改成无效地址
if (body && /bance\.jp|ad-stir\.com|shinobi\.jp|jp1media\.com/.test(body) && !/<html/i.test(body) && !/^\s*[\[{]/.test(body)) {
  body = body.replace(/js\.ssp\.bance\.jp/g, "invalid.invalid")
             .replace(/tr\.dsp\.bance\.jp/g, "invalid.invalid")
             .replace(/bypass\.ad-stir\.com/g, "invalid.invalid")
             .replace(/sync\.shinobi\.jp/g, "invalid.invalid")
             .replace(/server\.jp1media\.com/g, "invalid.invalid");
  $done({ body: body });
}
// 页面注入：cookie + 禁弹窗 + CSS 隐藏广告容器（TwiXive 与 cosxive 共用）
if (body && /<html/i.test(body)) {
  const inject = `<script>document.cookie="bnPopAdSt=stop; path=/; max-age=31536000";window.open=function(){return null;};(function(){var kill=function(){document.querySelectorAll('iframe,[id^="bnc_ad_"]').forEach(function(f){var s=f.src||'';if(f.id&&f.id.indexOf('bnc_ad_')===0){f.remove();return;}if(/bance|ad-stir|shinobi|jp1media/.test(s)||(!s&&f.offsetHeight>0&&f.offsetHeight<400)){var p=f.parentElement;f.remove();if(p&&p.children.length===0)p.remove();}});};new MutationObserver(kill).observe(document.documentElement,{childList:true,subtree:true});setInterval(kill,1000);})();<\/script><style>iframe[src*="bance"],iframe[src*="ad-stir"],iframe[src*="shinobi"],iframe[src*="jp1media"],[id^="bnc_ad_"]{display:none!important}</style>`;
  if (/<head[^>]*>/i.test(body)) body = body.replace(/<head[^>]*>/i, m => m + inject);
}
$done({ body: body });
