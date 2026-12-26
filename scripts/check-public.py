"""Inspect generated browser assets, including PDF text and clickable annotations."""
import html
import json
import re
from pathlib import Path
from urllib.parse import unquote
import fitz  # PyMuPDF

policy = json.loads(Path("private/public-policy.json").read_text())
allowed = set(policy["allowed"]) | set("""
example.com schema.org www.w3.org www.sitemaps.org openrouter.ai
reactrouter.com react.dev dejavu-fonts.github.io www.debian.org dash.cloudflare.com
""".split())
domains = set(json.loads(Path("private/source-labels.json").read_text())) - allowed
names = re.compile(policy["names"], re.I)
errors = []
for p in Path("dist").rglob("*"):
    if not p.is_file() or p.parts[1] in ("server", ".openai", ".vite"):
        continue
    if p.suffix == ".pdf":
        with fitz.open(p) as pdf:
            data = str(pdf.metadata) + "\n".join(page.get_text() + str(page.get_links()) for page in pdf)
    elif p.suffix in {".js",".mjs",".json",".csv",".txt",".md",".html",".xml",".css",".svg",".map"}:
        data = p.read_text()
    else:
        continue
    data = unquote(html.unescape(data)).lower().replace(r"\/", "/")
    bad = {d for d in domains if d in data}
    bad.update(names.findall(data))
    if p.name == "geo-ai-pilot-v1-chatgpt.json": bad.add("private filename")
    bad.update(set(re.findall(r'(?:https?:|href=["\x27])//([a-z0-9.-]+)',data)) - allowed)
    if "geo-ai-pilot-v1-chatgpt.json" in data or '"fullanswer":' in data:
        bad.add("original archive")
    if bad:
        errors.append(f"{p}: {sorted(bad)}")
if errors:
    raise SystemExit("\n".join(errors))
print("Public research and outbound links checked.")
