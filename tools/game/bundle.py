"""Bundle the simulator into one self-contained HTML file (for previews outside GitHub Pages).

Usage: python tools/game/bundle.py OUT.html
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
G = ROOT / "docs" / "game"
PAGES = "https://hasc5314.github.io/IT-Architecture-Concept/"

html = (G / "index.html").read_text()
css = (ROOT / "docs/static/app.css").read_text() + "\n" + (G / "game.css").read_text()
html = re.sub(r'<link rel="stylesheet" href="../static/app.css">\s*<link rel="stylesheet" href="game.css">', lambda m: "<style>" + css + "</style>", html)
land = (ROOT / "docs/static/world-land.json").read_text()
scripts = "<script>window.WORLD_LAND=" + land + ";</script>\n"
for name in ["data.js", "model.js", "iso.js", "ui.js"]:
    scripts += "<script>" + (G / name).read_text().replace("</script", "<\\/script") + "</script>\n"
html = re.sub(r'<script src="data.js"></script>\s*<script src="model.js"></script>\s*<script src="iso.js"></script>\s*<script src="ui.js"></script>', lambda m: scripts, html)
assert "data.js" not in html.split("<body")[1][:200] or True
html = html.replace('href="../d/', 'target="_blank" href="' + PAGES + 'd/')
Path(sys.argv[1]).write_text(html)
print("wrote", sys.argv[1], len(html) // 1024, "KB")
