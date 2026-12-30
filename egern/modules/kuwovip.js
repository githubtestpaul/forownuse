// 酷我音乐 (原作者 chmg2025, https://github.com/chmg2025/script) Egern ctx 移植
// 逻辑与原 kuwovip.js 一致: 本地改 VIP 字段 + 部分接口转发原作者远程 API 处理
async function resText(r){ if(!r) return ""; if(typeof r.text==="function") return await r.text(); if(typeof r.body==="string") return r.body; if(r.body) return String(r.body); return ""; }
async function http(ctx,method,url,headers,body){
  const opts={headers:headers||{}}; if(body!==undefined) opts.body=body;
  const r = method==="POST" ? await ctx.http.post(url,opts) : await ctx.http.get(url,opts);
  return await resText(r);
}
function setVip(data){ if(!data||typeof data!=="object") return; Object.assign(data,{vipAdExpire:0,growthValue:"31242",openBtnText:"永久会员",vipmExpire:4099737600000,vipIcon:"https://h5s.kuwo.cn/upload/pictures/20250306/fb0759d471d7c609b7d78b92e7a28700.png",biedAlbum:"1",iconConf:'{"jumpType":1,"adId":"","adSourceId":"","iconUrl":""}',userType:"3",vipLuxuryExpire:4099737600000,time:4099737600000,cheZaiAutoPayUser:"3",luxuryIcon:"https://img1.kuwo.cn/v2/20220901/tech_common/9ba9a24a048b46a88646869b5bf4ae49.png",svipAutoPayUser:"3",vipAdAutoPayUser:"0",vipAdIcon:"",vip3Expire:4099737600000,vipmAutoPayUser:"3",chezaiIcon:"https://img1.kuwo.cn/v2/20220901/tech_common/c125fd60ed5267e1d467052e70182f83.png",vipWatch1Expire:4099737600000,vipmIcon:"https://img1.kuwo.cn/v2/20220901/tech_common/8cefe5e05d5f3364f6d53628c1897485.png",luxAutoPayUser:"3",vipExpire:4099737600000,lwPrice:"",vipTag:"VIP7",vipOverSeasExpire:4099737600000,svipIcon:"https://img1.kuwo.cn/v2/20220901/tech_common/220c40ec6ac37f7f4712c3158fc7ea33.png",iconJumpUrl:"",chezaiExpire:4099737600000,svipExpire:4099737600000,biedSong:"1",isYearUser:"3",experienceExpire:4099737600000,isNewUser:"1"}); }
export default async function(ctx){
  const url=ctx.request.url, headers=ctx.request.headers||{};
  const isResp=!!ctx.response;
  const body=isResp?await ctx.response.text():"";
  try{
    if(isResp && url.includes("/v2/user/vip")){
      const json=JSON.parse(body||"{}"); setVip(json.data);
      return {status:ctx.response.status,headers:ctx.response.headers,body:JSON.stringify(json)};
    }
    if(isResp && url.includes("/enc/user/vip")){
      const t=await http(ctx,"POST","https://kuwo.chmg2025.ccwu.cc/api/enc",headers,JSON.stringify({data:body}));
      return {status:ctx.response.status,headers:ctx.response.headers,body:JSON.parse(t).data};
    }
    if(isResp && url.includes("/api/v1/online/bottomTab/abConfig")){
      const data=JSON.parse(body); data.data.bottomLiveTab="0"; data.data.bottomVipTab="0";
      data.data.bottomTabTest="0"; data.data.netEarn="0"; data.data.title="超级播放";
      return {status:ctx.response.status,headers:ctx.response.headers,body:JSON.stringify(data)};
    }
    if(isResp && url.includes("/mobi.s?f=kwxs")){
      const data=JSON.parse(body);
      if(data&&data.data) return {status:ctx.response.status,headers:ctx.response.headers,body};
      const t=await http(ctx,"POST","https://kuwo.chmg2025.ccwu.cc/api/kwxs",headers,JSON.stringify({data:url}));
      const remoteUrl=JSON.parse(t).data;
      const rb=await http(ctx,"GET",remoteUrl,{});
      return {status:ctx.response.status,headers:ctx.response.headers,body:rb};
    }
    if(isResp && url.includes("/music.pay?newver=3")){
      const data=JSON.parse(body);
      if(data.songs&&data.songs[0]&&data.songs[0].audio) data.songs[0].audio.forEach(i=>i.st=0);
      if(data.songs&&data.songs[0]) data.songs[0].mp3Download={couponNum:998,isSVip:1,isShow:1};
      return {status:ctx.response.status,headers:ctx.response.headers,body:JSON.stringify(data)};
    }
    if(!isResp && url.includes("kuwo.cn/mobi.s?f=kuwo")){
      const t=await http(ctx,"POST","https://kuwo.chmg2025.ccwu.cc/api/mobi",headers,JSON.stringify({data:url}));
      return {url:"http://nmobi.kuwo.cn/mobi.s?f=kuwo&q="+JSON.parse(t).data,headers};
    }
  }catch(e){ /* 原脚本失败时放行 */ }
  return undefined;
}
