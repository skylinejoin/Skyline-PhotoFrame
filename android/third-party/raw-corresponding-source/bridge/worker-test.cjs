// SPDX-License-Identifier: GPL-3.0-only
const {Worker}=require('node:worker_threads');const fs=require('node:fs');const path=require('node:path');
const assert=require('node:assert/strict');const crypto=require('node:crypto');
const w=new Worker(path.join(__dirname,'node-worker.cjs'));
let id=0;
async function request(type,params={},transfer=[]){
 const rid=++id;
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{cleanup();reject(Error(type+' timeout'))},90000);
  const cleanup=()=>{clearTimeout(timer);w.off('message',msg);w.off('error',err)};
  const msg=m=>{if(m.id!==rid)return;cleanup();m.type==='error'?reject(Error(m.error)):resolve(m.result)};
  const err=e=>{cleanup();reject(e)};
  w.on('message',msg);w.on('error',err);w.postMessage({id:rid,type,...params},transfer);
 });
}
async function load(file){const b=fs.readFileSync(file);const data=b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);return request('load',{filename:path.basename(file),data},[data]);}
(async()=>{
 await request('init',{coreUrl:path.join(__dirname,'dist/raw-core.js'),wasmUrl:path.join(__dirname,'dist/raw-core.wasm')});
 await assert.rejects(request('process',{}));
 const summary=[];
 for(const file of process.argv.slice(2)){
  for(const halfSize of [false,true]){
   const t=Date.now(),metadata=await load(file),loadedAt=Date.now();
   const image=await request('process',{options:{halfSize,colorSpace:'srgb',cameraWhiteBalance:true,highlightMode:2}});
   assert.ok(image.width&&image.height&&image.colors>=3&&image.colors<=4);
   assert.equal(image.data.length,image.width*image.height*image.colors);
   assert.ok(image.data.some(x=>x!==0));assert.ok(image.data.some(x=>x!==image.data[0]));
   const sha256=crypto.createHash('sha256').update(image.data).digest('hex');
   const rec={file:path.basename(file),metadata,halfSize,width:image.width,height:image.height,colors:image.colors,decodedBytes:image.data.length,sha256,loadMs:loadedAt-t,decodeMs:Date.now()-loadedAt,elapsedMs:Date.now()-t,rss:process.memoryUsage().rss,maxRSS:process.resourceUsage().maxRSS*1024};
   if(!halfSize&&process.env.COMPARE_DIR){
    const oldFile=path.join(process.env.COMPARE_DIR,path.basename(file)+'.rgb');
    if(fs.existsSync(oldFile)){
     const old=fs.readFileSync(oldFile);rec.oldBytes=old.length;
     if(old.length===image.data.length){let sum=0,max=0,sq=0,diff=0; for(let i=0;i<old.length;i++){const v=Math.abs(old[i]-image.data[i]);sum+=v;sq+=v*v;max=Math.max(max,v);if(v)diff++;}rec.pixelComparison={mae:sum/old.length,rmse:Math.sqrt(sq/old.length),maxDiff:max,differentChannels:diff};}
    }
   }
   summary.push(rec);console.log(JSON.stringify(rec));
   await request('reset');
  }
 }
 const malformed=new ArrayBuffer(64);await assert.rejects(request('load',{filename:'bad.dng',data:malformed},[malformed]));
 const m=await load(process.argv[2]);assert.ok(m.width>0);await request('reset');
 console.log('PASS malformed rejection and recovery; '+summary.length+' decoded outputs');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>w.terminate());
