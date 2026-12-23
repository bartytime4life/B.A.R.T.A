const fs=require("node:fs/promises");
const path=require("node:path");

// Connector addresses and credentials come only from the local server environment.
function startFeeds({directory,env={},request=fetch,apply,notify,paused=()=>false}){
  const health={},timers=new Set();
  let stopped=false;
  function report(name,info){
    const old=health[name];
    health[name]=info;
    if(old?.state!==info.state||old?.error!==info.error)notify();
  }
  async function consume(source,name,load){
    try{
      const events=await load();
      if(stopped||paused())return; // The next read finds the same events.
      if(!Array.isArray(events)||events.length>2000)throw Error("Expected up to 2,000 events");
      let rejected=0;
      // Preserve the newest event even if an upstream snapshot is unordered.
      events.sort((a,b)=>Date.parse(a?.observedAt)-Date.parse(b?.observedAt));
      for(const event of events){
        try{apply({...event,source})}catch{rejected++}
      }
      report(name,{state:rejected?"attention":"connected",error:rejected?rejected+" rejected updates":"",checked:Date.now()});
    }catch(e){
      if(stopped)return;
      report(name,{state:e.code==="ENOENT"?"waiting":"error",error:e.code==="ENOENT"?"":"Feed unavailable or invalid",checked:Date.now()});
    }
  }
  function poll(source,name,load,interval){
    const tick=async()=>{
      await consume(source,name,load);
      if(stopped)return;
      const timer=setTimeout(()=>{timers.delete(timer);tick()},interval).unref();
      timers.add(timer);
    };
    tick();
  }
  for(const source of ["carrier","supplier"]){
    if(directory){
      const file=path.join(directory,source+".json");
      poll(source,source+".json",async()=>{
        if((await fs.stat(file)).size>2000000)throw Error();
        return JSON.parse((await fs.readFile(file,"utf8")).replace(/^\uFEFF/,""));
      },2000);
    }
    const prefix="DESK_"+source.toUpperCase();
    const url=env[prefix+"_URL"],token=env[prefix+"_TOKEN"];
    if(url)poll(source,source+" HTTPS",async()=>{
      if(new URL(url).protocol!=="https:")throw Error();
      const response=await request(url,{headers:token?{Authorization:"Bearer "+token}:{},
        redirect:"error",signal:AbortSignal.timeout(15000)});
      if(!response.ok)throw Error();
      let body="",length=0;
      const decoder=new TextDecoder();
      for await(const chunk of response.body){
        if((length+=chunk.length)>2000000)throw Error();
        body+=decoder.decode(chunk,{stream:true});
      }
      return JSON.parse(body+decoder.decode());
    },Math.max(15,Math.min(86400,Number(env.DESK_FEED_SECONDS)||60))*1000);
  }
  return {health,close(){stopped=true;timers.forEach(clearTimeout)}};
}
module.exports=startFeeds;
