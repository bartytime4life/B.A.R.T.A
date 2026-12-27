const online='https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Sales/docs/';
// The file each guide is in.
const files={
  'Quick-Reference':'quick-help','User-Guide':'user-guide',Troubleshooting:'troubleshooting','Order-Review':'order-review',
  Installation:'install','Connect-the-Apps':'companions','Backup-and-Restore':'backup',Uninstall:'uninstall',
  Settings:'configuration','Ask-AI':'assistant','Security-and-Privacy':'security','Pilot-Checklist':'pilot'
};
const address=id=>online+files[id]+'.md';
const titles = {
  'Quick-Reference':'Quick reference','User-Guide':'Using Sales',Troubleshooting:'Troubleshooting',
  'Order-Review':'Demo walkthrough',Installation:'Installation','Connect-the-Apps':'Suite connections',
  'Backup-and-Restore':'Backup and restore',Uninstall:'Uninstall',Settings:'Settings',
  'Ask-AI':'Ask AI','Security-and-Privacy':'Security and privacy','Pilot-Checklist':'Pilot checklist'
};

// Read local Markdown as text. Only our fixed GitHub destinations become links.
function article(text,esc) {
  const inline=s=>esc(s.replace(/!\[.*?\]\(.*?\)/g,'').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1'))
    .replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/`([^`]+)`/g,'<code>$1</code>');
  let result='',code=false,table=false;
  for(const line of text.split(/\r?\n/)){
    const s=line.trim();
    if (s.startsWith('```')) {result+=code?'</code></pre>':'<pre><code>';code=!code;continue;}
    if(code){result+=esc(line)+'\n';continue;}
    if(table&&!s.startsWith('|')){result+='</table></div>';table=false;}
    if(!s||s.startsWith('<')||s.startsWith('> [!'))continue;
    if(s.startsWith('|')){
      if(/^\|[\s:|-]+$/.test(s))continue;
      if(!table)result+='<div class="guide-table"><table>';
      const tag=table?'td':'th';
      result+='<tr>'+s.slice(1,-1).split('|').map(cell=>'<'+tag+'>'+inline(cell.trim())+'</'+tag+'>').join('')+'</tr>';
      table=true;
    } else if (s.startsWith('### '))result+='<h4>'+inline(s.slice(4))+'</h4>';
    else result+='<p>'+inline(s.replace(/^> /,'').replace(/^- /,'• '))+'</p>';
  }
  return result+(table?'</table></div>':'');
}

export function openHelp(root,docs,esc,icon,preferred) {
  const guides=Object.keys(titles).sort((a,b)=>Number(b===preferred)-Number(a===preferred));
  const sections=guides.flatMap(id=>(docs[id]||'').split(/^## /m).slice(1).map(section=>{
    const [name,...lines]=section.trim().split('\n');
    return `<details data-guide="${id}"><summary><small>${titles[id]}</small>${esc(name)}</summary>
      <div class="reading">${id==='Uninstall'?'<p class="message warn">Verify a backup and locate the actual database before removing files. Keep shared runtimes and scheduled tasks if other apps still use them.</p>':''}${article(lines.join('\n'),esc)}
      <a target="_blank" rel="noopener noreferrer" href="${address(id)}">Full illustrated guide ${icon('launch')}</a></div></details>`;
  }));
  root.innerHTML=`<div class="guide">
    <label class="search">${icon('search')}<input type="search" id="guide-query" placeholder="Search guides, settings, or messages" aria-label="Search help"></label>
    <select aria-label="Filter by guide"><option value="">All guides</option>
      ${guides.filter(id=>docs[id]).map(id=>`<option value="${id}">${titles[id]}</option>`).join('')}</select>
    <div class="between wrap"><small role="status"></small><a href="${online}README.md" target="_blank" rel="noopener noreferrer">All Sales guides ${icon('launch')}</a></div>
    ${sections.join('')}
    <div class="resources" hidden>${guides.map(id=>`<a href="${address(id)}" target="_blank" rel="noopener noreferrer">${titles[id]} ${icon('launch')}</a>`).join('')}</div></div>`;
  const input=root.querySelector('input');
  const select=root.querySelector('select');
  if(preferred==='Order-Review' && docs[preferred])select.value=preferred;
  const entries=Array.from(root.querySelectorAll('details'),node=>[node,node.textContent.toLowerCase()]);
  function search(){
    const terms=input.value.toLowerCase().trim().split(/\s+/);
    let count=0;
    for(const [node,text] of entries){
      node.hidden=!!(select.value&&node.dataset.guide!==select.value)||!terms.every(term=>text.includes(term));
      if(!node.hidden)count++;
    }
    root.querySelector('[role=status]').textContent=count?count+(count===1?' local topic':' local topics'):entries.length?'No matches. Try another phrase.':'Online guides';
    root.querySelector('.resources').hidden=!!count;
  }
  input.oninput=search;
  select.onchange=search;
  search();
  if(preferred!=='Order-Review' && matchMedia('(pointer:fine)').matches)input.focus();
}
