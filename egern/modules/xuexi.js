// 学习强国/xuexi (原作者 @ddgksf2013) Egern ctx 移植: _xa/ads 返回空 dict (原 reject-dict)
export default async function(ctx){
  return ctx.respond({status:200,headers:{"Content-Type":"application/json"},body:"{}"});
}
