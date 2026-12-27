// TG频道图片推送（直连 t.me 解析版）
// 插件参数：CHANNELS 频道ID（逗号分隔）/ MAX_MEDIAS 每频道数量 / ALWAYS_NOTICE 重复推送
function parseArgs() {
  let a = (typeof $argument !== "undefined") ? $argument : null;
  console.log("argument type=" + typeof a + " value=" + JSON.stringify(a));
  if (!a) return {};
  if (typeof a === "string") { try { return JSON.parse(a); } catch (e) { return {}; } }
  if (Array.isArray(a)) {
    // 旧版 argument=[{X},{Y}] 可能以数组传入，按插件声明顺序映射
    return { CHANNELS: a[0], MAX_MEDIAS: a[1], ALWAYS_NOTICE: a[2] };
  }
  return a;
}
const args = parseArgs();
const channels = String(args.CHANNELS || "xqsranimegif").split(",").map(s => s.trim()).filter(Boolean);
const maxMedias = Math.max(1, parseInt(args.MAX_MEDIAS) || 3);
const alwaysNotice = args.ALWAYS_NOTICE === true || args.ALWAYS_NOTICE === "true";
console.log("channels=" + channels.join(",") + " max=" + maxMedias + " always=" + alwaysNotice);

function fetchOnce(channel) {
  return new Promise((resolve) => {
    $httpClient.get("https://t.me/s/" + channel, (err, resp, body) => {
      resolve({ err: err, status: resp ? (resp.status || resp.statusCode) : 0, body: body });
    });
  });
}

async function fetchChannel(channel) {
  let r = await fetchOnce(channel);
  if (r.err || !r.body) {
    console.log(channel + " first fetch failed err=" + r.err + " status=" + r.status + ", retrying");
    r = await fetchOnce(channel);
  }
  if (r.err || !r.body) {
    console.log(channel + " fetch failed err=" + r.err + " status=" + r.status);
    $notification.post("[Telegram]", "", "❌ 抓取频道失败: " + channel);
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
  try { seen = JSON.parse($persistentStore.read(seenKey) || "[]"); } catch (e) {}
  const fresh = alwaysNotice ? medias : medias.filter(u => seen.indexOf(u) === -1);
  const toPush = fresh.slice(-maxMedias);
  toPush.forEach((u, i) => {
    // 错开 2 秒并带序号，避免 iOS 把同标题通知合并/吞掉
    $notification.post("[Telegram] " + channelName, (i + 1) + "/" + toPush.length, "", { openUrl: "https://t.me/s/" + channel, mediaUrl: u }, i * 2);
  });
  console.log(channelName + " 解析到 " + medias.length + " 张，推送 " + toPush.length + " 张");
  // 只记录真正推送过的，积压图片下次继续分批推送
  const newSeen = seen.concat(toPush.filter(u => seen.indexOf(u) === -1));
  $persistentStore.write(JSON.stringify(newSeen.slice(-500)), seenKey);
}

(async () => {
  for (const c of channels) await fetchChannel(c);
  $done();
})();
