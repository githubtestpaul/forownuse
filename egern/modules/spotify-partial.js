// Spotify (原作者 devchristian1337) Egern ctx 部分移植
// 仅含: gabo-receiver 空响应 + 可选隐藏项的 reject-dict(200)。protobuf 脚本未移植(见模块说明)。
export default async function(ctx){
  const url=ctx.request.url, env=ctx.env||{};
  const on=(v,d)=>v===undefined?d:(v===true||v==="true");
  const dict=()=>ctx.respond({status:200,headers:{"Content-Type":"application/json"},body:"{}"});
  if(/\/gabo-receiver-service/.test(url)){
    return ctx.respond({status:200,headers:{"cache-control":"no-cache","content-length":"0","server-timing":"edge;dur=666","strict-transport-security":"max-age=31536000","x-content-type-options":"nosniff","alt-svc":'h3=":443"; ma=2592000,h3-29=":443"; ma=2592000',date:new Date().toUTCString(),server:"envoy",via:"HTTP/2 edgeproxy, 1.1 google"},body:""});
  }
  if(/\/watch-feed-entrypoints\/v\d\/discovery-from-seed/.test(url)&&on(env.hide_discovery_feed,true)) return dict();
  if(/\/pam-view-service\//.test(url)&&on(env.hide_membership_info,true)) return dict();
  if(/37i9dQZF1EYkqdzj48dyYq/.test(url)&&on(env.hide_ai_dj,true)) return dict();
  return undefined;
}
