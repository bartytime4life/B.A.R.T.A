import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, mkdirSync, rmSync, readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {openStore} from '../store.mjs'
import {seed} from '../demo.mjs'

test('bundled Central installer pins the backup archive',()=>{
  const archive=readFileSync(new URL('../CentralStorage.zip',import.meta.url))
  const script=readFileSync(new URL('../Install-Backup.ps1',import.meta.url),'utf8')
  assert.ok(script.includes(createHash('sha256').update(archive).digest('hex')))
  assert.ok(script.includes("$app = 'Compliance & Safety'"))
})

test('Central captures an open Safety register and restores all activity',
  {skip:process.env.TEST_CENTRAL!=='1'},async t=>{
  const root=mkdtempSync(join(tmpdir(),'Safety recovery '))
  let active,restored
  t.after(()=>{
    restored?.close()
    active?.close()
    rmSync(root,{recursive:true,force:true,maxRetries:3})
  })
  const folder=join(root,'Business Suite Data','Safety')
  mkdirSync(folder,{recursive:true})
  mkdirSync(join(root,'Compliance & Safety'))
  active=openStore(join(folder,'safety.sqlite'))
  await seed(active)
  execFileSync('python',['-I','-c',`
import sys, zipfile
from pathlib import Path
root=Path(sys.argv[1])
with zipfile.ZipFile('CentralStorage.zip') as z:
    z.extractall(root/'central')
sys.path.insert(0,str(root/'central'))
import live
store=root/'archives'
store.mkdir()
archive, info=live.archive(live.discover(root,root,{}),store,False)
assert 'safety/safety.sqlite' in info['databases']
live.unpack(archive,root/'restore')
`,root],{cwd:new URL('../',import.meta.url)})
  restored=openStore(join(root,'restore','data','safety','safety.sqlite'))
  assert.deepEqual(restored.read(),active.read())
})
