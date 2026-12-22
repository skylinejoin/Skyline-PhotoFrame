import test from 'node:test'
import assert from 'node:assert/strict'
import { rasterSize, preflightRaster, checkedPixels, decodedPixelLimit, acceptQueue,
  maxQueueBytes, maxQueueItems, maxRawBytes, maxRasterBytes, MiB } from './resource-policy.js'
const dv = bytes => new DataView(Uint8Array.from(bytes).buffer)
function png(w,h) {
  const b = new ArrayBuffer(24), v=new DataView(b)
  v.setUint32(0,0x89504e47); v.setUint32(4,0x0d0a1a0a); v.setUint32(8,13); v.setUint32(12,0x49484452); v.setUint32(16,w); v.setUint32(20,h)
  return v
}
test('PNG/JPEG/GIF/BMP dimensions and invalid header', () => {
  assert.deepEqual(rasterSize(png(6000,4000)),{width:6000,height:4000})
  const jpeg = dv([0xff,0xd8,0xff,0xc0,0,11,8,8,0,12,0,1,1,0x11,0,0xff,0xd9])
  assert.deepEqual(rasterSize(jpeg),{width:3072,height:2048})
  assert.deepEqual(rasterSize(dv([71,73,70,56,57,97,32,0,16,0])),{width:32,height:16})
  const bmp=new DataView(new ArrayBuffer(26));bmp.setUint16(0,0x424d);bmp.setUint32(14,40,true);bmp.setInt32(18,400,true);bmp.setInt32(22,-300,true)
  assert.deepEqual(rasterSize(bmp),{width:400,height:300})
  assert.equal(rasterSize(dv([1,2,3,4])),null)
})
test('WebP VP8X, VP8L and VP8 headers', () => {
  const base=(chunk,n=30,len=10)=>{const a=new Uint8Array(n);a.set(Buffer.from('RIFF'),0);a.set(Buffer.from('WEBP'+chunk),8);new DataView(a.buffer).setUint32(16,len,true);return a}
  let a=base('VP8X');a[24]=99;a[27]=49
  assert.deepEqual(rasterSize(new DataView(a.buffer)),{width:100,height:50})
  a=base('VP8L',25,5);a[20]=0x2f;new DataView(a.buffer).setUint32(21,99|(49<<14),true)
  assert.deepEqual(rasterSize(new DataView(a.buffer)),{width:100,height:50})
  a=base('VP8 ');a.set([0x9d,1,0x2a],23);const v=new DataView(a.buffer);v.setUint16(26,100,true);v.setUint16(28,50,true)
  assert.deepEqual(rasterSize(v),{width:100,height:50})
})
test('pixel bomb rejected prior to full decode, reasonable files accepted, unknown fails closed', async () => {
  assert.throws(()=>checkedPixels(100000,100000,48_000_000),/像素过大/)
  assert.equal(checkedPixels(6000,4000,decodedPixelLimit(2)),24_000_000)
  assert.equal(decodedPixelLimit(undefined),48_000_000)
  assert.equal(decodedPixelLimit(8),64_000_000)
  await assert.rejects(preflightRaster(new Blob([png(100000,100000).buffer]),4),/像素过大/)
  assert.deepEqual(await preflightRaster(new Blob([png(6000,4000).buffer]),4),{width:6000,height:4000})
  await assert.rejects(preflightRaster(new Blob([new Uint8Array(20)]),4),/确认图片像素/)
})
const file=(name,size,lastModified=0)=>({name,size,lastModified})
const isRaw=f=>f.name.endsWith('.nef')
test('queue rejects oversized sources and duplicates; exact byte/count budgets enforced', () => {
  const existing=[file('1.nef',maxRawBytes)]
  const choices=[file('1.nef',maxRawBytes),file('2.nef',maxRawBytes+1),file('3.png',maxRasterBytes+1),
    file('4.nef',maxRawBytes),file('5.nef',maxRawBytes),file('6.nef',maxRawBytes),file('7.nef',1)]
  const {accepted,rejected,duplicates}=acceptQueue(existing,choices,isRaw)
  assert.equal(accepted.length,3);assert.equal(rejected,3);assert.equal(duplicates,1)
  assert.equal(existing[0].size+accepted.reduce((s,x)=>s+x.size,0),maxQueueBytes)
  const full=Array.from({length:maxQueueItems},(_,i)=>file(i+'.png',MiB))
  assert.equal(acceptQueue(full,[file('new.png',MiB)],isRaw).rejected,1)
})
