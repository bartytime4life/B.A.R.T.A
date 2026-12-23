// Build a reviewable wiki tree offline. Publishing is a separate Git operation.
import {readFileSync,writeFileSync,copyFileSync,mkdirSync,readdirSync,statSync} from 'node:fs';
import {resolve,relative,basename,dirname,sep,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const root=fileURLToPath(new URL('../',import.meta.url));
const base=resolve(root,'docs/guide'), out=resolve(root,'dist/wiki');
const repo='https://github.com/bartytime4life/Operations';
const files='https://raw.githubusercontent.com/wiki/bartytime4life/Operations';
const pages=['Home','Client-demo','Install-and-launch','Connect-the-suite','Review-a-shift',
  'Metrics-and-reports','Backups-and-drafts','Troubleshooting','Move-or-uninstall','Project-history'];
const titles=new Map(), assets=new Set(), output=new Map();
const pathFor=p=>relative(root,p).split(sep).join('/');
assert.deepEqual(readdirSync(base).filter(n=>n.endsWith('.md')).sort(),pages.map(p=>p+'.md').sort());
let checked=0;

function render(page,text){
  return text.replace(/\]\(([^)\s]+)\)/g,(original,href)=>{
    if (/^https?:\/\//.test(href)||href.startsWith('#')) return original;
    const [location,anchor]=href.split('#');
    const target=resolve(dirname(page),decodeURIComponent(location));
    const path=pathFor(target);
    assert(!path.startsWith('..') && !isAbsolute(path) && !path.split('/').includes('.git'));
    const info=statSync(target);
    assert(info.isFile() || info.isDirectory(), 'Missing local target '+href);
    checked++;
    const name=basename(path,'.md');
    let url;
    if(dirname(target)===base && pages.includes(name)) url=repo+'/wiki/'+name;
    else if(path.startsWith('docs/images/')||path==='docs/Operations-brief.pdf'){
      assets.add(path);
      url=files+'/'+path.slice(5);
    } else url=repo+(info.isDirectory()?'/tree/main/':'/blob/main/')+path;
    return ']('+url+(anchor?'#'+anchor:'')+')';
  });
}
for(const path of ['README.md','docs/maintaining.md','docs/operating-guide.md','docs/verification.md']){
  const file=resolve(root,path);
  render(file,readFileSync(file,'utf8'));
}
for(const name of pages){
  const file=resolve(base,name+'.md');
  const [title,...lines]=readFileSync(file,'utf8').split(/\r?\n/);
  assert(title.startsWith('# '));
  titles.set(name,title.slice(2));
  output.set(name+'.md',render(file,lines.join('\n').trim())+'\n');
}
const links=pages.map(name=>'['+titles.get(name)+']('+repo+'/wiki/'+name+')');
output.set('_Sidebar.md',['**OPERATIONS**',links[0],'**Explore**',links[1],'**Set up**',...links.slice(2,4),
  '**Use the dashboard**',...links.slice(4,6),'**Maintain**',...links.slice(6),'[Source repository]('+repo+')'].join('\n\n')+'\n');
output.set('_Footer.md',links[0]+' · '+links[7]+' · [Verification notes]('+repo+'/blob/main/docs/verification.md) · [Client brief]('+files+'/Operations-brief.pdf)\n');
mkdirSync(resolve(out,'images'),{recursive:true});
for(const [name,body] of output) writeFileSync(resolve(out,name),body);
for(const path of assets) copyFileSync(resolve(root,path),resolve(out,path.slice(5)));
console.log('Checked %d local links. Staged %d guide pages and %d assets in dist/wiki.',checked,pages.length,assets.size);
