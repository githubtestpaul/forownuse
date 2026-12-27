// TG频道图片推送（直连 t.me 解析版）
// 插件参数：CHANNELS 频道ID（逗号分隔）/ MAX_MEDIAS 每频道数量 / ALWAYS_NOTICE 重复推送
const args = (typeof $argument === "object" && $argument) ? $argument : {};
const channels = String(args.CHANNELS || "xqsranimegif").split(",").map(s => s.trim()).filter(Boolean);
const maxMedias = Math.max(1, parseInt(args.MAX_MEDIAS) || 3);
const alwaysNotice = args.ALWAYS_NOTICE === true || args.ALWAYS_NOTICE === "true";

function fetchChannel(channel) {
  return new Promise((resolve) => {
    $httpClient.get("https://t.me/s/" + channel, (err, resp, body) => {
      if (err || !body) {
        $notification.post("[Telegram]", "", "❌ 未找到频道: " + channel);
        return resolve();
      }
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
      try { seen = JSON.parse($persistentStore.read(seenKey) || "[]"); } catch (e) {}
      const fresh = alwaysNotice ? medias : medias.filter(u => seen.indexOf(u) === -1);
      fresh.slice(-maxMedias).forEach(u => {
        $notification.post("[Telegram] " + channelName, "", "", { openUrl: "https://t.me/s/" + channel, mediaUrl: u });
      });
      $persistentStore.write(JSON.stringify(medias.slice(-100)), seenKey);
      resolve();
    });
  });
}

(async () => {
  for (const c of channels) await fetchChannel(c);
  $done();
})();
