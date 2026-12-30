// 巴士论坛签到（Egern 版，移植自 Loon 插件 javbus-sign-v2.js）
// 原理（与原 Yuheng0101 脚本一致）：论坛是「每天登录」积分制，没有签到按钮，
// 登录后访问积分页面即可触发每日奖励，再读取总次数/金钱/里程发通知。
// 参数（ctx.env，模块设置里填）：COOKIE 手动填的 Cookie / USERNAME 账号 /
// PASSWORD 密码 / ANSWER 安全提问答案(可选) / IMAGE 图片通知开关
// 优先用 Cookie：参数里填的 > 上次密码登录保存到 ctx.storage 的；失效再账号密码登录。
// 注意：Loon 里保存的旧 Cookie 不会自动迁移过来，首次使用需在模块设置里手动填
// COOKIE，或填账号密码让脚本登录一次并保存新 Cookie。账号密码明文保存在配置中，勿分享。

export default async function (ctx) {
  const env = ctx.env || {};
  const USERNAME = String(env.USERNAME || "");
  const PASSWORD = String(env.PASSWORD || "");
  const ANSWER = String(env.ANSWER || "");
  const COOKIE_ARG = String(env.COOKIE || "");
  const WITH_IMAGE = String(env.IMAGE == null ? "true" : env.IMAGE) !== "false";
  const BASE = "https://www.javbus.com/forum/";
  const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

  const cookieJar = {};
  function seedCookie(str) {
    String(str || "").split(";").forEach(part => {
      const kv = part.trim(); const i = kv.indexOf("=");
      if (i > 0) cookieJar[kv.slice(0, i)] = kv.slice(i + 1);
    });
  }
  function authCookieString() {
    return Object.keys(cookieJar).filter(k => /auth|saltkey/.test(k)).map(k => k + "=" + cookieJar[k]).join("; ");
  }

  function storeCookies(headers) {
    if (!headers) return;
    let list = [];
    try { list = headers.getAll("set-cookie") || []; } catch (e) {}
    if (!list.length) {
      const raw = headers.get ? headers.get("set-cookie") : null;
      if (raw) list = String(raw).split(/,(?=[^;,]+=)/);
    }
    list.forEach(part => {
      const kv = String(part).split(";")[0].trim();
      const i = kv.indexOf("=");
      if (i > 0) cookieJar[kv.slice(0, i)] = kv.slice(i + 1);
    });
  }

  // 手动管理 Cookie：credentials:'omit' 关掉 Egern 自带 Cookie 罐，避免与手动 Cookie 头冲突；
  // redirect:'manual' 对应 Loon 版的 auto-redirect=false，登录响应靠 Set-Cookie 判断。
  async function request(method, url, body) {
    const headers = {
      "user-agent": UA,
      referer: "https://www.javbus.com/",
      Cookie: Object.keys(cookieJar).map(k => k + "=" + cookieJar[k]).join("; ")
    };
    const opt = { headers: headers, timeout: 15000, redirect: "manual", credentials: "omit" };
    if (body) {
      opt.body = body;
      headers["content-type"] = "application/x-www-form-urlencoded";
    }
    try {
      const resp = await ctx.http[method](url, opt);
      storeCookies(resp.headers);
      return { err: null, status: resp.status || 0, body: (await resp.text()) || "" };
    } catch (e) {
      return { err: e && e.message ? e.message : String(e), status: 0, body: "" };
    }
  }

  function notify(subtitle, content, attach) {
    const opt = { title: "老司機論壇", subtitle: subtitle, body: content };
    if (attach && attach.mediaUrl) opt.attachment = { url: attach.mediaUrl };
    if (attach && attach.openUrl) opt.action = { type: "openUrl", url: attach.openUrl };
    ctx.notify(opt);
  }

  // 图片通知：从 TwiXive 24h 排行榜随机抓一张封面图（只取 video_thumb，排除头像）
  // 长按通知看大图（attachment 用大图），点通知跳转到该图片所在页面（action openUrl）
  async function fetchRandomImage() {
    const page = await request("get", "https://twixive.net/ranking/24h");
    const items = [];
    const re = /<a[^>]*href="([^"]+)"[^>]*>(?:(?!<\/a>)[\s\S])*?<img[^>]*src="(https:\/\/pbs\.twimg\.com[^"]+)"/g;
    let m;
    while ((m = re.exec(page.body)) !== null) { if (/video_thumb/.test(m[2])) items.push({ link: m[1], img: m[2] }); }
    if (!items.length) { // 兜底：只有图片没有链接包裹时
      const ire = /<img[^>]*src="(https:\/\/pbs\.twimg\.com[^"]+)"/g;
      while ((m = ire.exec(page.body)) !== null) { if (/video_thumb/.test(m[1])) items.push({ link: "https://twixive.net/ranking/24h", img: m[1] }); }
    }
    console.log("TwiXive 排行榜封面图 " + items.length + " 张");
    if (!items.length) return null;
    const pick = items[Math.floor(Math.random() * items.length)];
    let mediaUrl = pick.img.replace(/&amp;/g, "&").split(" ")[0];
    if (!/\.jpg\?/.test(mediaUrl)) mediaUrl = mediaUrl.replace("?", ".jpg?");
    mediaUrl = mediaUrl.replace(/name=\w+/, "name=large");
    const openUrl = pick.link.startsWith("http") ? pick.link : "https://twixive.net" + (pick.link.startsWith("/") ? "" : "/") + pick.link;
    console.log("选中图片: " + mediaUrl);
    return { mediaUrl: mediaUrl, openUrl: openUrl };
  }

  function stripTags(html) {
    return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  }

  // 登录：拿 formhash -> 提交账号密码 -> 检查 auth cookie
  async function login() {
    await request("get", BASE); // 初始 cookie（saltkey 等）
    const page = await request("get", BASE + "member.php?mod=logging&action=login");
    const formhash = (page.body.match(/name="formhash" value="([a-z0-9]+)"/) || [])[1];
    console.log("登录页 status=" + page.status + " formhash=" + (formhash ? "ok" : "missing"));
    if (!formhash) throw new Error("拿不到登录表单，可能被防护拦截");

    const form = [
      "formhash=" + formhash,
      "referer=" + encodeURIComponent(BASE),
      "username=" + encodeURIComponent(USERNAME),
      "password=" + encodeURIComponent(PASSWORD),
      "questionid=0",
      "answer=" + encodeURIComponent(ANSWER),
      "cookietime=2592000",
      "loginsubmit=true"
    ].join("&");

    const resp = await request(
      "post",
      BASE + "member.php?mod=logging&action=login&loginsubmit=yes&infloat=yes&lssubmit=yes&inajax=1",
      form
    );
    const hasAuth = Object.keys(cookieJar).some(k => /_auth$/.test(k) && cookieJar[k]);
    console.log("登录提交 status=" + resp.status + " authCookie=" + hasAuth);
    if (!hasAuth) {
      const hint = stripTags(resp.body).slice(0, 120);
      throw new Error("登录失败：" + (hint || "账号密码错误，或需要验证码/安全提问"));
    }
  }

  // 积分总览：金钱 / 里程 / 总里程（原脚本 mc 函数）
  async function fetchCreditBase() {
    const resp = await request("get", BASE + "home.php?mod=spacecp&ac=credit&op=base");
    if (!/我的里程/.test(resp.body)) throw new Error("积分页打开失败，登录状态可能已失效");
    const items = [];
    const re = /<li[^>]*>([\s\S]*?)<\/li>/g;
    let m;
    const ul = (resp.body.match(/<ul class="creditl[^"]*">([\s\S]*?)<\/ul>/) || [])[1] || "";
    while ((m = re.exec(ul)) !== null) items.push(stripTags(m[1]));
    console.log("积分总览: " + items.join(" | "));
    return items;
  }

  // 积分日志：每天登录的总次数与最后奖励时间（原脚本 fc 函数）
  async function fetchCreditLog() {
    const resp = await request("get", BASE + "home.php?mod=spacecp&ac=credit&op=log&suboperation=creditrulelog");
    if (!/每天登錄|每天登录/.test(resp.body)) throw new Error("积分日志打开失败，登录状态可能已失效");
    const row = (resp.body.match(/<tr[^>]*>(?:(?!<\/tr>)[\s\S])*每天登[錄录](?:(?!<\/tr>)[\s\S])*<\/tr>/) || [])[0] || "";
    const cells = [];
    const re = /<td[^>]*>([\s\S]*?)<\/td>/g;
    let m;
    while ((m = re.exec(row)) !== null) cells.push(stripTags(m[1]));
    console.log("每天登录行: " + cells.join(" | "));
    return cells; // [规则, 总次数, 周期, ..., 时间, ...] 以实际页面为准
  }

  try {
    // 优先用 cookie：参数里填的 > 上次密码登录保存的
    let storedCookie = ctx.storage.get("javbus_cookie") || "";
    if (!storedCookie) { // 兼容原脚本抓包保存的 javbus_users（若手动迁移过）
      try {
        const us = ctx.storage.getJSON("javbus_users") || [];
        if (Array.isArray(us) && us.length) storedCookie = us[0].cookie || "";
      } catch (e) {}
    }
    seedCookie(COOKIE_ARG || storedCookie);
    let base, log, via = "cookie";
    try {
      if (!authCookieString()) throw new Error("no cookie");
      base = await fetchCreditBase();
      log = await fetchCreditLog();
    } catch (e1) {
      console.log("cookie 失效或未填（" + e1.message + "），改用账号密码登录");
      if (!USERNAME || !PASSWORD) throw new Error("cookie 已失效，且未填写账号密码");
      Object.keys(cookieJar).forEach(k => delete cookieJar[k]);
      await login();
      via = "账号密码";
      const saved = authCookieString();
      if (saved) ctx.storage.set("javbus_cookie", saved);
      base = await fetchCreditBase();
      log = await fetchCreditLog();
    }
    console.log("签到方式: " + via);
    const money = (base.find(i => /金錢/.test(i)) || "").replace(/[^0-9]/g, "");
    const mileage = (base.find(i => /總里程/.test(i)) || base[1] || "").match(/里程:\s*([0-9]+)/);
    const lastTime = log.find(c => /\d{4}-\d{2}-\d{2}/.test(c)) || "";
    const lines = [];
    if (USERNAME) lines.push("用户名: " + USERNAME);
    if (log[1]) lines.push("🎉總次數: " + log[1]);
    if (money) lines.push("💰金錢: " + money);
    if (mileage) lines.push("🚗總里程: " + mileage[1]);
    if (lastTime) lines.push("🕒最後獎勵時間: " + lastTime);
    let attach = {};
    if (WITH_IMAGE) { try { attach = (await fetchRandomImage()) || {}; } catch (e) { console.log("图片抓取失败 " + e.message); } }
    notify("签到成功", lines.join("\n"), attach);
  } catch (e) {
    console.log("失败: " + e.message);
    notify("⚠️签到失败", e.message);
  }
}
