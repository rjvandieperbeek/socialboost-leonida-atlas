#!/usr/bin/env python3
"""Make the static web host load its big JSON data files (wiki is 5 MB) as gzip-packed
copies (<name>.gzbin) and unpack them in the browser. The server does not compress
JSON, and phones on mobile data fail to load the raw 5 MB file ("wiki data could not be loaded").
Falls back to the raw .json file if packing/unpacking is not available."""
import gzip, sys
from pathlib import Path

site = Path(sys.argv[1])
host = site / "static-host.js"
src = host.read_text(encoding="utf-8")
old = "if (FILES[path] && method === 'GET') return realFetch(FILES[path]);"
if old not in src:
    raise SystemExit("static-host.js: expected FILES fetch line not found")
helper = """
  // SocialBoost: big JSON files are shipped gzip-packed (.gzbin) because mobile connections cannot load 5 MB raw.
  async function fetchPacked(file) {
    try {
      if (typeof DecompressionStream === 'function') {
        const packed = await realFetch(file.replace(/\\.json$/, '.gzbin'), { cache: 'no-cache' }); // revalidate: new data must show at once
        if (packed.ok && packed.body) {
          return new Response(packed.body.pipeThrough(new DecompressionStream('gzip')), { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
        }
      }
    } catch (e) { /* fall back to the raw file */ }
    return realFetch(file, { cache: 'no-cache' });
  }
"""
marker = "  async function answer(path, params, init) {"
if marker not in src:
    raise SystemExit("static-host.js: answer() marker not found")
src = src.replace(marker, helper + marker, 1).replace(old, "if (FILES[path] && method === 'GET') return fetchPacked(FILES[path]);", 1)
host.write_text(src, encoding="utf-8")

packed = 0
for js in (site / "api").glob("*.json"):
    if js.stat().st_size > 100_000:
        (js.with_suffix(".gzbin")).write_bytes(gzip.compress(js.read_bytes(), 9, mtime=0))
        packed += 1
print(f"packed {packed} files; static-host.js patched")
