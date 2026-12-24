const path=require("node:path");
const exec=require("node:util").promisify(require("node:child_process").execFile);

async function inspect(files,env){
  const paths=files.flatMap(file=>[path.dirname(file),file]);
  if(!env.OneDrive||!env.SystemRoot||paths.some(file=>{
    const rel=path.relative(env.OneDrive,file);
    return rel.startsWith("..")||path.isAbsolute(rel);
  }))throw Error("Check the OneDrive sync folder.");
  const {stdout}=await exec(path.join(env.SystemRoot,"System32","cscript.exe"),
    ["//nologo","//B",path.join(__dirname,"feeds","SyncStatus.js"),...paths],
    {windowsHide:true,timeout:20000});
  const rows=stdout.trim().split(/\r?\n/);
  if(rows.length!==paths.length)throw Error("OneDrive status unavailable.");
  return files.map((_,i)=>{
    const pair=rows.slice(i*2,i*2+2);
    if(pair.some(s=>!/^(\d+),(\d+)$/.test(s)))return "Windows status unavailable";
    if(pair.some(s=>!s.endsWith(",0")))return "Review Windows sharing";
    if(pair.some(s=>!/^([123]),/.test(s)))return "Waiting for OneDrive sync";
    return "Windows reports unshared";
  });
}
module.exports=inspect;
