const $=id=>document.getElementById(id);
let current;
async function load(){
 try {
  const res=await fetch('/api/network');current=await res.json();
  if(!current.enabled){$('message').textContent='Start with Network setup first: node server.mjs --setup-network --open. Existing launch settings have not changed.';return;}
  $('setup').hidden=false;$('identity').textContent=`${current.config.mode==='practice'?'Practice':'Live'} installation: ${current.config.id}`;
  $('allocation').value=current.config.allocation;
  $('ports').replaceChildren();
  for(const [id,port] of Object.entries(current.config.ports)){
   const label=document.createElement('label');label.textContent=id+' ';
   const input=document.createElement('input');input.type='number';input.min='1024';input.max='65535';input.value=port;input.dataset.app=id;input.disabled=id==='barta';label.append(input);$('ports').append(label,document.createElement('br'));
  }
  $('lan').replaceChildren(new Option('No team-access plan',''));
  for(const address of current.addresses)$('lan').add(new Option(address,address));
  $('lan').value=current.config.lanAddress??'';$('message').textContent='Current choices loaded. No network settings have been changed.';
 }catch{$('message').textContent='The launcher did not answer. Reopen its saved address.';}
}
$('save').onclick=async()=>{
 $('save').disabled=true;
 try {
  const ports=Object.fromEntries([...document.querySelectorAll('[data-app]')].map(x=>[x.dataset.app,Number(x.value)]));
  const response=await fetch('/api/network',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({allocation:$('allocation').value,ports,lanAddress:$('lan').value||null})});
  const data=await response.json();if(!response.ok)throw Error(data.error||'Nothing was saved.');
  await load();$('message').textContent='Saved. App links now use these choices. No router or firewall setting changed.';
 }catch(e){$('message').textContent=e.message;}finally{$('save').disabled=false;}
};
load();
