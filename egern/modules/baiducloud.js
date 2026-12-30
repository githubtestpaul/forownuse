// 百度网盘解锁倍速 (原作者 @Nobyda) Egern ctx 移植: membership/user 返回固定 SVIP 结构 (与原 bdcloud.js 一致)
export default async function(ctx){
  const body=await ctx.response.text();
  if(!body) return undefined;
  return {status:ctx.response.status,headers:ctx.response.headers,body:JSON.stringify({
    product_infos:[
      {product_id:"5310897792128633390",start_time:2147483648,end_time:2877706811,buy_time:"1417260485",cluster:"offlinedl",detail_cluster:"offlinedl",product_name:"gz_telecom_exp"},
      {product_name:"svip2_nd",product_description:"超级会员",function_num:0,start_time:1672502399,buy_description:"",buy_time:0,product_id:"1",auto_upgrade_to_svip:0,end_time:1791302400,cluster:"vip",detail_cluster:"svip",status:0}
    ],
    currenttime:1672502399,
    reminder:{reminderWithContent:[],advertiseContent:[]},
    request_id:7501873289383874371
  })};
}
