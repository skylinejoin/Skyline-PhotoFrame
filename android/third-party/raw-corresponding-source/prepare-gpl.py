#!/usr/bin/env python3
"""Deterministically prepare the exact LibRaw 0.22.1 source copy under LGPL 2.1 §3.
Only current license notice references are changed; history and third-party
license notices remain unchanged. All alterations are recorded with SHA-256.
"""
import argparse, hashlib, json, pathlib, re, tarfile
SHA='a789dc4e2409e2901d93793a4e0b80c7b49d0d97cf6ad71c850eb7616acfd786'
GPL_SHA='3972dc9744f6499f0f9b2dbf76696f2ae7ad8af9b23dde66d6af86c9dfb36986'
DATE='2026-12-22'
OLD=b'GNU LESSER GENERAL PUBLIC LICENSE version 2.1'
NEW=b'GNU GENERAL PUBLIC LICENSE version 3'
REF=b'LICENSE.LGPL'
NEWREF=b'LICENSE.GPL'
def h(b):return hashlib.sha256(b).hexdigest()
def inventory(root):
 return {str(p.relative_to(root)):h(p.read_bytes()) for p in root.rglob('*') if p.is_file()}
def run(args):
 tar=pathlib.Path(args.upstream).resolve(); gpl=pathlib.Path(args.gpl).resolve()
 assert h(tar.read_bytes())==SHA,'wrong upstream archive'
 assert h(gpl.read_bytes())==GPL_SHA,'unexpected GPL text'
 out=pathlib.Path(args.destination).resolve()
 if out.exists():raise SystemExit('Destination already exists; choose a new directory.')
 out.mkdir(parents=True)
 with tarfile.open(tar) as tf: tf.extractall(out,filter='data')
 root=out/'LibRaw-0.22.1'; initial=inventory(root); report=[]; ncomments=0
 def alter(p,b,new,kind):
  assert b!=new
  p.write_bytes(new);report.append({'path':str(p.relative_to(root)),'kind':kind,'old_sha256':h(b),'new_sha256':h(new)})
 for p in sorted(root.rglob('*')):
  if not p.is_file():continue
  b=p.read_bytes()
  if OLD not in b:continue
  assert b.count(OLD)==1
  if p.suffix in ('.cpp','.c','.h','.hpp'):
   # Exact bytes are changed only inside the original opening block comment.
   start=b.find(b'/*');end=b.find(b'*/',start+2)
   assert start>=0 and end>start and start<=b.index(OLD)<end
   assert b.count(REF)==1 and start<=b.index(REF)<end
   new=b.replace(OLD,NEW).replace(REF,NEWREF)
   new_end=new.find(b'*/',start+2)
   assert b[:start]==new[:start] and b[end+2:]==new[new_end+2:]
   assert new.count(b'\n')==b.count(b'\n'),'unexpected source line-count change'
   ncomments+=1
   alter(p,b,new,'opening_license_comment_only')
  else:
   assert p.name in ('COPYRIGHT','README.md')
   new=b.replace(OLD,NEW).replace(REF,NEWREF)
   alter(p,b,new,'current_license_notice_only')
 # Another current notice uses a different capitalization and HTML link.
 p=root/'doc/index.html'; b=p.read_bytes()
 old=b'<li><a href="http://www.gnu.org/licenses/lgpl-2.1.html">GNU Lesser General Public License, version 2.1</a></li>'
 new=b'<li><a href="https://www.gnu.org/licenses/gpl-3.0.html">GNU General Public License, version 3</a></li>'
 assert b.count(old)==1
 alter(p,b,b.replace(old,new),'current_html_license_notice_only')
 assert ncomments==110 and len(report)==113
 # Do not rewrite historical license texts/changelog or third-party notices.
 # Add the new license/election material to upstream's source-doc distribution list.
 for name in ('Makefile.am','Makefile.in'):
  p=root/name;b=p.read_bytes();old=b'LICENSE.LGPL \\\n';assert b.count(old)==1
  new=b'LICENSE.LGPL \\\n\t\t\tLICENSE.GPL \\\n\t\t\tPHOTOFRAME-GPL-ELECTION.md \\\n'
  alter(p,b,b.replace(old,new),'source_distribution_docs_list')
 (root/'LICENSE.GPL').write_bytes(gpl.read_bytes())
 election=f"""# License election for the Skyline PhotoFrame copy of LibRaw 0.22.1

Date: {DATE}

The upstream unmodified LibRaw 0.22.1 publication offers LGPL 2.1 or CDDL
1.0. For this particular distributed copy, the LGPL 2.1 choice was made
and, pursuant to LGPL 2.1 Section 3, the terms of GNU GPL version 3
(ordinary GPL, version 3) are applied instead. This election is
irreversible for this copy and its derivative copies; it does not
change upstream's separately distributed pristine source.

All original LibRaw copyright and third-party attribution notices
are retained. The original LICENSE.LGPL, LICENSE.CDDL and Changelog.txt
are retained unchanged as provenance and historical evidence. New
LICENSE.GPL is the applicable GPLv3 text for this election. Upstream's
documentation about choosing/switching licenses refers to the original
upstream distribution, not a right to revert this elected copy.

The only code-file changes are the two original license comment
references in each of 110 files; no functional changes or other
copyright notices were made. Current COPYRIGHT, README.md and
doc/index.html license references are updated. The source distribution
documentation list includes this notice and GNU GPLv3 license text.
The pristine source archive is retained with SHA256 {SHA}.

This preparation is part of a GPLv3-combined Skyline PhotoFrame build;
licenses of separately attributed third-party components continue as
stated in their respective notices. Full corresponding source,
modifications, wrapper and build scripts must accompany or remain
available with any distributed combined binary in accordance with GPLv3.
"""
 (root/'PHOTOFRAME-GPL-ELECTION.md').write_text(election,encoding='utf-8',newline='\n')
 # Leave upstream texts untouched; scan that no outstanding current LGPL notice survives.
 remaining={}
 for p in root.rglob('*'):
  if p.is_file():
   rel=str(p.relative_to(root));b=p.read_bytes()
   if b'\0' in b:continue
   hits=[l.decode('utf8','replace').strip() for l in b.splitlines() if re.search(br'(?:LGPL|LESSER GENERAL PUBLIC LICENSE|Lesser General Public License|lgpl-2\.1)',l)]
   if hits:remaining[rel]=hits
 expected={'LICENSE.LGPL','Changelog.txt','Makefile.am','Makefile.in','PHOTOFRAME-GPL-ELECTION.md'}
 assert set(remaining)==expected,f'unexpected residual LGPL reference: {set(remaining)-expected}'
 final=inventory(root)
 assert initial['LICENSE.LGPL']==final['LICENSE.LGPL'] and initial['LICENSE.CDDL']==final['LICENSE.CDDL'] and initial['Changelog.txt']==final['Changelog.txt']
 changed={n for n in initial if initial[n]!=final[n]}
 assert changed=={x['path'] for x in report}
 assert set(final)-set(initial)=={'LICENSE.GPL','PHOTOFRAME-GPL-ELECTION.md'}
 manifest={'archive_sha256':SHA,'gpl_text_sha256':GPL_SHA,'election_date':DATE,'opening_comments':ncomments,'current_notices_changed':113,'packaging_lists_changed':2,'changed':report,'added':{n:final[n] for n in set(final)-set(initial)},'historical_licence_files_unchanged':{n:final[n] for n in ['LICENSE.LGPL','LICENSE.CDDL','Changelog.txt']},'remaining_LGPL_references':remaining,'total_original_files':len(initial),'total_final_files':len(final)}
 (out/'GPL-ELECTION-VERIFICATION.json').write_text(json.dumps(manifest,indent=2,sort_keys=True),encoding='utf-8')
 print(json.dumps({k:manifest[k] for k in ('opening_comments','current_notices_changed','packaging_lists_changed','total_original_files','total_final_files')},indent=2))
 print(root)
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('upstream');p.add_argument('gpl');p.add_argument('destination');run(p.parse_args())
