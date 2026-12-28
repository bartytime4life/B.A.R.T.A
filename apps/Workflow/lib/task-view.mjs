import {hash,randomUUID} from 'node:crypto';
// Read-only GET /api/state projection, scoped to the open exclusive Board.
// Keep the role, account, session and approval checks outside this helper.
// Never store the surrounding response or use this view for a business action.
export function taskView(db,board) {
  const version=db.prepare('SELECT total_changes() n, data_version d, schema_version s FROM pragma_data_version, pragma_schema_version');
  const stamp=()=> {
    if(db.isTransaction!==false) return null;
    const {n,d,s}=version.get();
    return [n,d,s].every(Number.isSafeInteger)?n+':'+d+':'+s:null;
  };
  let last=null,bytes,digest,size;
  function read(fresh=false) {
    if(!fresh&&last!==null&&stamp()===last) {
      // Repeating work becomes due with time, even on an otherwise quiet DB.
      board.repeatFinished();
      if(stamp()===last) return bytes;
    }
    last=null;
    bytes=digest=undefined;
    const text=JSON.stringify(board.list());
    size=Buffer.byteLength(text);
    if(size<=4*1024*1024) {
      last=stamp();
      if(last!==null) bytes=text;
    }
    return text;
  }
  // Run the same recurrence and freshness checks before every comparison.
  read.current=()=>{
    const text=read();
    if(bytes===undefined) return {text};
    digest??=hash('sha256',text);
    return {text,digest,size};
  };
  return read;
}

// The only supplied fragment is the JSON array serialized by taskView above.
export function stateText(fields,read,fresh) {
  const tasks=read(fresh);
  const head=JSON.stringify(fields);
  return head.slice(0,-1)+',"tasks":'+tasks+'}';
}

// Only the display sales array owned by a completed records() generation is
// eligible. Never memoize by identity for callers that can still edit the data.
const sealed=new WeakSet();
export function sealSales(sales) {
  if(!Array.isArray(sales)) return sales;
  const seen=new WeakSet(),stack=[sales];
  while(stack.length) {
    const value=stack.pop();
    if(!value || typeof value!=='object' || seen.has(value)) continue;
    seen.add(value);
    // The projection contract is plain JSON. Bypass unsupported objects.
    const proto=Object.getPrototypeOf(value);
    if(proto!==Object.prototype && proto!==null && proto!==Array.prototype) return sales;
    for(const child of Object.values(value)) if(child && typeof child==='object') stack.push(child);
    Object.freeze(value);
  }
  sealed.add(sales);
  return sales;
}

// Keep at most one serialized sales generation per open Board. No shared
// session or permission fields. All ready-to-send metadata is request-local.
export function taskResponses(read) {
  const scopes=new WeakMap();
  let cached;
  function projection(sales) {
    if(cached && cached.sales===sales) return cached;
    cached=undefined;
    const json=JSON.stringify(sales??null),size=Buffer.byteLength(json);
    const part={sales,json,size};
    if(size<=4194304 && sealed.has(sales)) cached=part;
    return part;
  }
  return (fields,session,offered,fresh)=>{
    if(fresh) cached=undefined;
    const {sales,...rest}=fields;
    if(!Array.isArray(sales)) {
      // No sales array in this application state.
      if(sales!==undefined) return {payload:stateText(fields,read,fresh)};
    }
    const part=projection(sales);
    const compact=!fresh && session && typeof offered==='string';
    const {text,digest,size}=compact?read.current():{text:read(fresh)};
    let tag;
    if(digest && part.size+size<=4194304) {
      if(!scopes.has(session)) scopes.set(session,randomUUID());
      part.digest??=hash('sha256',part.json);
      tag=hash('sha256',JSON.stringify([scopes.get(session),fields.user,digest,part.digest]));
      if(offered===tag) return {tag,payload:JSON.stringify({...rest,tasksUnchanged:true,...(sales===undefined?{}:{salesUnchanged:true})})};
    }
    const head=JSON.stringify(rest);
    const list=sales===undefined?'':',"sales":'+part.json;
    return {tag,payload:head.slice(0,-1)+list+',"tasks":'+text+'}'};
  };
}
