import suiteMenu from './suite-menu.cjs'
import {readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {homedir} from 'node:os'
import {connect} from 'node:net'

export function backupStatus(home,profile=homedir()){
  if(!home) return 'No backup status available'
  const dir=join(profile,'Central Storage Backups')
  const read=name=>JSON.parse(readFileSync(join(dir,name+'.json'),'utf8'))
  try{
    const saved=read('training-home')
    if(resolve(saved.home)!==resolve(home)) return 'Registered Training folder differs from this workspace'
    const state=read('status')
    if(state.result==='Running') return 'Backup running'
    if(state.result!=='Local backup verified') return 'Check the latest run in Central'
    if(!state.databases.includes('training/training.sqlite')) return 'Training missing from latest archive'
    return 'Central reported a verified local copy · '+new Date(state.attempt).toLocaleString()
  }catch{return 'No registered backup confirmed. Check Central Storage Backup.'}
}

export function suiteLinks(env,origin){
  const links={}
  const ports={BARTA:4300,Sales:4360,Operations:4350,Purchasing:4320,Ledger:8766,Shipping:4340,Desk:4387,Safety:4410,Maintenance:4388,Workflow:4370,Payroll:4420,Portal:4430}
  for(const [name,port] of Object.entries(ports)){
    const value=env['TRAINING_'+name.toUpperCase()+'_URL']
    const configured=suiteMenu.networkURL(env,name.toLowerCase());if(configured){links[name]=configured;continue}
    if(value){
      if(new URL(value).origin!==value || !value.startsWith('https://')) throw Error('Use a private HTTPS origin for '+name)
      links[name]=value
    }else if(!origin) links[name]=suiteMenu.networkURL(env,name.toLowerCase())??'http://127.0.0.1:'+port
  }
  return links
}

// Which of these apps are open now. Only this computer is asked, and nothing is sent.
// An app at another address is left out, because nobody can tell from here.
export async function openApps(links,wait=600,env=process.env){
  if(env.BARTA_NETWORK_ID)return Object.fromEntries(await Promise.all(Object.entries(links).map(async([name,url])=>[name,await suiteMenu.open(url,wait,env.BARTA_NETWORK_ID,name.toLowerCase()==='ledger'?'accounting':name.toLowerCase())])))
  const answers=await Promise.all(Object.entries(links).filter(([,url])=>url.startsWith('http://127.0.0.1:')).map(([name,url])=>
    new Promise(done=>{
      const socket=connect({host:'127.0.0.1',port:Number(new URL(url).port)})
      const finish=open=>{socket.destroy();done([name,open])}
      socket.setTimeout(wait,()=>finish(false))
      socket.once('connect',()=>finish(true)).once('error',()=>finish(false))
    })))
  return Object.fromEntries(answers)
}
