// SPDX-License-Identifier: GPL-3.0-only
// Independent C++ bridge; LibRaw library is an external dependency.
#include <libraw/libraw.h>
#include <cstdint>
#include <cstring>
#include <memory>
static std::unique_ptr<LibRaw> raw;
static libraw_processed_image_t *out=nullptr;
static bool loaded=false;
static constexpr uint64_t maxPixels=80000000;
static constexpr unsigned maxInput=192u*1024*1024;
static bool allowed(unsigned w,unsigned h){return w&&h&&uint64_t(w)*h<=maxPixels;}
extern "C" {
void pf_release_image(){ if(out){LibRaw::dcraw_clear_mem(out);out=nullptr;} }
void pf_reset(){pf_release_image();raw.reset();loaded=false;}
int pf_load(const void *data,unsigned n){
  pf_reset();
  if(!data||!n||n>maxInput) return -100001;
  raw=std::make_unique<LibRaw>();
  raw->imgdata.rawparams.max_raw_memory_mb=768;
  int e=raw->open_buffer(data,n);if(e){pf_reset();return e;}
  auto &s=raw->imgdata.sizes;
  if(!allowed(s.width,s.height)||!allowed(s.raw_width,s.raw_height)){pf_reset();return -100002;}
  loaded=true;return 0;
}
unsigned pf_width(){return loaded?raw->imgdata.sizes.width:0;}
unsigned pf_height(){return loaded?raw->imgdata.sizes.height:0;}
unsigned pf_raw_width(){return loaded?raw->imgdata.sizes.raw_width:0;}
unsigned pf_raw_height(){return loaded?raw->imgdata.sizes.raw_height:0;}
unsigned pf_raw_bits(){return loaded?raw->imgdata.color.raw_bps:0;}
unsigned pf_raw_colors(){return loaded?raw->imgdata.idata.colors:0;}
const char *pf_lens(){return raw->imgdata.lens.Lens;}
const char *pf_software(){return raw->imgdata.idata.software;}

const char *pf_make(){return raw->imgdata.idata.make;}
const char *pf_model(){return raw->imgdata.idata.model;}
float pf_iso(){return raw->imgdata.other.iso_speed;}
float pf_shutter(){return raw->imgdata.other.shutter;}
float pf_aperture(){return raw->imgdata.other.aperture;}
float pf_focal_length(){return raw->imgdata.other.focal_len;}
double pf_timestamp(){return static_cast<double>(raw->imgdata.other.timestamp);}
int pf_flip(){return raw->imgdata.sizes.flip;}
const char *pf_error(int e){return e==-100001?"RAW input size invalid":e==-100002?"RAW pixel dimensions exceed limit":e==-100003?"Unexpected decoded pixel format":LibRaw::strerror(e);}
int pf_process(int half){
  if(!loaded||out) return -100003;
  raw->imgdata.params.half_size=half?1:0;
  raw->imgdata.params.output_color=1; // sRGB
  raw->imgdata.params.output_bps=8;
  raw->imgdata.params.use_camera_wb=1;
  raw->imgdata.params.highlight=2;
  raw->imgdata.params.user_qual=3; // AHD (LibRaw standard)
  // Keep LibRaw default gamma (empirically matches the existing decoder).
  int e=raw->unpack();if(e)return e;
  e=raw->dcraw_process();if(e)return e;
  out=raw->dcraw_make_mem_image(&e);
  if(!out)return e?e:-100003;
  if(!allowed(out->width,out->height)||out->type!=LIBRAW_IMAGE_BITMAP||out->bits!=8||
     out->colors<3||out->colors>4||uint64_t(out->width)*out->height*out->colors!=out->data_size){
    pf_release_image();return -100003;
  }
  return 0;
}
const unsigned char *pf_image(){return out?out->data:nullptr;}
unsigned pf_image_width(){return out?out->width:0;}
unsigned pf_image_height(){return out?out->height:0;}
unsigned pf_image_colors(){return out?out->colors:0;}
unsigned pf_image_length(){return out?out->data_size:0;}
}
