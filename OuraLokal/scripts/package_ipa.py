#!/usr/bin/env python3
"""Package an unsigned app for local signing. Not part of the public source ZIP."""
import sys,zipfile
from pathlib import Path
app=Path(sys.argv[1]);target=Path(sys.argv[2])
if not (app/'Info.plist').is_file():raise SystemExit('Built App.app not found')
target.parent.mkdir(parents=True,exist_ok=True)
with zipfile.ZipFile(target,'w',zipfile.ZIP_DEFLATED) as z:
 for p in sorted(app.rglob('*')):
  if not p.is_file():continue
  if p.is_symlink():raise SystemExit('Unexpected symlink in app')
  i=zipfile.ZipInfo('Payload/App.app/'+p.relative_to(app).as_posix(),(2020,1,1,0,0,0));i.compress_type=zipfile.ZIP_DEFLATED;i.external_attr=(p.stat().st_mode&0o777)<<16
  z.writestr(i,p.read_bytes())
print('Unsigned IPA created:',target)
