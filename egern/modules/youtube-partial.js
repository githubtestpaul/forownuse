// YouTube (原作者 devchristian1337) Egern ctx 部分移植
// 仅含 initplayback POST 拦截; 原版返回 Loon 内置空白视频, 这里返回 200 空 body, 效果待实测。
export default async function(ctx){
  const method=(ctx.request.method||"GET").toUpperCase();
  const ua=(ctx.request.headers&&(ctx.request.headers["User-Agent"]||ctx.request.headers["user-agent"]))||"";
  if(method==="POST"&&/(?:^|\s)com\.google\.ios\.youtube\//i.test(ua)){
    return ctx.respond({status:200,headers:{"Content-Type":"video/mp4","Content-Length":"0"},body:""});
  }
  return undefined;
}
