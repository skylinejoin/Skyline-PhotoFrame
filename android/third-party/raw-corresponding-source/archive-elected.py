#!/usr/bin/env python3
"""Create deterministic tar.gz from already verified elected source."""
import gzip,pathlib,sys,tarfile
root=pathlib.Path(sys.argv[1]);dst=pathlib.Path(sys.argv[2])
with dst.open('xb') as f:
 with gzip.GzipFile(filename='',fileobj=f,mode='wb',mtime=0) as gz:
  with tarfile.open(fileobj=gz,mode='w') as t:
   for p in [root]+sorted(root.rglob('*')):
    arc=pathlib.Path(root.name)/p.relative_to(root)
    info=t.gettarinfo(str(p),str(arc));info.uid=info.gid=0;info.uname=info.gname='';info.mtime=0
    if p.is_file():
     with p.open('rb') as src:t.addfile(info,src)
    else:t.addfile(info)
