"""Package the extension into a reproducible ZIP (manifest.json at the root).

Usage:  python scripts/build.py      ->  dist/taobao-ko-translator-v<version>.zip
"""
import json
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILES = [
    "manifest.json",
    "src/core.js",
    "src/background.js",
    "src/content.js",
    "popup/popup.html",
    "popup/popup.css",
    "popup/popup.js",
    "icons/32.png",
    "icons/48.png",
    "icons/128.png",
]
FIXED_TIME = (2026, 1, 1, 0, 0, 0)


def main() -> int:
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    version = manifest["version"]
    core = (ROOT / "src/core.js").read_text(encoding="utf-8")
    if f"var VERSION = '{version}'" not in core:
        print(f"error: src/core.js VERSION does not match manifest {version}", file=sys.stderr)
        return 1
    referenced = set(manifest["background"]["scripts"]) | set(manifest["content_scripts"][0]["js"])
    referenced |= set(manifest["icons"].values()) | {manifest["browser_action"]["default_popup"]}
    missing = sorted(p for p in referenced if p not in FILES or not (ROOT / p).is_file())
    if missing:
        print("error: missing files: " + ", ".join(missing), file=sys.stderr)
        return 1
    out_dir = ROOT / "dist"
    out_dir.mkdir(exist_ok=True)
    out = out_dir / f"taobao-ko-translator-v{version}.zip"
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for rel in FILES:
            info = zipfile.ZipInfo(rel, FIXED_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            z.writestr(info, (ROOT / rel).read_bytes())
    print(out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
