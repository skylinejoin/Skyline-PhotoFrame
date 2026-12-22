#!/usr/bin/env python3
"""Rebuild exact LibRaw source and independent bridge using emsdk 4.0.10.
Run after source emsdk_env.sh. No global installation is needed.
"""
import argparse, concurrent.futures, os, pathlib, re, shutil, subprocess
p=argparse.ArgumentParser();p.add_argument('source');p.add_argument('bridge');p.add_argument('out');p.add_argument('--jobs',type=int,default=4);a=p.parse_args()
src=pathlib.Path(a.source).resolve();bridge=pathlib.Path(a.bridge).resolve();out=pathlib.Path(a.out).resolve();out.mkdir(parents=True,exist_ok=False)
objects=out/'objects';objects.mkdir()
v=subprocess.check_output(['em++','--version'],text=True)
assert '4.0.10' in v,v
print(v.splitlines()[0],flush=True)
m=re.search(r'^lib_libraw_a_SOURCES\s*=\s*(.+?)(?:\n\n|\nlib_)',(src/'Makefile.am').read_text(),re.M|re.S);assert m
files=[src/x for x in re.findall(r'src/[\w/]+\.cpp',m.group(1))]
assert len(files)==79
common=['-std=c++17','-O2','-fexceptions','-I'+str(src),'-DUSE_JPEG','-DUSE_JPEG8','-DUSE_ZLIB','-sUSE_LIBJPEG=1','-sUSE_ZLIB=1']
compile_flags=common+['-sDISABLE_EXCEPTION_CATCHING=0','-sALLOW_MEMORY_GROWTH=1','-sINITIAL_MEMORY=33554432','-sMAXIMUM_MEMORY=1073741824']
def compile(pair):
 i,f=pair;dest=objects/f'{f.stem}_{i}.o'
 subprocess.run(['em++',*compile_flags,'-c',str(f),'-o',str(dest)],check=True)
 return dest
with concurrent.futures.ThreadPoolExecutor(max_workers=a.jobs) as pool:objs=list(pool.map(compile,enumerate(files)))
# The prior reference relink sorted temporary object basenames with this
# exact command; preserve it for byte-for-byte comparison on same toolchain.
ordered=subprocess.check_output(['sort','-t_','-k2,2n'],input='\n'.join(str(x) for x in objs)+'\n',text=True).splitlines()
core=objects/'core-new.o'
subprocess.run(['em++',*common,'-c',str(bridge/'core.cpp'),'-o',str(core)],check=True)
exports='_malloc,_free,_pf_release_image,_pf_reset,_pf_load,_pf_width,_pf_height,_pf_raw_width,_pf_raw_height,_pf_raw_bits,_pf_raw_colors,_pf_lens,_pf_software,_pf_make,_pf_model,_pf_iso,_pf_shutter,_pf_aperture,_pf_focal_length,_pf_timestamp,_pf_flip,_pf_error,_pf_process,_pf_image,_pf_image_width,_pf_image_height,_pf_image_colors,_pf_image_length'
dist=out/'dist';dist.mkdir()
subprocess.run(['em++','-O2','-fexceptions','-sUSE_LIBJPEG=1','-sUSE_ZLIB=1','-sDISABLE_EXCEPTION_CATCHING=0','-sMODULARIZE=1','-sEXPORT_NAME=createPhotoFrameRawCore','-sENVIRONMENT=worker,node','-sALLOW_MEMORY_GROWTH=1','-sINITIAL_MEMORY=33554432','-sMAXIMUM_MEMORY=1073741824','-sEXPORTED_RUNTIME_METHODS=UTF8ToString,HEAPU8','-sEXPORTED_FUNCTIONS='+exports,*ordered,str(core),'-o',str(dist/'raw-core.js')],check=True)
shutil.copyfile(bridge/'worker.js',dist/'worker.js')
print('Rebuild complete',dist,flush=True)
