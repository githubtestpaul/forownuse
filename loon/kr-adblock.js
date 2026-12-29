// 韩国站去广告 v1：禁弹窗 + 隐藏横幅/浮层广告容器 + 移除广告联盟 iframe
let body = $response.body || "";

if (body && /<html/i.test(body)) {
  const inject = `<script>(function(){
    // 禁止弹窗/新窗口跳转（点播放器被弹广告页的主要来源）
    window.open = function(){ return null; };
    // 拦截透明遮罩层点击跳转：阻止指向站外的顶层链接被脚本触发
    var AD = /exoclick|juicyads|trafficjunky|adsterra|popads|propeller|hilltopads|clickadu|adcash|ero-advertising|trafficfactory|plugrush|adnium|tsyndicate|realsrv|magsrv|adsco|adspyglass|bance|ad-stir|shinobi|jp1media/i;
    var kill = function(){
      // 广告联盟 iframe
      document.querySelectorAll('iframe').forEach(function(f){
        var s = f.src || '';
        if (AD.test(s)) { var p=f.parentElement; f.remove(); if(p&&p.children.length===0)p.remove(); }
      });
      // 常见横幅/浮层广告容器（class/id 带 banner/popup/float/ad 标记）
      document.querySelectorAll('[class*="banner"],[id*="banner"],[class*="popup"],[id*="popup"],[class*="float-ad"],[class*="ad-wrap"],[class*="ad_wrap"],[class*="adsby"],ins.adsbygoogle').forEach(function(e){
        // 不动视频播放器区域
        if (e.querySelector('video')) return;
        e.style.display = 'none';
      });
    };
    if (document.documentElement) {
      new MutationObserver(kill).observe(document.documentElement,{childList:true,subtree:true});
    }
    setInterval(kill, 1000);
    document.addEventListener('DOMContentLoaded', kill);
  })();<\/script><style>[class*="banner"],[id*="banner"],[class*="popup"],[id*="popup"],ins.adsbygoogle{display:none!important}</style>`;
  if (/<head[^>]*>/i.test(body)) body = body.replace(/<head[^>]*>/i, m => m + inject);
  else if (/<body[^>]*>/i.test(body)) body = body.replace(/<body[^>]*>/i, m => m + inject);
}
$done({ body: body });
