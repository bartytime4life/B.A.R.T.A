// Builds the GitHub wiki from docs/. Usage: node scripts/docs/wiki.cjs <folder>
const fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,"../.."),repo="bartytime4life/production-demand-desk";
const groups={
  "Start":{"pilot.md":"Buyer walkthrough","tour.md":"Product tour","how-it-works.md":"How it works","install.md":"Install and update"},
  "Use":{"user-guide.md":"User guide","scheduling.md":"Scheduling","deliveries.md":"Suppliers and deliveries","connect-apps.md":"Connect your apps"},
  "Maintain":{"handoff.md":"Operator handoff","administration.md":"Administration","troubleshooting.md":"Troubleshooting","uninstall.md":"Uninstall"},
  "Reference":{"glossary.md":"Glossary","history.md":"Project history","suite-validation.md":"Suite validation","development.md":"Development"}
};
const titles=Object.assign({"README.md":"Home"},...Object.values(groups));
const wiki=`https://github.com/${repo}/wiki`;
const url=file=>titles[file]==="Home"?wiki:`${wiki}/${titles[file].replaceAll(" ","-")}`;

// GitHub shows the page name as the title, so the first heading is dropped.
function page(file){
  return fs.readFileSync(path.join(root,"docs",file),"utf8").replaceAll("\r\n","\n").replace(/^# .*\n+/,"")
    .replace(/(!?)\[([^\]]*)\]\(([^)\s]+)\)/g,(all,image,text,target)=>{
      if(/^(https?:|#)/.test(target))return all;
      const [name,anchor]=target.split("#");
      const from=path.posix.join("docs",name);
      if(image)return `![${text}](https://raw.githubusercontent.com/${repo}/main/${from})`;
      return `[${text}](${titles[name]?url(name):`https://github.com/${repo}/blob/main/${from}`}${anchor?"#"+anchor:""})`;
    });
}

function build(folder){
  fs.mkdirSync(folder,{recursive:true});
  const pages={};
  for(const [file,title] of Object.entries(titles))pages[title.replaceAll(" ","-")+".md"]=page(file);
  pages["Home.md"]=`![Production Demand Desk](https://raw.githubusercontent.com/${repo}/main/docs/img/hero.png)\n\n`+pages["Home.md"];
  pages["_Sidebar.md"]=`**[Home](${wiki})**\n\n`+Object.entries(groups).map(([group,files])=>
    `**${group}**\n\n`+Object.entries(files).map(([file,title])=>`- [${title}](${url(file)})`).join("\n")).join("\n\n")+"\n";
  pages["_Footer.md"]=`[Production Demand Desk](https://github.com/${repo}) · Built from [docs](https://github.com/${repo}/tree/main/docs). Edit the guides there.\n`;
  for(const [name,text] of Object.entries(pages))fs.writeFileSync(path.join(folder,name),text);
  return pages;
}
module.exports={build,titles};
if(require.main===module){
  if(!process.argv[2])throw Error("Give a folder for the wiki pages.");
  console.log(Object.keys(build(process.argv[2])).join("\n"));
}
