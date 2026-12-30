// cosxive去广告（Egern 版，由 Loon cosxive-adblock.js 转换）
// 逻辑与原版一致：JS chunk 里把广告域名中和为 invalid.invalid；
// HTML 页面注入 bnPopAdSt=stop cookie + 禁 window.open + CSS 隐藏广告容器 + MutationObserver 持续清理广告 iframe。
// 绝不改写 API JSON（Next.js 数据，改了会崩页面）：以 { 或 [ 开头的 body 直接透传。
// 复制原响应头到普通对象（ctx.response.headers 是 Headers 对象），
// 并删掉会与改写后 body 不一致的头；stripCsp 时同时剥离 CSP 头。
function copyHeaders(ctx, stripCsp) {
  const out = {};
  const h = ctx.response.headers;
  const put = (k, v) => {
    const lk = String(k).toLowerCase();
    if (lk === "content-length" || lk === "content-encoding") return;
    if (stripCsp && lk.indexOf("content-security-policy") !== -1) return;
    out[k] = v;
  };
  if (h && typeof h.forEach === "function") h.forEach((v, k) => put(k, v));
  else if (h) Object.keys(h).forEach((k) => put(k, h[k]));
  return out;
}

export default async function (ctx) {
  const ct = ((ctx.response.headers && ctx.response.headers.get && ctx.response.headers.get("content-type")) || "").toLowerCase();
  if (ct && /^(image|video|audio|font)\//.test(ct)) return;
  let body = "";
  try { body = await ctx.response.text(); } catch (e) { return; }
  if (!body) return;
  // 广告逻辑在 JS chunk 里：直接把广告域名改成无效地址（跳过 HTML 与 JSON）
  if (/bance\.jp|ad-stir\.com|shinobi\.jp|jp1media\.com/.test(body) && !/<html/i.test(body) && !/^\s*[\[{]/.test(body)) {
    body = body.replace(/js\.ssp\.bance\.jp/g, "invalid.invalid")
               .replace(/tr\.dsp\.bance\.jp/g, "invalid.invalid")
               .replace(/bypass\.ad-stir\.com/g, "invalid.invalid")
               .replace(/sync\.shinobi\.jp/g, "invalid.invalid")
               .replace(/server\.jp1media\.com/g, "invalid.invalid");
    return { status: ctx.response.status, headers: copyHeaders(ctx, false), body: body };
  }
  // 页面注入：cookie + 禁弹窗 + CSS 隐藏广告容器
  if (/<html/i.test(body)) {
    const inject = `<script>document.cookie="bnPopAdSt=stop; path=/; max-age=31536000";window.open=function(){return null;};(function(){var kill=function(){document.querySelectorAll('iframe,[id^="bnc_ad_"]').forEach(function(f){var s=f.src||'';if(f.id&&f.id.indexOf('bnc_ad_')===0){f.remove();return;}if(/bance|ad-stir|shinobi|jp1media/.test(s)||(!s&&f.offsetHeight>0&&f.offsetHeight<400)){var p=f.parentElement;f.remove();if(p&&p.children.length===0)p.remove();}});};new MutationObserver(kill).observe(document.documentElement,{childList:true,subtree:true});setInterval(kill,1000);})();<\/script><style>iframe[src*="bance"],iframe[src*="ad-stir"],iframe[src*="shinobi"],iframe[src*="jp1media"],[id^="bnc_ad_"]{display:none!important}</style>`;
    if (/<head[^>]*>/i.test(body)) {
      body = body.replace(/<head[^>]*>/i, (m) => m + inject);
      return { status: ctx.response.status, headers: copyHeaders(ctx, false), body: body };
    }
  }
  // 其余（JSON/无 head 的页面等）透传
}
