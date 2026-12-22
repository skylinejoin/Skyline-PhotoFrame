#!/usr/bin/env python3
"""Install exact, verified Emscripten port tarballs in a NEW disposable cache.
Port recipes in Emscripten 4.0.10 pin their SHA512; validate those and create
the marker expected by SDK's fetch_port_artifact so it works offline.
"""
import hashlib,pathlib,shutil,sys,tarfile
sources=pathlib.Path(sys.argv[1]).resolve();cache=pathlib.Path(sys.argv[2]).resolve()
if cache.exists():raise SystemExit('Choose a new empty cache path, not existing SDK cache.')
cache.mkdir(parents=True)
ports=cache/'ports';ports.mkdir()
specs=[
 ('zlib','zlib.3.1.tar.gz','https://github.com/madler/zlib/archive/refs/tags/v1.3.1.tar.gz','8c9642495bafd6fad4ab9fb67f09b268c69ff9af0f4f20cf15dfc18852ff1f312bd8ca41de761b3f8d8e90e77d79f2ccacd3d4c5b19e475ecf09d021fdfe9088'),
 ('libjpeg','libjpeg.v9f.tar.gz','https://storage.googleapis.com/webassembly/emscripten-ports/jpegsrc.v9f.tar.gz','7f733d79cf176c690dcf127352f9aa7ec48000455944f286faae606cdeada6f6865b4a3f9f01bda8947b5b1089bb3e52d2b56879b6e871279ec5cbd1829304dc')]
for name,filename,url,sha in specs:
 p=sources/filename;assert hashlib.sha512(p.read_bytes()).hexdigest()==sha
 folder=ports/name;folder.mkdir()
 shutil.copyfile(p,ports/filename)
 with tarfile.open(p) as t:t.extractall(folder,filter='data')
 (folder/'.emscripten_url').write_text(url+'\n')
 print('verified and seeded',name)
