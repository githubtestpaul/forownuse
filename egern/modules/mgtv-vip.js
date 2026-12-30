// 芒果TV解锁会员 (原作者 怎么肥事/ZenmoFeiShi) Egern ctx 移植
// 原脚本把请求 URL 的 ticket 参数替换为作者共享 ticket; 该共享凭据未抄入本文件,
// 需在模块 env 中手动填 TICKET (从原脚本自行获取), 留空则不改写。
export default async function(ctx){
  const ticket=(ctx.env&&ctx.env.TICKET)||"";
  if(!ticket) return undefined;
  let url=ctx.request.url;
  if(/[?&]ticket=/.test(url)) url=url.replace(/([?&]ticket=)[^&]*/i,"$1"+ticket);
  else url+=(url.indexOf("?")>=0?"&":"?")+"ticket="+ticket;
  return {url,headers:ctx.request.headers};
}
