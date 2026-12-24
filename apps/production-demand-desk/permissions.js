// Local alerts only. Browser notifications need an explicit opt-in on this device.
if(online)(()=>{
  const dialog=$("permissionDialog"),open=$("accessHistory"),banner=$("permissionBanner");
  const settings=$("permissionSettings"),filters=$("historyFilters");
  const pref="desk.alerts.enabled",seen="desk.alerts.latest";
  const profileName=id=>profiles.find(p=>p.id===id)?.name||id||"All profiles";
  const drive=r=>r.source==="Google Drive"?"Google Drive":"OneDrive";
  const scope=r=>drive(r)+(r.scope==="connection"?"":r.scope==="test"?" · Profile test":" · "+r.business+" · "+r.desk+" / "+r.supplier);
  const when=ms=>new Date(ms).toLocaleString();
  const outcome={reauthorize:"Sign-in required",offline:"Disconnected",shared:"Sharing detected",unknown:"Check incomplete",connected:"Connected",private:"Private",local:"Windows status"};
  let cursor=[],ticket=0,lastSummary="",lastPanel="";
  open.hidden=false;
  const intro=node(settings,"p","Alerts cover every desk. Only a successful cloud check clears an issue. Checks run while the desk server is running.");
  if("Notification" in window){
    const toggle=button(settings,"",async()=>{
      if(enabled())localStorage.removeItem(pref);
      else if(await Notification.requestPermission()==="granted")localStorage.setItem(pref,"1");
      updatePreference();refresh();
    });
    function enabled(){return localStorage.getItem(pref)==="1"&&Notification.permission==="granted"}
    function updatePreference(){
      toggle.textContent=enabled()?"Turn off browser alerts":"Enable browser alerts";
      toggle.disabled=Notification.permission==="denied";
      intro.textContent="Alerts cover every desk. Only a successful cloud check clears an issue. "+
        (toggle.disabled?"Browser alerts are blocked in site settings.":enabled()?"Browser alerts are on while this page is open.":"Browser alerts are optional and work while this page is open.");
    }
    updatePreference();
  }
  function dropdown(label,pairs){
    const input=node(node(filters,"label",label),"select");
    input.setAttribute("aria-label",label);
    for(const [key,text] of pairs)input.add(new Option(text,key));
    input.onchange=()=>{cursor=[];lastPanel="";refresh()};
    return input;
  }
  const profile=dropdown("Business profile",[["","All profiles"],...profiles.map(p=>[p.id,p.name])]);
  const desk=dropdown("Business desk",[["","All desks"]]);
  const mode=dropdown("Events",[["","Every check"],["1","Alerts and recoveries"]]);
  function show(){
    if(!dialog.open)dialog.showModal();
    lastPanel="";refresh();
  }
  open.onclick=show;
  $("closePermissions").onclick=()=>dialog.close();
  dialog.onclose=()=>{if(location.hash==="#permissions")history.replaceState(null,"",location.pathname)};
  async function acknowledge(id){
    const res=await api("/api/permissions/ack",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id})});
    if(res.ok)refresh();else notice("Could not acknowledge alert.");
  }
  function summary(alerts){
    const unread=alerts.filter(r=>!r.acknowledged);
    const signature=JSON.stringify(alerts.map(a=>[a.id,a.acknowledged]));
    if(signature!==lastSummary){
      lastSummary=signature;
      open.textContent="Drive alerts"+(alerts.length?" ("+alerts.length+")":"");
      open.classList.toggle("hasAlerts",!!unread.length);
      banner.replaceChildren();banner.hidden=!alerts.length;
      if(alerts.length){
        const first=alerts[0];
        node(banner,"strong",alerts.length+" open drive "+(alerts.length===1?"alert":"alerts")+" · "+unread.length+" new");
        node(banner,"span",scope(first)+" · "+first.message);
        button(banner,"Review alerts",show);
      }
    }
    if(unread.length&&"Notification" in window&&Notification.permission==="granted"&&localStorage.getItem(pref)==="1"){
      const newest=unread[0];
      if(newest.id>Number(localStorage.getItem(seen)||0)){
        try{
          const n=new Notification("Production Demand Desk",{body:drive(newest)+" · "+outcome[newest.outcome]+" · "+unread.length+" new alerts",tag:"desk-permissions"});
          n.onclick=()=>{window.focus();show();n.close()};
          localStorage.setItem(seen,String(newest.id));
        }catch{/* The persistent in-app banner remains available. */}
      }
    }
  }
  function panel({alerts,history:rows,more}){
    const current=JSON.stringify([alerts,rows,more,cursor]);
    if(lastPanel===current)return;
    lastPanel=current;
    const box=$("activeAlerts"),list=$("historyList"),pages=$("historyPages");
    box.replaceChildren();list.replaceChildren();pages.replaceChildren();
    node(box,"h2","Open alerts · "+alerts.length);
    if(!alerts.length)node(box,"p","No open alerts.");
    for(const r of alerts){
      const item=node(box,"section","","permissionIssue");
      node(item,"strong",profileName(r.profile)+" · "+scope(r));
      node(item,"p",r.message);
      if(r.latestMessage!==r.message)node(item,"p","Latest check · "+r.latestMessage);
      node(item,"small","Opened "+when(r.at)+" · Last checked "+when(r.checked));
      if(!r.acknowledged)button(item,"Acknowledge",()=>acknowledge(r.id));
      else node(item,"small","Acknowledged "+when(r.acknowledged));
    }
    if(!rows.length)node(list,"p","No events match these filters.");
    else table(list,["Local time","Profile","Desk / supplier","Source","Event","Result"],
      rows.map(r=>[when(r.at),profileName(r.profile),scope(r),r.source,r.transition,td=>{
        node(td,"strong",outcome[r.outcome]);node(td,"div",r.message);
      }]));
    if(cursor.length)button(pages,"Newer",()=>{cursor.pop();refresh()});
    if(rows.length)node(pages,"small","Page "+(cursor.length+1));
    if(more)button(pages,"Older",()=>{cursor.push(rows.at(-1).id);refresh()});
  }
  async function refresh(){
    if(signedOut())return;
    const request=++ticket;
    for(const r of records)if(![...desk.options].some(o=>o.value===r.id))desk.add(new Option(r.data.config.name+" · "+r.id,r.id));
    const params=new URLSearchParams({profile:profile.value,desk:desk.value,changes:mode.value,before:cursor.at(-1)||""});
    try{
      const res=await api("/api/permissions?"+params);
      if(!res.ok)throw Error();
      const data=await res.json();
      if(request!==ticket)return;
      summary(data.alerts);
      if(dialog.open)panel(data);
    }catch{
      if(request!==ticket)return;
      lastSummary="";banner.hidden=false;banner.textContent="Drive alert history unavailable. Check the desk server.";
    }
  }
  window.refreshPermissions=refresh;
  if(location.hash==="#permissions")show();else refresh();
  window.addEventListener("hashchange",()=>{if(location.hash==="#permissions")show()});
  setInterval(refresh,30000);
})();
