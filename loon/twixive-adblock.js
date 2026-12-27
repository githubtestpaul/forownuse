// TwiXive 广告拦截：去掉广告脚本标签 + 注入弹窗拦截
// 广告域名（bance.jp / ad-stir.com / shinobi.jp / jp1media.com）已被规则 REJECT，
// 但页面内嵌脚本仍会 window.open 出空白页，这里从源头掐掉。
let body = $response.body || "";
if (body && /<html/i.test(body)) {
  // 删除广告相关 script / iframe 标签
  body = body.replace(/<script[^>]*(?:bance\.jp|ad-stir\.com|shinobi\.jp|jp1media\.com)[^>]*>[\s\S]*?<\/script>/gi, "");
  body = body.replace(/<iframe[^>]*(?:bance\.jp|ad-stir\.com|shinobi\.jp|jp1media\.com)[^>]*>[\s\S]*?<\/iframe>/gi, "");
  // 注入弹窗拦截：禁止 window.open，移除全屏透明点击层
  const inject = `<script>
    window.open = function(){ return null; };
    document.addEventListener('click', function(e){
      var t = e.target;
      if (t && t.tagName === 'A' && t.target === '_blank' && !/twixive\\.net|twimg\\.com|x\\.com|twitter\\.com/.test(t.href)) {
        e.preventDefault(); e.stopPropagation();
      }
    }, true);
    new MutationObserver(function(){
      document.querySelectorAll('a[target="_blank"]').forEach(function(a){
        if (!/twixive\\.net|twimg\\.com|x\\.com|twitter\\.com/.test(a.href)) a.removeAttribute('target');
      });
    }).observe(document.documentElement, {childList:true, subtree:true});
  <\/script>`;
  body = body.replace(/<\/head>/i, inject + "</head>");
}
$done({ body: body });
