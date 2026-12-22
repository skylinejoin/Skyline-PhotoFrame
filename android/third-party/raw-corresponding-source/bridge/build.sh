#!/usr/bin/env bash
set -euo pipefail
[ $# -eq 1 ] || { echo "usage: $0 /path/to/LibRaw-0.22.1-source"; exit 2; }
src=$(realpath "$1")
here=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$here/dist"
# Source manifest is the official release's Makefile.am, not wildcard discovery.
mapfile -t files < <(python3 - "$src" <<'PY'
import pathlib,re,sys
src=pathlib.Path(sys.argv[1])
m=re.search(r'^lib_libraw_a_SOURCES\s*=\s*(.+?)(?:\n\n|\nlib_)',(src/'Makefile.am').read_text(),re.M|re.S)
assert m
for x in re.findall(r'src/[\w/]+\.cpp',m.group(1)): print(src/x)
PY
)
test "${#files[@]}" -gt 50
em++ -std=c++17 -O2 -fexceptions -I"$src" -DUSE_JPEG -DUSE_JPEG8 -DUSE_ZLIB \
  -sUSE_LIBJPEG=1 -sUSE_ZLIB=1 -sDISABLE_EXCEPTION_CATCHING=0 \
  -sMODULARIZE=1 -sEXPORT_NAME=createPhotoFrameRawCore -sENVIRONMENT=worker,node \
  -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=33554432 -sMAXIMUM_MEMORY=1073741824 \
  -sEXPORTED_RUNTIME_METHODS=UTF8ToString,HEAPU8 \
  -sEXPORTED_FUNCTIONS=_malloc,_free,_pf_release_image,_pf_reset,_pf_load,_pf_width,_pf_height,_pf_raw_width,_pf_raw_height,_pf_raw_bits,_pf_raw_colors,_pf_lens,_pf_software,_pf_make,_pf_model,_pf_iso,_pf_shutter,_pf_aperture,_pf_focal_length,_pf_timestamp,_pf_flip,_pf_error,_pf_process,_pf_image,_pf_image_width,_pf_image_height,_pf_image_colors,_pf_image_length \
  "${files[@]}" "$here/core.cpp" -o "$here/dist/raw-core.js"
cp "$here/worker.js" "$here/dist/worker.js"
sha256sum "$here/dist/"*
