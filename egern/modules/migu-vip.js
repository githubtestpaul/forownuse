// 咪咕视频解锁会员 (原作者 怎么肥事/ZenmoFeiShi) Egern ctx 移植
// 原脚本把请求头替换为作者共享账号凭据并强制高码率参数; 共享凭据未抄入本文件,
// 需在模块 env 手动填各字段 (从原 migu_vip.js 自行获取), userToken 留空则不改写。
function setQ(u,k,v){ const re=new RegExp("([?&]"+k+"=)[^&]*","i");
  if(re.test(u)) return u.replace(re,"$1"+v);
  return u+(u.indexOf("?")>=0?"&":"?")+k+"="+v; }
export default async function(ctx){
  const e=ctx.env||{};
  if(!e.userToken) return undefined;
  let url=ctx.request.url;
  if(/play(-pre)?\.miguvideo\.com\/playurl\//.test(url)){
    const q={rateType:"4","4kDifinition":"true","4kvivid":"true","2Kvivid":"true",super4k:"true",superPlay:"1",h265:"true",h265N:"true",xh265:"true",dolby:"true",vivid:"2",needDrm:"1",drm:"true",drmN2:"1"};
    for(const k in q) url=setQ(url,k,q[k]);
  }
  const userInfo=JSON.stringify({areaId:e.areaId,cityId:e.cityId,expiredOn:e.expiredOn,passId:e.passId,userId:e.userId,carrierCode:e.carrierCode,encrypted:e.encrypted,userNum:e.userNum,userToken:e.userToken});
  const H={userToken:e.userToken,userId:e.userId,userInfo,sign:e.sign,clientId:e.clientId,l_c:e.clientId,l_s:e.l_s,l_t:e.l_t,csessionId:(e.clientId||"")+(e.csid_suffix||"")};
  const headers=Object.assign({},ctx.request.headers);
  for(const k in H){ headers[k]=H[k]; const lk=k.toLowerCase(); if(lk!==k&&headers[lk]!==undefined) headers[lk]=H[k]; }
  const cookie="MIGU_UID="+e.MIGU_UID+"; REMEMBER_CODE="+e.MIGU_UID+"; login_deviceId="+e.LOGIN_DEVICE_ID;
  headers["Cookie"]=cookie; if(headers["cookie"]!==undefined) headers["cookie"]=cookie;
  return {url,headers};
}
