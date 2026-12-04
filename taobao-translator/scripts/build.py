"""Package the extension into a reproducible ZIP (manifest.json at the root).

The on-device OCR runtime and models are not stored in Git. They are downloaded
from the pinned URLs in assets.lock.json, verified by SHA-256 and cached in
.cache/assets/. After the first run the build works offline.

Usage:
  python3 scripts/build.py            ->  dist/taobao-ko-translator-v<version>.zip
  python3 scripts/build.py --stage    also writes the unpacked extension to dist/unpacked/
"""
import hashlib
import io
import json
import shutil
import sys
import tarfile
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".cache" / "assets"
SOURCES = [
    "manifest.json",
    "src/core.js",
    "src/ocr.js",
    "src/ocr-worker.js",
    "src/background.js",
    "src/content.js",
    "popup/popup.html",
    "popup/popup.css",
    "popup/popup.js",
    "icons/32.png",
    "icons/48.png",
    "icons/128.png",
    "licenses/THIRD_PARTY_NOTICES.txt",
    "licenses/onnxruntime-web-MIT.txt",
    "licenses/PaddleOCR-Apache-2.0.txt",
]
FIXED_TIME = (2026, 1, 1, 0, 0, 0)


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def fetch(url: str, digest: str, size: int) -> bytes:
    """Return verified bytes for url, using the cache when possible."""
    CACHE.mkdir(parents=True, exist_ok=True)
    cached = CACHE / digest
    if cached.is_file():
        data = cached.read_bytes()
        if sha256(data) == digest:
            return data
    print(f"downloading {url}", file=sys.stderr)
    req = urllib.request.Request(url, headers={"User-Agent": "taobao-ko-translator-build"})
    with urllib.request.urlopen(req, timeout=300) as r:
        data = r.read()
    if len(data) != size or sha256(data) != digest:
        raise SystemExit(f"error: hash mismatch for {url} (got {len(data)} bytes, sha256 {sha256(data)})")
    cached.write_bytes(data)
    return data


def extract_dictionary(yml: bytes, expected: int) -> bytes:
    """Take PostProcess.character_dict from the official inference.yml."""
    try:
        import yaml  # PyYAML
    except ImportError:
        raise SystemExit("error: PyYAML is required (pip install pyyaml)")
    chars = yaml.safe_load(yml.decode("utf-8"))["PostProcess"]["character_dict"]
    if len(chars) != expected:
        raise SystemExit(f"error: dictionary has {len(chars)} entries, expected {expected}")
    return ("\n".join(str(c) for c in chars) + "\n").encode("utf-8")


def collect() -> dict:
    lock = json.loads((ROOT / "assets.lock.json").read_text(encoding="utf-8"))
    files = {}
    for rel in SOURCES:
        files[rel] = (ROOT / rel).read_bytes()
    for a in lock["assets"]:
        files[a["path"]] = fetch(a["url"], a["sha256"], a["bytes"])
    d = lock["dictionary"]
    files[d["path"]] = extract_dictionary(fetch(d["url"], d["sha256"], d["bytes"]), d["entries"])
    o = lock["ort"]
    tgz = fetch(o["url"], o["sha256"], o["bytes"])
    with tarfile.open(fileobj=io.BytesIO(tgz), mode="r:gz") as t:
        for m in o["members"]:
            data = t.extractfile(m["member"]).read()
            if sha256(data) != m["sha256"]:
                raise SystemExit(f"error: hash mismatch for {m['member']}")
            files[m["path"]] = data
    return files


def check(files: dict) -> None:
    manifest = json.loads(files["manifest.json"])
    version = manifest["version"]
    if f"var VERSION = '{version}'".encode() not in files["src/core.js"]:
        raise SystemExit(f"error: src/core.js VERSION does not match manifest {version}")
    refs = set(manifest["background"]["scripts"]) | set(manifest["content_scripts"][0]["js"])
    refs |= set(manifest["icons"].values()) | {manifest["browser_action"]["default_popup"]}
    missing = sorted(p for p in refs if p not in files)
    if missing:
        raise SystemExit("error: missing files: " + ", ".join(missing))


def main() -> int:
    files = collect()
    check(files)
    version = json.loads(files["manifest.json"])["version"]
    out_dir = ROOT / "dist"
    out_dir.mkdir(exist_ok=True)
    out = out_dir / f"taobao-ko-translator-v{version}.zip"
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for rel in sorted(files):
            info = zipfile.ZipInfo(rel, FIXED_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            z.writestr(info, files[rel])
    if "--stage" in sys.argv:
        stage = out_dir / "unpacked"
        shutil.rmtree(stage, ignore_errors=True)
        for rel, data in files.items():
            p = stage / rel
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(data)
        print(stage)
    print(out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
