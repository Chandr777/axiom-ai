from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
root=Path(__file__).resolve().parent.parent
out=root/'dist'/'downloads'/'axiom-observatory-source.zip';out.parent.mkdir(parents=True,exist_ok=True)
skip={'.git','node_modules','dist','.sites-runtime','.vercel'}
with ZipFile(out,'w',ZIP_DEFLATED) as z:
 for p in root.rglob('*'):
  rel=p.relative_to(root)
  if not p.is_file() or any(x in skip for x in rel.parts) or str(rel).startswith('src/assets/') or p.name=='assets.js' or (p.name.startswith('.env') and p.name!='.env.example') or p.name.startswith('.dev.vars') or p.suffix in ['.tar','.gz','.zip']:continue
  z.write(p,rel)
print('Source archive:',round(out.stat().st_size/1024),'KB')
