// Discord Translate v1.24 (原作者 DiscordLoon/Duncan588) Egern ctx 移植 (核心逻辑)
// 原仓库: https://github.com/Duncan588/LoonFakeNitro
// 保留: messages/threads-search/post-data 翻译, 谷歌多端点回退, AI(OpenAI/OpenRouter/自定义端点),
//       分段保护(URL/@/代码块/表情), 目标语言跳过, 缓存, 双语, maxmsgs/maxcalls/first_batch, 并发上限。
// 简化: 原版 carry-over/queue 跨响应补翻与探针日志未移植; 超出 first_batch 的消息本轮不翻, 下次加载再翻。
function bool(v,d){ if(v===true||v===false) return v; if(v==="true") return true; if(v==="false") return false; return d; }
function num(v,d){ const n=parseInt(v,10); return isNaN(n)?d:n; }
function str(v,d){ return (v===null||v===undefined)?d:String(v); }
const hasCJK=s=>/[一-鿿㐀-䶿぀-ヿ가-힯]/.test(s);
function isTargetLang(s,tl){
  if(!s) return false;
  const han=(s.match(/[一-鿿㐀-䶿]/g)||[]).length;
  const kana=(s.match(/[぀-ヿ]/g)||[]).length;
  const hangul=(s.match(/[가-힯ᄀ-ᇿ]/g)||[]).length;
  if(tl==="zh-CN"||tl==="zh-TW"||tl==="zh"){
    if(kana||hangul) return false; if(han<3) return false;
    return ((s.match(/[A-Za-z]{2,}/g)||[]).length)<6;
  }
  if(tl==="ja") return kana>0;
  if(tl==="ko") return hangul>0;
  return false;
}
function protect(text){
  const patterns=[/```[\s\S]*?```/g,/`[^`\n]+`/g,/<a?:[a-zA-Z0-9_]+:\d+>/g,/<@[!&]?\d+>/g,/<#\d+>/g,/<t:\d+(?::[a-zA-Z])?>/g,/@url:/g,/https?:\/\/[^\s<>"')\]]+/gi];
  let segs=[{prot:false,text}];
  for(const re of patterns){
    const out=[];
    for(const s of segs){
      if(s.prot){ out.push(s); continue; }
      let last=0,m; re.lastIndex=0;
      while((m=re.exec(s.text))!==null){
        if(m.index>last) out.push({prot:false,text:s.text.slice(last,m.index)});
        out.push({prot:true,text:m[0]}); last=m.index+m[0].length;
        if(m[0].length===0) re.lastIndex++;
      }
      if(last<s.text.length) out.push({prot:false,text:s.text.slice(last)});
    }
    segs=out;
  }
  const merged=[];
  for(const s of segs){ if(s.text==="") continue; const p=merged[merged.length-1];
    if(p&&p.prot===s.prot) p.text+=s.text; else merged.push({prot:s.prot,text:s.text}); }
  return merged;
}
function restore(segs,list){
  let out="",ti=0;
  for(const s of segs){
    if(s.prot) out+=s.text;
    else{ const t=list[ti++];
      if(t&&t.length){ const lead=s.text.match(/^\s+/),tail=s.text.match(/\s+$/);
        out+=(lead?lead[0]:"")+t.replace(/^\s+|\s+$/g,"")+(tail?tail[0]:""); }
      else out+=s.text; }
  }
  return out;
}
async function resText(r){ if(!r) return ""; if(typeof r.text==="function") return await r.text(); return typeof r.body==="string"?r.body:""; }
const GG_HOSTS=["https://translate.googleapis.com/translate_a/single?client=gtx","https://clients5.google.com/translate_a/single?client=dict-chrome-ex","https://translate.google.com/translate_a/single?client=gtx"];
const DEFAULT_PROMPT="准确保留原意和语气，不增不减、不擅自发挥，避免直译，用目标语言最自然、口语化、接地气的表达快速翻译，只输出译文。";
export default async function(ctx){
  const env=ctx.env||{};
  if(!bool(env.enabled,true)) return undefined;
  const cfg={targetLang:str(env.target_lang,"zh-CN"),engine:str(env.engine,"auto"),provider:str(env.provider,""),
    apiKey:str(env.api_key,""),model:str(env.model,""),customPrompt:str(env.custom_prompt,""),
    customBase:str(env.custom_base_url,""),cacheOn:bool(env.cache_on,true),bilingual:bool(env.bilingual,false)};
  cfg.base=cfg.provider==="openrouter"?"https://openrouter.ai/api":cfg.provider==="自定义端点"?cfg.customBase:"https://api.openai.com";
  let engine=cfg.engine; if(engine==="auto") engine=cfg.apiKey?"ai":"google";
  if(engine==="ai"&&!cfg.apiKey) engine="google";
  const url=ctx.request.url;
  let data; try{ data=JSON.parse(await ctx.response.text()); }catch(e){ return undefined; }
  let cache={};
  if(cfg.cacheOn){ try{ cache=(await ctx.storage.getJSON("TranslateCache"))||{}; }catch(e){} }
  async function trGoogle(text){
    const q="&sl=auto&tl="+encodeURIComponent(cfg.targetLang)+"&dt=t&q="+encodeURIComponent(text);
    for(const base of GG_HOSTS){
      try{ const t=await resText(await ctx.http.get(base+q,{}));
        const out=JSON.parse(t); let s="";
        for(const part of (out&&out[0])||[]) if(part&&part[0]) s+=part[0];
        if(s.trim()) return s.trim();
      }catch(e){}
    }
    return null;
  }
  async function trAI(text){
    let model=cfg.model;
    if(!model){
      try{ model=await ctx.storage.get("TranslateAIModel:"+cfg.provider+":"+cfg.base); }catch(e){}
      if(!model){
        try{ const t=await resText(await ctx.http.get(cfg.base.replace(/\/+$/,"")+"/v1/models",
          {headers:{Authorization:"Bearer "+cfg.apiKey,Accept:"application/json"}}));
          const ids=(JSON.parse(t).data||[]).map(x=>x.id);
          const prefer=ids.filter(id=>/gpt-4o-mini|gpt-4\.1-mini|gemini|flash|mini|claude/i.test(id));
          model=prefer.length?prefer[0]:ids[0];
          if(model) try{ await ctx.storage.set("TranslateAIModel:"+cfg.provider+":"+cfg.base,model); }catch(e){}
        }catch(e){}
      }
      if(!model) return null;
    }
    const style=cfg.customPrompt||DEFAULT_PROMPT;
    const prompt="你是 Discord 聊天翻译器。检测源语言, 翻译成 "+cfg.targetLang+"。"+style+
      "\n如果原文包含 @@SEG@@ 分隔符, 请按相同顺序、相同数量分割译文, 保留 @@SEG@@ 原样。"+
      "\n只输出译文, 不要解释、不要引号。\n如果原文已经是目标语言, 原样输出。";
    const headers={"Content-Type":"application/json",Authorization:"Bearer "+cfg.apiKey};
    if(cfg.provider==="openrouter") headers["HTTP-Referer"]="https://github.com/Duncan588/LoonFakeNitro";
    try{ const t=await resText(await ctx.http.post(cfg.base.replace(/\/+$/,"")+"/v1/chat/completions",
      {headers,body:JSON.stringify({model,messages:[{role:"system",content:prompt},{role:"user",content:text}],temperature:0,max_tokens:2000,reasoning_effort:"minimal"})}));
      const c=JSON.parse(t).choices?.[0]?.message?.content;
      return (typeof c==="string"&&c.trim())?c.trim():null;
    }catch(e){ return null; }
  }
  const trOne=text=>engine==="ai"?trAI(text):trGoogle(text);
  const bilingual=(orig,tr)=>{ if(!cfg.bilingual||!tr||tr===orig) return tr;
    if(orig.length+tr.length+1>1900) return tr; return orig+"\n"+tr; };
  let changed=false;
  if(!Array.isArray(data)){
    const targets=[];
    if(Array.isArray(data.threads)){
      for(const th of data.threads) if(th&&typeof th.name==="string"&&th.name.length>=2&&th.name.length<=300&&!isTargetLang(th.name,cfg.targetLang))
        targets.push({text:th.name,set:v=>{th.name=v;}});
      for(const fm of data.first_messages||[]) if(fm&&typeof fm.content==="string"&&fm.content.length>=2&&fm.content.length<=300&&!isTargetLang(fm.content,cfg.targetLang))
        targets.push({text:fm.content,set:v=>{fm.content=bilingual(fm.content,v);}});
    }else if(data.threads&&typeof data.threads==="object"){
      for(const tid of Object.keys(data.threads)){ const fm=data.threads[tid]&&data.threads[tid].first_message;
        if(fm&&typeof fm.content==="string"&&fm.content.length>=2&&fm.content.length<=300&&!isTargetLang(fm.content,cfg.targetLang))
          targets.push({text:fm.content,set:v=>{fm.content=bilingual(fm.content,v);}}); }
    }
    for(const t of targets){ const tr=await trOne(t.text); if(tr){ t.set(tr); changed=true; } }
    return changed?{status:ctx.response.status,headers:ctx.response.headers,body:JSON.stringify(data)}:undefined;
  }
  const maxmsgs=num(env.maxmsgs,30), maxcalls=num(env.maxcalls,30), firstBatch=num(env.first_batch,30);
  const conc=Math.max(1,num(env.concurrency,engine==="ai"?4:8));
  const candidates=[];
  for(const m of data){
    if(maxmsgs>0&&candidates.length>=maxmsgs) break;
    if(!m||typeof m.content!=="string"||m.content.length<2||m.content.length>4000) continue;
    if(cache[m.content]){ m.content=bilingual(m.content,cache[m.content]); changed=true; continue; }
    if(isTargetLang(m.content,cfg.targetLang)) continue;
    candidates.push({msg:m,segs:protect(m.content)});
  }
  const batch=firstBatch>0?candidates.slice(0,firstBatch):candidates;
  let calls=0,idx=0;
  async function worker(){
    while(idx<batch.length){
      const c=batch[idx++];
      if(calls>=maxcalls) continue;
      calls++;
      const free=c.segs.filter(s=>!s.prot);
      let list=new Array(free.length);
      if(engine==="ai"){
        const tr=await trAI(free.map(s=>s.text).join("\n\n@@SEG@@\n\n"));
        if(tr){ const parts=tr.split(/\s*@@SEG@@\s*/); if(parts.length===free.length) list=parts; else if(free.length===1) list=[tr]; }
      }else{
        for(let i=0;i<free.length;i++) list[i]=await trGoogle(free[i].text);
      }
      if(list.some(x=>x)){ const merged=restore(c.segs,list);
        cache[c.msg.content]=merged; c.msg.content=bilingual(c.msg.content,merged); changed=true; }
    }
  }
  await Promise.all(Array.from({length:Math.min(conc,batch.length||1)},worker));
  if(cfg.cacheOn){ const keys=Object.keys(cache);
    if(keys.length>800) for(const k of keys.slice(0,keys.length-600)) delete cache[k];
    try{ await ctx.storage.setJSON("TranslateCache",cache); }catch(e){} }
  return changed?{status:ctx.response.status,headers:ctx.response.headers,body:JSON.stringify(data)}:undefined;
}
