// 巴士论坛签到（账号密码版，Discuz 登录 + dsu_paulsign 签到）
// 参数：USERNAME 账号 / PASSWORD 密码 / ANSWER 安全提问答案(可选)
let args = {};
if (typeof $argument === "object" && $argument) args = $argument;
else if (typeof $argument === "string" && $argument) { try { args = JSON.parse($argument); } catch (e) {} }
const USERNAME = String(args.USERNAME || "");
const PASSWORD = String(args.PASSWORD || "");
const ANSWER = String(args.ANSWER || "");
const BASE = "https://www.javbus.com/forum/";
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
let cookieJar = {};

function storeCookies(headers) {
  const s = headers && (headers["Set-Cookie"] || headers["set-cookie"]);
  if (!s) return;
  String(s).split(/,(?=[^;,]+=)/).forEach(part => {
    const kv = part.split(";")[0].trim();
    const i = kv.indexOf("=");
    if (i > 0) cookieJar[kv.slice(0, i)] = kv.slice(i + 1);
  });
}
function cookieHeader() {
  return Object.keys(cookieJar).map(k => k + "=" + cookieJar[k]).join("; ");
}
function req(method, url, body) {
  return new Promise(resolve => {
    const opt = {
      url: url, timeout: 15000, "auto-redirect": false,
      headers: { "user-agent": UA, referer: BASE, Cookie: cookieHeader() }
    };
    if (body) { opt.body = body; opt.headers["content-type"] = "application/x-www-form-urlencoded"; }
    $httpClient[method](opt, (err, resp, data) => {
      if (resp) storeCookies(resp.headers);
      resolve({ err: err, status: resp ? (resp.status || resp.statusCode) : 0, headers: resp ? resp.headers : {}, body: data || "" });
    });
  });
}
function notify(sub, content) { $notification.post("🚌 巴士论坛签到", sub, content); }

(async () => {
  if (!USERNAME || !PASSWORD) { notify("未填写账号", "请在插件设置里填写账号和密码"); return $done(); }
  // 1. 打开论坛拿初始 cookie
  await req("get", BASE);
  // 2. 登录页拿 formhash
  let page = await req("get", BASE + "member.php?mod=logging&action=login");
  const fh = (page.body.match(/name="formhash" value="([a-z0-9]+)"/) || [])[1];
  console.log("login page status=" + page.status + " formhash=" + (fh ? "ok" : "missing") + " seccode=" + /seccode/.test(page.body));
  if (!fh) { notify("登录失败", "拿不到登录表单，可能被年龄验证/防护拦截"); return $done(); }
  // 3. 提交登录
  const form = "formhash=" + fh + "&referer=" + encodeURIComponent(BASE) +
    "&username=" + encodeURIComponent(USERNAME) +
    "&password=" + encodeURIComponent(PASSWORD) +
    "&questionid=0&answer=" + encodeURIComponent(ANSWER) +
    "&cookietime=2592000&loginsubmit=true";
  let login = await req("post", BASE + "member.php?mod=logging&action=login&loginsubmit=yes&infloat=yes&lssubmit=yes&inajax=1", form);
  const loggedIn = Object.keys(cookieJar).some(k => /_auth$/.test(k) && cookieJar[k]);
  console.log("login submit status=" + login.status + " authCookie=" + loggedIn);
  if (!loggedIn) {
    const msg = (login.body.replace(/<[^>]+>/g, " ").match(/[^ ]*(密码|验证码|安全提问|登录失败|尝试)[^ ]*/g) || []).join(" ").slice(0, 120);
    notify("登录失败", msg || "账号密码错误，或需要验证码/安全提问");
    return $done();
  }
  // 4. 签到页拿 formhash 后提交签到
  let signPage = await req("get", BASE + "plugin.php?id=dsu_paulsign:sign");
  const sfh = (signPage.body.match(/formhash=([a-z0-9]{8})/) || signPage.body.match(/name="formhash" value="([a-z0-9]+)"/) || [])[1];
  console.log("sign page status=" + signPage.status + " formhash=" + (sfh ? "ok" : "missing") + " already=" + /今日已签|已经签到|已签到/.test(signPage.body));
  if (/今日已签|已经签到/.test(signPage.body)) { notify("今日已签到", "不用重复签啦"); return $done(); }
  if (!sfh) { notify("签到失败", "打不开签到页，插件接口可能已变更"); return $done(); }
  let sign = await req("post", BASE + "plugin.php?id=dsu_paulsign:sign&operation=qiandao&infloat=1&sign_as=1&inajax=1",
    "formhash=" + sfh + "&qdxq=kx&qdmode=1&todaysay=&fastreply=0");
  const text = sign.body.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  console.log("sign submit status=" + sign.status + " resp=" + text.slice(0, 150));
  if (/签到成功|恭喜|奖励/.test(text)) notify("签到成功", text.slice(0, 100));
  else if (/已经签到|今日已签/.test(text)) notify("今日已签到", text.slice(0, 100));
  else notify("签到结果未知", text.slice(0, 120) || ("HTTP " + sign.status));
  $done();
})();
