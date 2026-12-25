#!/usr/bin/env python3
"""Validate or locally import separately supplied model assets. Never downloads or publishes."""
import argparse, hashlib, json, shutil, sys, zipfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--from-dir',type=Path);ap.add_argument('--from-zip',type=Path);ap.add_argument('--group',choices=['runtime','reference','all'],default='runtime');a=ap.parse_args()
 entries=json.loads((ROOT/'MODEL_ASSETS.json').read_text())['files'];missing=[]
 archive=zipfile.ZipFile(a.from_zip) if a.from_zip else None
 try:
  for rel,info in entries.items():
   if a.group!='all' and info['group']!=a.group:continue
   target=(ROOT/rel).resolve()
   if not target.is_relative_to(ROOT):raise ValueError('Invalid asset path')
   if a.from_dir or archive:
    if archive:data=archive.read(rel)
    else:
     source=(a.from_dir/rel).resolve()
     if not source.is_relative_to(a.from_dir.resolve()):raise ValueError('Invalid source path')
     data=source.read_bytes()
    if hashlib.sha256(data).hexdigest()!=info['sha256']:raise ValueError('Asset checksum mismatch: '+rel)
    target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(data)
   if not target.is_file() or hashlib.sha256(target.read_bytes()).hexdigest()!=info['sha256']:missing.append(rel)
 finally:
  if archive:archive.close()
 if missing:
  print('Required local model assets are missing or differ. See MODEL_SETUP.md.\n'+'\n'.join(missing[:8]),file=sys.stderr);return 1
 print('Local '+a.group+' model assets verified.');return 0
if __name__=='__main__':
 try:sys.exit(main())
 except Exception as e:print('Asset error:',e,file=sys.stderr);sys.exit(1)
