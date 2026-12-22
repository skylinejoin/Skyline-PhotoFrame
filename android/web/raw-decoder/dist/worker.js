// SPDX-License-Identifier: GPL-3.0-only
let core, input=0, phase='new', busy=false;
const maxInput=192*1024*1024, maxPixels=80000000;
function reset(){
  if(core){core._pf_reset();if(input)core._free(input);}
  input=0;phase=core?'ready':'new';
}
function ok(code){if(code)throw new Error(core.UTF8ToString(core._pf_error(code)));}
function str(p){return core.UTF8ToString(p);}
self.onmessage=async ({data:m})=>{
  if(busy){self.postMessage({id:m.id,type:'error',error:'RAW worker busy'});return;}
  busy=true;
  try{
    let result, transfer=[];
    if(m.type==='init'){
      if(phase!=='new')throw new Error('RAW worker already initialized');
      importScripts(m.coreUrl);
      core=await createPhotoFrameRawCore({locateFile:p=>p.endsWith('.wasm')?m.wasmUrl:p});
      phase='ready';result=true;
    }else if(m.type==='load'){
      if(!core||phase!=='ready')throw new Error('RAW worker not ready');
      if(!(m.data instanceof ArrayBuffer)||!m.data.byteLength||m.data.byteLength>maxInput)throw new Error('RAW input size invalid');
      input=core._malloc(m.data.byteLength);
      if(!input)throw new Error('RAW allocation failed');
      core.HEAPU8.set(new Uint8Array(m.data),input);
      ok(core._pf_load(input,m.data.byteLength));
      phase='loaded';
      result={width:core._pf_width(),height:core._pf_height(),cameraMake:str(core._pf_make()),cameraModel:str(core._pf_model()),iso:core._pf_iso(),shutter:core._pf_shutter(),aperture:core._pf_aperture(),focalLength:core._pf_focal_length(),timestamp:core._pf_timestamp(),flip:core._pf_flip()};
      // Compatibility aliases and parsed EXIF remain handled by app as before.
      result.rawWidth=core._pf_raw_width();result.rawHeight=core._pf_raw_height();result.bitsPerSample=core._pf_raw_bits();result.colors=core._pf_raw_colors();result.lens=str(core._pf_lens());result.software=str(core._pf_software());
      result.make=result.cameraMake;result.model=result.cameraModel;result.isoSpeed=result.iso;result.flipValue=result.flip;
      result.orientation=({0:1,3:3,5:8,6:6})[result.flip]??1;
      result.timestamp=Number.isFinite(result.timestamp)&&result.timestamp>0&&result.timestamp<8.64e12?new Date(result.timestamp*1000).toISOString().replace('.000',''): '';
    }else if(m.type==='process'){
      if(phase!=='loaded')throw new Error('RAW has not been loaded');
      const o=m.options||{};
      if(o.colorSpace!==undefined&&o.colorSpace!=='srgb')throw new Error('Unsupported RAW color space');
      if(o.cameraWhiteBalance!==undefined&&o.cameraWhiteBalance!==true)throw new Error('Unsupported RAW white balance');
      if(o.highlightMode!==undefined&&o.highlightMode!==2)throw new Error('Unsupported RAW highlight mode');
      ok(core._pf_process(o.halfSize?1:0));
      const width=core._pf_image_width(),height=core._pf_image_height(),colors=core._pf_image_colors(),length=core._pf_image_length(),ptr=core._pf_image();
      if(!ptr||!width||!height||width*height>maxPixels||colors<3||colors>4||length!==width*height*colors||ptr+length>core.HEAPU8.length)throw new Error('RAW output invalid');
      const data=core.HEAPU8.slice(ptr,ptr+length);
      core._pf_release_image();
      phase='processed';result={width,height,colors,bitsPerSample:8,data};transfer=[data.buffer];
    }else if(m.type==='reset'){
      if(!core)throw new Error('RAW worker not initialized');
      reset();result=true;
    }else throw new Error('Unrecognized RAW request');
    self.postMessage({id:m.id,type:'result',result},transfer);
  }catch(e){
    try{reset();}catch{}
    self.postMessage({id:m.id,type:'error',error:String(e?.message||e)});
  }finally{busy=false;}
};
