import test from 'node:test'
import assert from 'node:assert/strict'
import { writeNativePhoto } from './file-output.js'
const blob=new Blob([new Uint8Array(600*1024)], {type:'image/png'})
function writer(options={}) {
  const calls=[]
  return {calls,beginSave(){calls.push('begin');return true},appendSave(){calls.push('append');return options.appendOk!==false},finishSave(){calls.push('finish');return options.finishOk!==false},cancelSave(){calls.push('cancel')}}
}
const fakeRead=async()=> 'base64chunk'
test('abort before native file creation does not create or delete a file',async()=>{
  const w=writer(),c=new AbortController();c.abort()
  await assert.rejects(writeNativePhoto('a.png',blob,w,undefined,c.signal,fakeRead),{name:'AbortError'})
  assert.deepEqual(w.calls,[])
})
test('abort mid-write cleans pending file and never finishes',async()=>{
  const w=writer(),c=new AbortController()
  await assert.rejects(writeNativePhoto('a.png',blob,w,()=>c.abort(),c.signal,fakeRead),{name:'AbortError'})
  assert.deepEqual(w.calls,['begin','append','cancel'])
})
test('cancel while awaiting a chunk never appends partial data',async()=>{
  const w=writer(),c=new AbortController()
  await assert.rejects(writeNativePhoto('a.png',blob,w,undefined,c.signal,async()=>{c.abort();return 'chunk'}),{name:'AbortError'})
  assert.deepEqual(w.calls,['begin','cancel'])
})
test('write/finish failure cancels; successful completed file is not cancelled',async()=>{
  const a=writer({appendOk:false});await assert.rejects(writeNativePhoto('a.png',blob,a,undefined,undefined,fakeRead),/写入/);assert.deepEqual(a.calls,['begin','append','cancel'])
  const b=writer({finishOk:false});await assert.rejects(writeNativePhoto('a.png',blob,b,undefined,undefined,fakeRead),/完成/);assert.equal(b.calls.at(-1),'cancel')
  const c=writer();await writeNativePhoto('a.png',blob,c,undefined,undefined,fakeRead);assert.deepEqual(c.calls,['begin','append','append','append','finish'])
})
