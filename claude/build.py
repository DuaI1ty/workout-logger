"""Builds claude/index.html, the single-file version hosted as a Claude artifact.

It shares app.js and exercises.js with the standalone site and inlines them,
plus claude/head.html (page + styles) and claude/history.js (your Excel history).
Run from the repo root:  python3 claude/build.py
"""
from pathlib import Path
root = Path(__file__).resolve().parent.parent
js = "\n".join((root / p).read_text() for p in ["exercises.js", "claude/history.js", "app.js"])
html = (root / "claude/head.html").read_text() + "<script>\n" + js.replace("</", "<\\/") + "\n</script>\n</body>\n</html>\n"
(root / "claude/index.html").write_text(html)
print("wrote claude/index.html", len(html), "bytes")
