// Check every link in the guides, then build the wiki from them.
//   node .github/wiki/build.mjs [output folder]
// The guides in docs/ are the only copy. Home.md, _Sidebar.md and _Footer.md exist only for the wiki.
import {existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {dirname,join,relative,resolve} from 'node:path';

const here=import.meta.dirname,root=resolve(here,'../..');
const {repo,pages}=JSON.parse(readFileSync(join(here,'pages.json'),'utf8'));
const site='https://github.com/'+repo;
const raw='https://raw.githubusercontent.com/'+repo+'/main/';
const wiki=new Map(Object.entries(pages).map(([file,name])=>[join(root,file),name]));
for(const name of ['Home','_Sidebar','_Footer']) wiki.set(join(here,name+'.md'),name);

const read=file=>readFileSync(file,'utf8').replaceAll('\r\n','\n');
// Links inside code are text, so set code aside while links are read or changed.
const code=/^( *)(```|~~~)[\s\S]*?^\1\2.*$|`[^`\n]+`/gm;
const known=new Map();
function headings(file) {
  if(!known.has(file)) {
    const seen=new Map();
    known.set(file,new Set([...read(file).replace(/^( *)(```|~~~)[\s\S]*?^\1\2.*$/gm,'').matchAll(/^#{1,6} (.+)$/gm)].map(([,title])=>{
      const slug=title.replace(/\[([^\]]*)\]\([^)]*\)/g,'$1').toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu,'').trim().replaceAll(' ','-');
      const n=seen.get(slug)??0;seen.set(slug,n+1);
      return n?slug+'-'+n:slug;
    })));
  }
  return known.get(file);
}
const problems=[],used=new Set();
function moved(file,link) {
  if(/^[a-z]+:/.test(link)) return link;
  const [path,anchor]=link.split('#');
  const full=path?resolve(dirname(file),decodeURI(path)):file;
  if(!existsSync(full)) {problems.push(relative(root,file)+' links to missing '+link);return link;}
  if(anchor && full.endsWith('.md') && !headings(full).has(anchor)) problems.push(relative(root,file)+' links to missing heading '+link);
  used.add(full);
  const hash=anchor?'#'+anchor:'';
  if(!path) return hash;
  if(/\.(png|webp|svg|jpg)$/.test(full)) return raw+relative(root,full).replaceAll('\\','/');
  if(wiki.has(full)) return site+'/wiki/'+wiki.get(full)+hash;
  return site+'/blob/main/'+relative(root,full).replaceAll('\\','/')+hash;
}
function convert(file) {
  const kept=[];
  return read(file).replace(code,part=>'\0'+(kept.push(part)-1)+'\0')
    .replace(/(\]\(|\b(?:src|href)=")([^)"\s]+)/g,(_,start,link)=>start+moved(file,link))
    .replace(/\0(\d+)\0/g,(_,n)=>kept[n]);
}

const output=resolve(process.argv[2]??join(root,'dist/wiki'));
mkdirSync(output,{recursive:true});
for(const [file,name] of wiki) {
  // GitHub shows the page name as the title. Alerts become quotes with a bold word.
  const text=convert(file).replace(/^# .+\n+/,'').replace(/^> \[!(\w)(\w+)\]$/gm,(_,a,b)=>'> **'+a+b.toLowerCase()+'**\n>');
  writeFileSync(join(output,name+'.md'),text);
}
for(const file of readdirSync(root).filter(n=>n.endsWith('.md'))) convert(join(root,file));
for(const name of readdirSync(join(root,'docs')).filter(n=>n.endsWith('.md')))
  if(!wiki.has(join(root,'docs',name))) problems.push('docs/'+name+' is not in .github/wiki/pages.json');
for(const name of readdirSync(join(root,'docs/images')))
  if(!used.has(join(root,'docs/images',name))) problems.push('docs/images/'+name+' is not used');
if(problems.length) {console.error(problems.join('\n'));process.exit(1);}
console.log('Links are good. Built '+wiki.size+' wiki pages in '+output);
