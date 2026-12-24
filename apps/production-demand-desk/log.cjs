// The Windows launcher hides the server window, so keep its messages in a file.
const fs=require("node:fs");
const {format}=require("node:util");
function startLog(file,limit=1000000){
  function write(level,text){
    try{
      if(fs.statSync(file,{throwIfNoEntry:false})?.size>limit)fs.renameSync(file,file+".old");
      fs.appendFileSync(file,new Date().toISOString()+" "+level+" "+text+"\n");
    }catch{} // A full disk or locked file must not stop the desk.
  }
  for(const [name,level] of [["log","INFO"],["error","ERROR"]]){
    const print=console[name];
    console[name]=(...args)=>{write(level,format(...args));print(...args)};
  }
  // Observes a crash without preventing it.
  process.on("uncaughtExceptionMonitor",e=>write("CRASH",e?.stack||String(e)));
  process.on("exit",code=>write("INFO","Server stopped with code "+code));
}
module.exports=startLog;
