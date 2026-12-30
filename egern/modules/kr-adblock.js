// 韩国站去广告（Egern 版，由 Loon kr-adblock-v6.js 转换）
// 逻辑与原版一致：剥离 CSP 头/meta 让注入脚本能执行，注入禁弹窗 + 横幅/浮层/站外图链隐藏。
// 差异：非 HTML 响应直接透传（不 return），避免改写二进制/接口响应；
//       返回时复制全部原响应头再删 CSP 与 content-length/content-encoding。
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
  if (ct && ct.indexOf("text/html") === -1 && ct.indexOf("application/xhtml") === -1) return;
  let body = "";
  try { body = await ctx.response.text(); } catch (e) { return; }
  if (!body || !/<html/i.test(body)) return;
  body = body.replace(/<meta[^>]+content-security-policy[^>]*>/gi, "");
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
      // 固定定位浮层/底部横幅：含站外链接或图片且不含视频
      document.querySelectorAll('div,section,aside').forEach(function(e){
        if (e.querySelector('video')) return;
        var st = getComputedStyle(e);
        if (st.position !== 'fixed' && st.position !== 'sticky') return;
        var r = e.getBoundingClientRect();
        if (r.height === 0 || r.height > innerHeight * 0.6) return;
        // 防误杀：顶部固定栏多为站点头部/导航，只清底部或下半屏浮层
        if (r.top < innerHeight * 0.4 && !e.querySelector('a[href^="http"] img')) return;
        if (e.querySelector('nav') || e.closest('header')) return;
        var ext = false;
        e.querySelectorAll('a[href^="http"]').forEach(function(a){ try{ if(new URL(a.href).hostname!==host) ext=true; }catch(_){} });
        if (ext) e.style.display = 'none';
      });
      // 同域名广告网格：链接/图片带赌场关键词，或跳转路径，或宽幅横幅比例(内容封面约16:9=1.78，横幅约2.9)
      var KW = /카지노|토토|벳|가입코드|첫충|페이백|콤프|슬롯|배팅|광고문의|casino|slot|betting/i;
      document.querySelectorAll('a').forEach(function(a){
        var img = a.querySelector('img');
        if (!img) return;
        var txt = (a.href||'') + ' ' + (img.alt||'') + ' ' + (img.title||'') + ' ' + (img.src||'');
        var jump = /\\/(go|out|redirect|banner|ad|ads|click)\\//i.test(a.href||'');
        var ratio = img.naturalHeight ? img.naturalWidth / img.naturalHeight : 0;
        var rr = img.clientHeight ? img.clientWidth / img.clientHeight : 0;
        if (KW.test(txt) || jump || ratio >= 2.2 || (rr >= 2.2 && img.clientWidth >= innerWidth * 0.35)) a.style.display = 'none';
      });
      // 弹窗层：固定定位且含 닫기/그만보기 关闭文案
      document.querySelectorAll('div').forEach(function(e){
        var t = e.textContent || '';
        if (t.length < 500 && (/닫기/.test(t) || /그만보기/.test(t)) && e.querySelector('img')) {
          var st = getComputedStyle(e);
          if (st.position === 'fixed' || st.position === 'absolute') e.style.display = 'none';
        }
      });
      // 站外新窗口图链（合作/推广区）全隐藏
      document.querySelectorAll('a[target="_blank"][href^="http"]').forEach(function(a){
        try { if (new URL(a.href).hostname !== host && a.querySelector('img')) a.style.display='none'; } catch(e){}
      });
    };
    // 透明遮罩点击劫持：点击落在无内容的大面积透明层时拦截
    document.addEventListener('click', function(ev){
      var t = ev.target;
      if (t && t.tagName === 'DIV' && !t.textContent.trim() && t.getBoundingClientRect().width > innerWidth*0.8) {
        ev.preventDefault(); ev.stopPropagation(); t.remove();
      }
    }, true);
    if (document.documentElement) new MutationObserver(kill).observe(document.documentElement,{childList:true,subtree:true});
    setInterval(kill, 1000);
    document.addEventListener('DOMContentLoaded', kill);
    window.addEventListener('load', kill);
  })();<\/script><style>[class*="banner"],[id*="banner"],[class*="popup"],[id*="popup"],ins.adsbygoogle{display:none!important}</style>`;
  if (/<head[^>]*>/i.test(body)) body = body.replace(/<head[^>]*>/i, (m) => m + inject);
  else if (/<body[^>]*>/i.test(body)) body = body.replace(/<body[^>]*>/i, (m) => m + inject);
  return { status: ctx.response.status, headers: copyHeaders(ctx, true), body: body };
}
