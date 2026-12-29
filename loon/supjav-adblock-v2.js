// SupJav 去弹窗 v2：覆盖播放器 iframe 域名 supremejav.com：禁用 window.open 弹窗、拦截透明点击层、剥离 CSP 让注入脚本执行
let body = $response.body || "";
let headers = $response.headers || {};
Object.keys(headers).forEach(k => { if (/content-security-policy/i.test(k)) delete headers[k]; });
body = body.replace(/<meta[^>]+content-security-policy[^>]*>/gi, "");

if (body && /<html/i.test(body)) {
  const inject = `<script>(function(){
    window.open = function(){ return null; };
    var AD = /exoclick|traffichaus|tsyndicate|runative|bluetrafficstream|mnaspm|evsishere|greentrafsa|brigadedelegatesandbox|pinkyplayground|gamesfactory|rtmark|stripchat|chapturist/i;
    var kill = function(){
      document.querySelectorAll('iframe').forEach(function(f){
        if (AD.test(f.src || '')) { var p=f.parentElement; f.remove(); if(p&&p.children.length===0)p.remove(); }
      });
      document.querySelectorAll('a[href^="http"]').forEach(function(a){
        if (AD.test(a.href || '')) a.removeAttribute('href');
      });
    };
    // 透明遮罩点击劫持：点击落在无内容的大面积层时拦截并移除
    document.addEventListener('click', function(ev){
      var t = ev.target;
      if (t && (t.tagName === 'DIV' || t.tagName === 'A') && !t.textContent.trim() && !t.querySelector('video,img') && t.getBoundingClientRect().width > innerWidth*0.7) {
        ev.preventDefault(); ev.stopPropagation(); t.remove();
      }
      var a = t && t.closest ? t.closest('a') : null;
      if (a && AD.test(a.href || '')) { ev.preventDefault(); ev.stopPropagation(); }
    }, true);
    if (document.documentElement) new MutationObserver(kill).observe(document.documentElement,{childList:true,subtree:true});
    setInterval(kill, 1000);
    document.addEventListener('DOMContentLoaded', kill);
    window.addEventListener('load', kill);
  })();<\/script>`;
  if (/<head[^>]*>/i.test(body)) body = body.replace(/<head[^>]*>/i, m => m + inject);
  else if (/<body[^>]*>/i.test(body)) body = body.replace(/<body[^>]*>/i, m => m + inject);
}
$done({ body: body, headers: headers });
