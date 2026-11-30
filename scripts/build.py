#!/usr/bin/env python3
"""Rebuild Clarity from a checkout. Python 3.10+ and Node 22 recommended."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parents[1]
LOCK = json.loads((ROOT / "build-lock.json").read_text(encoding="utf-8"))
LIMIT = 100 * 1024 * 1024
# Lite build for Orion iOS: omits LaMa, Real-ESRGAN and the YOLO detector. MI-GAN (watermark inpainting),
# GPU CNN, Anime4K, AnimeVideo v3, adaptive LUT colour and exemplar restoration remain.
LITE_EXCLUDE = {"models/lama.onnx", "models/esr.onnx", "models/detector.onnx", "models/color-classifier.onnx", "models/color-identity.onnx", "models/color-luts.bin"}

def sha(b):
    return hashlib.sha256(b).hexdigest()

def git_blob(b):
    return hashlib.sha1(b"blob " + str(len(b)).encode() + b"\0" + b).hexdigest()

def verify(b, spec):
    if len(b) > LIMIT or sha(b) != spec["sha256"] or (
        spec.get("bytes") is not None and len(b) != spec["bytes"]
    ):
        raise ValueError("hash/size mismatch: " + spec.get("path", spec.get("url", "?")))
    return b

def atomic_write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        temp = Path(f.name)
        f.write(data)
    try:
        temp.replace(path)
    finally:
        temp.unlink(missing_ok=True)

def cached(spec, cache):
    p = cache / spec["sha256"]
    if p.is_file():
        try:
            return verify(p.read_bytes(), spec)
        except ValueError:
            p.unlink()
    return None

def remember(b, spec, cache):
    b = verify(b, spec)
    atomic_write(cache / spec["sha256"], b)
    return b

def download(spec, cache, offline):
    b = cached(spec, cache)
    if b is not None:
        return b
    if offline:
        raise ValueError("offline cache miss: " + spec["url"])
    url = spec["url"]
    if not url.startswith("https://"):
        raise ValueError("only HTTPS downloads allowed")
    for attempt in range(3):
        try:
            print("Fetching " + url, flush=True)
            req = urllib.request.Request(url, headers={"User-Agent": "Clarity-AI-Build/" + LOCK["version"]})
            with urllib.request.urlopen(req, timeout=120) as response:
                if not response.geturl().startswith("https://"):
                    raise ValueError("insecure redirect")
                b = response.read(LIMIT + 1)
            return remember(b, spec, cache)
        except OSError:
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)
    raise RuntimeError("download failed")

def sources(dev):
    data = {}
    for name, expected in LOCK["sources"].items():
        f = ROOT / "extension" / name
        b = f.read_bytes()
        if not dev and git_blob(b) != expected:
            raise ValueError("source differs from v" + LOCK["version"] + ": " + name + " (use --dev for intentional edits)")
        data[name] = b
    if dev:
        # Include new source files, but never local secrets or generated models.
        allowed = {".js", ".mjs", ".css", ".html", ".json", ".svg", ".png", ".c", ".h", ".txt", ".md"}
        for f in sorted((ROOT / "extension").rglob("*")):
            if not f.is_file():
                continue
            name = f.relative_to(ROOT / "extension").as_posix()
            if any(p.startswith(".") for p in Path(name).parts) or name.startswith("models/"):
                continue
            if f.suffix.lower() in allowed and name not in data:
                data[name] = f.read_bytes()
    m = json.loads(data["manifest.json"])
    if m["manifest_version"] != 2:
        raise ValueError("expected manifest v2")
    if not dev and m["version"] != LOCK["version"]:
        raise ValueError("manifest version mismatch")
    required = set(m.get("icons", {}).values())
    required.update(m.get("background", {}).get("scripts", []))
    required.update(m.get("web_accessible_resources", []))
    action = m.get("browser_action", {})
    if action.get("default_popup"):
        required.add(action["default_popup"])
    icon = action.get("default_icon", {})
    required.update(icon.values() if isinstance(icon, dict) else [icon])
    for cs in m.get("content_scripts", []):
        required.update(cs.get("js", []) + cs.get("css", []))
    known = set(data) | {x["path"] for x in LOCK["assets"] + LOCK["ort"]["members"]}
    if not required <= known:
        raise ValueError("missing manifest resources: " + ", ".join(sorted(required - known)))
    if not shutil.which("node"):
        raise ValueError("Node.js is required for JavaScript syntax validation")
    for name in sorted(data):
        if name.endswith((".js", ".mjs")):
            subprocess.run(["node", "--check", str(ROOT / "extension" / name)], check=True)
    print("Verified source files:", len(data), flush=True)
    return data, m["version"]

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--dev", action="store_true", help="build intentionally edited source")
    p.add_argument("--check-source", action="store_true", help="validate source only, no downloads")
    p.add_argument("--offline", action="store_true", help="use verified local asset cache only")
    p.add_argument("--cache-dir", type=Path, default=ROOT / ".cache" / "assets")
    p.add_argument("--original-zip", type=Path, help="optional original v5.0.9 archive; produces original ESR build and seeds cache (not with --lite)")
    p.add_argument("--lite", action="store_true", help="Orion iOS lite package without the large optional ONNX models")
    p.add_argument("--output", type=Path)
    args = p.parse_args()
    data, version = sources(args.dev)
    if args.check_source:
        return
    cache = args.cache_dir
    assets = [dict(x) for x in LOCK["assets"]]
    original = args.original_zip is not None
    if original and args.lite:
        raise ValueError("--lite cannot be combined with --original-zip")
    if args.lite:
        assets = [x for x in assets if x["path"] not in LITE_EXCLUDE]
    if original:
        # Archive input is optional, never required for the normal public rebuild.
        assets = [dict(LOCK["original_esr"]) if x["path"] == "models/esr.onnx" else x for x in assets]
        with zipfile.ZipFile(args.original_zip) as z:
            for item in assets + LOCK["ort"]["members"]:
                remember(z.read(item["path"]), item, cache)
    for item in assets:
        b = cached(item, cache)
        if b is None:
            b = download(item, cache, args.offline)
        data[item["path"]] = b
    missing = [x for x in LOCK["ort"]["members"] if cached(x, cache) is None]
    if missing:
        archive = download(LOCK["ort"], cache, args.offline)
        with tarfile.open(fileobj=io.BytesIO(archive), mode="r:gz") as tar:
            for item in missing:
                member = tar.getmember(item["member"])
                if not member.isfile() or member.size != item["bytes"]:
                    raise ValueError("invalid runtime archive member: " + item["member"])
                remember(tar.extractfile(member).read(), item, cache)
    for item in LOCK["ort"]["members"]:
        data[item["path"]] = verify((cache / item["sha256"]).read_bytes(), item)
    variant = "original-assets" if original else ("lite" if args.lite else "public-esr")
    # Report actual asset hashes; historical provenance remains preserved in the source.
    report = {
        "version": version, "variant": variant, "modified_source_allowed": args.dev,
        "note": "Public ESR export differs from original model bytes; runtime parity not established." if not original else "Original model bytes recovered from local archive.",
        "assets": [{"path": x["path"], "sha256": sha(data[x["path"]]), "bytes": len(data[x["path"]]), "url": x.get("url")} for x in assets + LOCK["ort"]["members"]],
        "source_count": len(data) - len(assets) - len(LOCK["ort"]["members"]),
        "runtime": {"url": LOCK["ort"]["url"], "sha256": LOCK["ort"]["sha256"]},
        "device_test": "not performed",
        "omitted_models": sorted(LITE_EXCLUDE) if args.lite else []
    }
    if not original or args.dev:
        data["BUILD_INFO.json"] = (json.dumps(report, indent=2, sort_keys=True) + "\n").encode()
    suffix = "-" + variant + ("-dev" if args.dev else "")
    out = args.output or ROOT / "dist" / ("Clarity_AI_Orion_iOS_v" + version + suffix + ".zip")
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=out.parent, delete=False) as f:
        tmp = Path(f.name)
    try:
        with zipfile.ZipFile(tmp, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
            for name, b in sorted(data.items()):
                info = zipfile.ZipInfo(name, (1980, 1, 1, 0, 0, 0))
                info.compress_type = zipfile.ZIP_DEFLATED
                info.external_attr = 0o100644 << 16
                z.writestr(info, b, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
        with zipfile.ZipFile(tmp) as z:
            if z.testzip() or set(z.namelist()) != set(data):
                raise ValueError("invalid archive")
            for name, b in data.items():
                if sha(z.read(name)) != sha(b):
                    raise ValueError("ZIP content mismatch: " + name)
        tmp.replace(out)
    finally:
        tmp.unlink(missing_ok=True)
    atomic_write(out.with_suffix(".build.json"), (json.dumps(report, indent=2, sort_keys=True) + "\n").encode())
    print("Built:", out, "files:", len(data), "SHA256:", sha(out.read_bytes()), flush=True)

if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError, zipfile.BadZipFile, subprocess.CalledProcessError, tarfile.TarError) as exc:
        print("Build failed:", exc, file=sys.stderr)
        sys.exit(1)
