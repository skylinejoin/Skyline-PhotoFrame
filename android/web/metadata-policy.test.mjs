import test from 'node:test'
import assert from 'node:assert/strict'
import ExifReader from 'exifreader'
import { mergeCameraTags, readBoundedMetadata, metadataReadLimits } from './metadata-policy.js'
const tag = (value, description) => ({ value, description: description ?? String(value) })
test('original wins over RAW and NEF; only missing permitted fields are filled', () => {
  const original = { Make: tag('Original'), ISO: tag(100), WhiteBalance: tag(0), DateTimeOriginal: tag('2026:01:02 03:04:05') }
  const raw = { Make: tag('RAW'), LensModel: tag('Raw lens'), ExposureTime: tag([1,250]), ISOSpeedRatings: tag(400) }
  const reference = { Make: tag('Reference'), LensModel: tag('NEF lens'), FNumber: tag([28,10]), WhiteBalance: tag(1),
    PhotographicSensitivity: tag(800), RecommendedExposureIndex: tag(800), DateTimeOriginal: tag('2020:01:01 01:02:03'),
    OffsetTimeOriginal: tag('+08:00'), GPSLatitude: tag(12), RecordedColorProfile: tag('N-Log'), DroneYaw: tag(30) }
  const result = mergeCameraTags(original, raw, reference)
  assert.equal(result.Make.value, 'Original')
  assert.equal(result.LensModel.value, 'Raw lens')
  assert.deepEqual(result.FNumber.value, [28,10])
  assert.equal(result.WhiteBalance.value, 0)
  assert.equal(result.ISO.value, 100)
  assert.equal(result.ISOSpeedRatings, undefined)
  assert.equal(result.PhotographicSensitivity, undefined)
  assert.equal(result.RecommendedExposureIndex, undefined)
  assert.equal(result.DateTimeOriginal.value, '2026:01:02 03:04:05')
  for (const key of ['OffsetTimeOriginal', 'GPSLatitude', 'RecordedColorProfile', 'DroneYaw']) assert.equal(result[key], undefined)
})
test('reference can fill absent ISO and date groups; blank tags are missing', () => {
  const reference = { Make: tag('Nikon'), PhotographicSensitivity: tag(640), DateTimeOriginal: tag('2026:12:22 10:30:00'), OffsetTimeOriginal: tag('+08:00') }
  const result = mergeCameraTags({ Make: { value: '', description: '' } }, undefined, reference)
  assert.equal(result.Make.value, 'Nikon')
  assert.equal(result.PhotographicSensitivity.value, 640)
  assert.equal(result.OffsetTimeOriginal.value, '+08:00')
})
function fakeFile(size, reads) {
  return { size, slice(start,end) { assert.equal(start,0); reads.push(end); return { arrayBuffer: async () => ({ byteLength:end }) } } }
}
test('larger bounded read fills fields beyond first 2 MiB even when early metadata exists', async () => {
  const reads=[]
  const result = await readBoundedMetadata(fakeFile(100*1024*1024, reads), buf =>
    buf.byteLength === metadataReadLimits[0] ? { Make: tag('Nikon') } : { LensModel: tag('Late lens') })
  assert.deepEqual(reads, metadataReadLimits)
  assert.equal(result.Make.value,'Nikon')
  assert.equal(result.LensModel.value,'Late lens')
})
test('larger parse failure retains valid early metadata; small file read once', async () => {
  const reads=[]
  const result = await readBoundedMetadata(fakeFile(15*1024*1024,reads), buf => {
    if(buf.byteLength > metadataReadLimits[0]) throw Error('truncated')
    return { ISO: tag(200) }
  })
  assert.equal(result.ISO.value,200)
  assert.deepEqual(reads,metadataReadLimits)
  const small=[]
  await readBoundedMetadata(fakeFile(12345,small), () => ({}))
  assert.deepEqual(small,[12345])
})

test('real ExifReader TIFF fixture has one readable tag and a late field beyond 2 MiB', async () => {
  const offset=3*1024*1024,bytes=new Uint8Array(offset+12),view=new DataView(bytes.buffer)
  bytes.set([0x49,0x49,0x2a,0,8,0,0,0])
  view.setUint16(8,2,true)
  function field(at,id,count,address) {
    view.setUint16(at,id,true);view.setUint16(at+2,2,true)
    view.setUint32(at+4,count,true);view.setUint32(at+8,address,true)
  }
  field(10,0x010f,6,offset);field(22,0x0110,4,0)
  bytes.set([90,102,99,0],30);bytes.set([78,105,107,111,110,0],offset)
  const parse=buffer => ExifReader.load(buffer,{expanded:true}).exif || {}
  const first = parse(bytes.slice(0,metadataReadLimits[0]).buffer)
  assert.equal(first.Model.description,'Zfc')
  assert.equal(first.Make.description,'<faulty value>')
  assert.equal(mergeCameraTags(first,{}, {Make:tag('Reference')}).Make.description,'Reference')
  const merged=await readBoundedMetadata(new Blob([bytes]),parse)
  assert.equal(merged.Model.description,'Zfc')
  assert.equal(merged.Make.description,'Nikon')
})
