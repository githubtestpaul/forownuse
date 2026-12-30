// TG频道图片推送（Egern 版，移植自 Loon 插件 telegram-direct.js）
// 直连 t.me 解析公开频道预览页（不依赖 RSSHub），图片/视频以媒体通知推送。
// 参数（ctx.env，模块设置里改）：CHANNELS 频道ID（逗号分隔）/
// MAX_MEDIAS 每频道数量 / ALWAYS_NOTICE 重复推送开关
// 去重记录存在 ctx.storage（键 tg_direct_seen_<频道>），只记录实际推送过的，
// 积压图片分批推送。注意：Loon 里的旧去重记录不会迁移，首次运行会把每频道
// 最新 MAX_MEDIAS 张再推一遍，之后正常只推新图。

export default async function (ctx) {
  const env = ctx.env || {};
  const channels = String(env.CHANNELS || "xqsranimegif").split(",").map(s => s.trim()).filter(Boolean);
  const maxMedias = Math.max(1, parseInt(env.MAX_MEDIAS) || 3);
  const alwaysNotice = String(env.ALWAYS_NOTICE || "false") === "true";
  console.log("channels=" + channels.join(",") + " max=" + maxMedias + " always=" + alwaysNotice);

  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

  async function fetchOnce(channel) {
    try {
      // 不指定 policy，跟随 Egern 分流规则（t.me 一般走代理）
      const resp = await ctx.http.get("https://t.me/s/" + channel, { timeout: 15000, credentials: "omit" });
      return { err: null, status: resp.status || 0, body: (await resp.text()) || "" };
    } catch (e) {
      return { err: e && e.message ? e.message : String(e), status: 0, body: "" };
    }
  }

  async function fetchChannel(channel) {
    let r = await fetchOnce(channel);
    if (r.err || !r.body) {
      console.log(channel + " first fetch failed err=" + r.err + " status=" + r.status + ", retrying");
      r = await fetchOnce(channel);
    }
    if (r.err || !r.body) {
      console.log(channel + " fetch failed err=" + r.err + " status=" + r.status);
      ctx.notify({ title: "[Telegram]", body: "❌ 抓取频道失败: " + channel });
      return;
    }
    const body = r.body;
    const nameMatch = body.match(/<title>(.*?) – Telegram<\/title>/);
    const channelName = nameMatch ? nameMatch[1] : channel;
    const medias = [];
    const re = /tgme_widget_message_photo_wrap[^>]*background-image:url\('([^']+)'\)|<video[^>]*src="([^"]+)"/g;
    let m;
    while ((m = re.exec(body)) !== null) {
      const url = m[1] || m[2];
      if (url && medias.indexOf(url) === -1) medias.push(url);
    }
    const seenKey = "tg_direct_seen_" + channel;
    let seen = [];
    try {
      const saved = ctx.storage.getJSON(seenKey);
      if (Array.isArray(saved)) seen = saved;
    } catch (e) {}
    const fresh = alwaysNotice ? medias : medias.filter(u => seen.indexOf(u) === -1);
    const toPush = fresh.slice(-maxMedias);
    for (let i = 0; i < toPush.length; i++) {
      // 错开 2 秒并带序号，避免 iOS 把同标题通知合并/吞掉
      // （Egern 通知没有延时字段，改为脚本内 sleep，模块 timeout 已设 300 秒）
      if (i > 0) await sleep(2000);
      ctx.notify({
        title: "[Telegram] " + channelName,
        subtitle: (i + 1) + "/" + toPush.length,
        body: "",
        attachment: { url: toPush[i] },
        action: { type: "openUrl", url: "https://t.me/s/" + channel }
      });
      // 只记录真正推送过的，逐条落盘；积压图片下次继续分批推送
      if (seen.indexOf(toPush[i]) === -1) seen.push(toPush[i]);
      ctx.storage.setJSON(seenKey, seen.slice(-500));
    }
    console.log(channelName + " 解析到 " + medias.length + " 张，推送 " + toPush.length + " 张");
  }

  for (const c of channels) await fetchChannel(c);
}
