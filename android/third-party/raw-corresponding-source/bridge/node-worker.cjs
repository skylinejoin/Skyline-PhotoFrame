// Test-only adapter: emulates classic browser importScripts in an actual Node Worker.
const {parentPort}=require('node:worker_threads');
global.self=global;
global.importScripts=url=>{global.createPhotoFrameRawCore=require(url)};
global.postMessage=(data,transfer)=>parentPort.postMessage(data,transfer);
require('./dist/worker.js');
parentPort.on('message',data=>global.onmessage({data}));
