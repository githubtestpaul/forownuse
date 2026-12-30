// PingMe 签到+视频奖励 (原作者 TG@ZenMoFiShi/ZenmoFeiShi) Egern ctx 移植
// 原仓库: https://github.com/ZenmoFeiShi/Qx  (pingme.js v1.0.1)
// 三种触发: http_request 抓 CK / http_response 抓邀请码 / schedule 每日签到+5次视频
// 注意: 原脚本签名密钥 PM_SECRET 在抓取时被脱敏, 未能取得; 需在 env 手动填 PM_SECRET, 留空任务会报错提示。
// 原版 QX 策略组(policy)选择在 Egern 无对应, 已去掉, 请求走默认路由。

// MD5 (RFC 1321) 标准实现, 输入按 Latin-1 字节处理 (与原脚本一致)
function md5(input){
  const S=[7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21];
  const K=[]; for(let i=0;i<64;i++) K[i]=Math.floor(Math.abs(Math.sin(i+1))*4294967296);
  const bytes=[]; for(let i=0;i<input.length;i++) bytes.push(input.charCodeAt(i)&0xff);
  const bitLen=bytes.length*8;
  bytes.push(0x80); while(bytes.length%64!==56) bytes.push(0);
  for(let i=0;i<8;i++) bytes.push(Math.floor(bitLen/Math.pow(2,8*i))%256);
  let a0=0x67452301,b0=0xefcdab89,c0=0x98badcfe,d0=0x10325476;
  const rot=(x,c)=>(x<<c)|(x>>>(32-c));
  for(let off=0;off<bytes.length;off+=64){
    const M=[]; for(let i=0;i<16;i++) M[i]=bytes[off+i*4]|(bytes[off+i*4+1]<<8)|(bytes[off+i*4+2]<<16)|(bytes[off+i*4+3]<<24);
    let A=a0,B=b0,C=c0,D=d0;
    for(let i=0;i<64;i++){
      let F,g;
      if(i<16){ F=(B&C)|(~B&D); g=i; }
      else if(i<32){ F=(D&B)|(~D&C); g=(5*i+1)%16; }
      else if(i<48){ F=B^C^D; g=(3*i+5)%16; }
      else { F=C^(B|~D); g=(7*i)%16; }
      const tmp=D; D=C; C=B;
      B=(B+rot((A+F+K[i]+M[g])|0,S[i]))|0; A=tmp;
    }
    a0=(a0+A)|0; b0=(b0+B)|0; c0=(c0+C)|0; d0=(d0+D)|0;
  }
  return [a0,b0,c0,d0].map(x=>{ let s=""; for(let i=0;i<4;i++) s+=((x>>>(8*i))&0xff).toString(16).padStart(2,"0"); return s; }).join("");
}

const STORE="pingme_qx_accounts_v3", INVITER="pingme_qx_inviter", HOST="https://api.pingmeapp.net/app/";
const decode=v=>{ try{ return decodeURIComponent(String(v||"")); }catch(e){ return String(v||""); } };
function parseQS(text){ const r={}; String(text||"").split("&").forEach(p=>{ if(!p) return;
  const i=p.indexOf("="); if(i>0) r[p.slice(0,i)]=p.slice(i+1); }); return r; }
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function resText(r){ if(!r) return ""; if(typeof r.text==="function") return await r.text(); return typeof r.body==="string"?r.body:""; }
export default async function(ctx){
  const secret=(ctx.env&&ctx.env.PM_SECRET)||"";
  const notify=(t,b)=>ctx.notify({title:"PingMe",subtitle:t,body:b||""});
  // http_response: 保存邀请码
  if(ctx.response){
    try{ const obj=JSON.parse(await ctx.response.text());
      const code=obj&&obj.result&&obj.result.inviteCode;
      if(code&&(await ctx.storage.get(INVITER))!==code){
        await ctx.storage.set(INVITER,code);
        notify("邀请码已保存","允许绑定邀请人的账号会在任务中自动回填");
      }
    }catch(e){}
    return undefined;
  }
  // http_request: 抓 CK
  if(ctx.request){
    try{
      const url=String(ctx.request.url||"");
      const raw=url.indexOf("?")>=0?parseQS(url.split("?")[1].split("#")[0]):parseQS(ctx.request.body||"");
      if(!raw.callpin||!raw.uniquedeviceid||!raw.email) throw new Error("缺少账号、设备或邮箱参数");
      const headers={}; let ua="";
      for(const k of Object.keys(ctx.request.headers||{})){ headers[k]=ctx.request.headers[k];
        if(k.toLowerCase()==="user-agent") ua=ctx.request.headers[k]; }
      const store=(await ctx.storage.getJSON(STORE))||{};
      const id=md5((raw.callpin||"")+"|"+(raw.uniquedeviceid||"")).slice(0,12);
      const isNew=!store[id];
      store[id]={raw,headers,ua,label:decode(raw.email),updatedAt:Date.now()};
      await ctx.storage.setJSON(STORE,store);
      if(isNew) notify("CK 已获取",store[id].label+"\n账号数："+Object.keys(store).length);
    }catch(e){ notify("CK 获取失败",String(e&&e.message||e)); }
    return undefined;
  }
  // schedule: 签到任务
  if(!secret){ notify("缺少 PM_SECRET","请在模块 env 手动填原脚本签名密钥后再运行"); return; }
  const store=(await ctx.storage.getJSON(STORE))||{};
  const ids=Object.keys(store);
  if(!ids.length){ notify("需要重新获取 CK","打开「我的」页，等待余额加载完成"); return; }
  function signed(account,extra){
    const p={};
    for(const k of Object.keys(account.raw)) if(k!=="sign"&&k!=="signDate") p[k]=decode(account.raw[k]);
    Object.assign(p,extra||{});
    const d=new Date(),z=n=>String(n).padStart(2,"0");
    p.signDate=d.getUTCFullYear()+"-"+z(d.getUTCMonth()+1)+"-"+z(d.getUTCDate())+" "+z(d.getUTCHours())+":"+z(d.getUTCMinutes())+":"+z(d.getUTCSeconds());
    const plain=Object.keys(p).sort().map(k=>k+"="+p[k]).join("&");
    p.sign=md5(plain+secret);
    return p;
  }
  async function req(account,path,extra){
    const p=signed(account,extra);
    const query=Object.keys(p).map(k=>encodeURIComponent(k)+"="+encodeURIComponent(p[k])).join("&");
    const h={};
    for(const k of Object.keys(account.headers||{})){
      if(["content-length","host",":authority",":method",":path",":scheme","cookie"].indexOf(k.toLowerCase())<0) h[k]=account.headers[k]; }
    h.Host="api.pingmeapp.net"; h.Accept="application/json";
    if(!h["User-Agent"]&&!h["user-agent"]) h["User-Agent"]=account.ua||"PingMe/1.9.4 Alamofire/5.11.2";
    const t=await resText(await ctx.http.get(HOST+path+"?"+query,{headers:h}));
    let obj; try{ obj=JSON.parse(t||"{}"); }catch(e){ throw new Error("响应不是 JSON"); }
    if(obj.retcode!==undefined&&obj.retcode!==0){ const er=new Error(obj.retmsg||"业务请求失败"); er.code=obj.retcode; throw er; }
    return obj.result!==undefined?obj.result:obj;
  }
  const amount=(r,f)=>r.bonus!==undefined?r.bonus:r.checkinbonus!==undefined?r.checkinbonus:r.videobonus!==undefined?r.videobonus:f;
  const output=[];
  for(let i=0;i<ids.length;i++){
    const account=store[ids[i]], label=account.label||ids[i], msgs=[];
    try{
      const before=await req(account,"queryBalanceAndBonus");
      msgs.push("余额："+before.balance+" Coins");
      if(before.isallowcheckin){
        try{ const r=await req(account,"checkIn"); msgs.push("签到：成功，+"+amount(r,before.checkinbonus)+" Coins"); }
        catch(e){ msgs.push("签到："+e.message); }
      }else msgs.push("签到："+(before.notallowcheckinreason||"今日已完成"));
      let ok=0,coins=0;
      if(before.isallowvideobonus===false) msgs.push("视频："+(before.notallowvideobonusreason||"当前不可领取，跳过无效请求"));
      else for(let v=1;v<=5;v++){
        try{ const r=await req(account,"videoBonus"); const a=Number(amount(r,before.videobonus))||0;
          ok++; coins+=a; msgs.push("视频 "+v+"/5：+"+a+" Coins"); }
        catch(e){ msgs.push("视频 "+v+"/5："+e.message); break; }
        if(v<5) await sleep(30000);
      }
      msgs.push("视频合计：成功 "+ok+"/5，+"+coins.toFixed(4)+" Coins");
      const code=await ctx.storage.get(INVITER);
      if(before.canSetInviter&&code){
        try{ await req(account,"setInviter",{inviteCode:code}); msgs.push("邀请码：回填成功"); }
        catch(e){ msgs.push("邀请码："+e.message); }
      }
      const after=await req(account,"queryBalanceAndBonus");
      const delta=Number(after.balance)-Number(before.balance);
      msgs.push("最新余额："+after.balance+" Coins（"+(delta>=0?"+":"")+delta.toFixed(4)+"）");
      output.push(label+"\n"+msgs.join("\n"));
    }catch(e){ output.push(label+"\n请求失败："+e.message); }
    if(i+1<ids.length) await sleep(3000);
  }
  notify("执行完成（"+ids.length+" 个账号）",output.join("\n——————\n"));
}
