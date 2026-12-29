// 韩国站去广告 v2（迭代1）：禁弹窗 + 隐藏自托管横幅/弹窗层 + 站外图链横幅 + 广告联盟 iframe
// 依据：88站首轮审计——广告多为站内托管横幅图(/banner/ /popup/ /data/banners/ 等)链接站外赌场，域名REJECT拦不住图，靠脚本隐藏
let body = $response.body || "";

if (body && /<html/i.test(body)) {
  const inject = `<script>(function(){
    window.open = function(){ return null; };
    var AD = /exoclick|juicyads|trafficjunky|adsterra|popads|propeller|hilltopads|clickadu|adcash|ero-advertising|trafficfactory|plugrush|adnium|tsyndicate|realsrv|magsrv|adsco|bance|ad-stir|shinobi|jp1media/i;
    var BANNER_PATH = /\\/(banner|banners|popup|popups|admin_banner|main_sub_banners|newwin)\\/|banner[^/]*\\.(gif|jpg|png|webp)/i;
    var host = location.hostname;
    var kill = function(){
      document.querySelectorAll('iframe').forEach(function(f){
        if (AD.test(f.src || '')) { var p=f.parentElement; f.remove(); if(p&&p.children.length===0)p.remove(); }
      });
      // 横幅/弹窗容器
      document.querySelectorAll('[class*="banner"],[id*="banner"],[class*="popup"],[id*="popup"],[class*="float-ad"],[class*="ad-wrap"],[class*="ad_wrap"],ins.adsbygoogle').forEach(function(e){
        if (e.querySelector('video')) return;
        e.style.display = 'none';
      });
      // 图片路径带 banner/popup 的图及其链接
      document.querySelectorAll('img').forEach(function(img){
        var s = img.src || img.getAttribute('data-src') || '';
        if (BANNER_PATH.test(s)) {
          var a = img.closest('a');
          (a || img).style.display = 'none';
        }
      });
      // 站外图链横幅：链接指向站外、内含图片、且图片宽幅(横幅比例)或带推广参数
      document.querySelectorAll('a[href^="http"]').forEach(function(a){
        try {
          var u = new URL(a.href);
          if (u.hostname === host) return;
          var img = a.querySelector('img');
          if (!img) return;
          var wide = img.naturalWidth >= 300 && img.naturalWidth / Math.max(img.naturalHeight,1) >= 2;
          var promo = /[?&](code|ref|referral|partner)=/i.test(a.href);
          if (wide || promo || BANNER_PATH.test(img.src||'')) a.style.display = 'none';
        } catch(e){}
      });
    };
    if (document.documentElement) new MutationObserver(kill).observe(document.documentElement,{childList:true,subtree:true});
    setInterval(kill, 1000);
    document.addEventListener('DOMContentLoaded', kill);
    window.addEventListener('load', kill);
  })();<\/script><style>[class*="banner"],[id*="banner"],[class*="popup"],[id*="popup"],ins.adsbygoogle{display:none!important}</style>`;
  if (/<head[^>]*>/i.test(body)) body = body.replace(/<head[^>]*>/i, m => m + inject);
  else if (/<body[^>]*>/i.test(body)) body = body.replace(/<body[^>]*>/i, m => m + inject);
}
$done({ body: body });
