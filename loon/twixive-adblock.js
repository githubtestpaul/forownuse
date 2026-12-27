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
if (body && /<html/i.test(body)) {
  body = body.replace(/<script[^>]*(?:bance\.jp|ad-stir\.com|shinobi\.jp|jp1media\.com)[^>]*>[\s\S]*?<\/script>/gi, "");
  body = body.replace(/<iframe[^>]*(?:bance\.jp|ad-stir\.com|shinobi\.jp|jp1media\.com)[^>]*>[\s\S]*?<\/iframe>/gi, "");
  const inject = `<script>
    var style = document.createElement('style');
    style.textContent = 'iframe[src*="bance"],iframe[src*="ad-stir"],iframe[src*="shinobi"],iframe[src*="jp1media"],ins.adsbygoogle,[id^="bnc_ad_"],[id*="ad-stir"],[class*="ad-banner"],[class*="banner-ad"]{display:none!important}';
    document.head.appendChild(style);
    document.cookie = "bnPopAdSt=stop; path=/; max-age=31536000";
    window.open = function(){ return null; };
    var AD_RE = /bance\\.jp|ad-stir\\.com|shinobi\\.jp|jp1media\\.com/;
    var _append = Node.prototype.appendChild;
    Node.prototype.appendChild = function(node){
      if (node && node.tagName === 'SCRIPT' && AD_RE.test(node.src || '')) return node;
      if (node && node.tagName === 'IFRAME' && AD_RE.test(node.src || '')) return node;
      return _append.call(this, node);
    };
    var _insert = Node.prototype.insertBefore;
    Node.prototype.insertBefore = function(node, ref){
      if (node && (node.tagName === 'SCRIPT' || node.tagName === 'IFRAME') && AD_RE.test(node.src || '')) return node;
      return _insert.call(this, node, ref);
    };
    document.addEventListener('click', function(e){
      var t = e.target.closest ? e.target.closest('a') : null;
      if (t && t.target === '_blank' && !/twixive\\.net|twimg\\.com|x\\.com|twitter\\.com/.test(t.href)) {
        e.preventDefault(); e.stopPropagation();
      }
    }, true);
    function cleanOverlay(){
      document.querySelectorAll('div,iframe,a').forEach(function(el){
        var s = getComputedStyle(el);
        if (s.position === 'fixed' && parseInt(s.zIndex || 0) > 999 &&
            el.offsetWidth >= innerWidth * 0.9 && el.offsetHeight >= innerHeight * 0.9 &&
            !el.querySelector('img,video')) {
          el.remove();
        }
      });
      document.querySelectorAll('[id^="bnc_ad_"]').forEach(function(el){ el.remove(); });
      document.querySelectorAll('iframe').forEach(function(f){
        if (AD_RE.test(f.src || '')) { var p = f.parentElement; f.remove(); if (p && p.children.length === 0) p.remove(); }
      });
      document.querySelectorAll('img').forEach(function(im){
        if (AD_RE.test(im.src || '')) { var a = im.closest('a'); (a || im).remove(); }
      });
    }
    new MutationObserver(cleanOverlay).observe(document.documentElement, {childList:true, subtree:true});
  <\/script>`;
  // 注入到 head 最前面，赶在页面脚本之前执行
  if (/<head[^>]*>/i.test(body)) body = body.replace(/<head[^>]*>/i, m => m + inject);
  else body = inject + body;
}
$done({ body: body });
