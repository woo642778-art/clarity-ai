# Build and development guide

## 1. Prerequisites

Install Git, Python 3.10 or newer and Node.js 22. The default build requires no Python packages other than the standard library, and no npm install or private credentials. The network download size is roughly 120 MB; allow at least 1 GB of free disk space.

## 2. Clean checkout

```sh
git clone https://github.com/woo642778-art/clarity-ai.git
cd clarity-ai
python scripts/build.py --check-source
python scripts/build.py
```

Use python3 on systems that do not have a python alias or py -3 on Windows. The ZIP is written to dist/Clarity_AI_Orion_iOS_v5.30.1-public-esr.zip. Its corresponding .build.json report identifies each actual model and SHA-256. All source paths are rooted at extension/ and the installer has manifest.json at its root. The public ESR model has a different hash from the original supplied file, and is not represented as byte-identical.

## 3. Testing and offline builds

```sh
python -m pip install onnxruntime==1.22.0 numpy==2.2.6
python scripts/smoke.py dist/Clarity_AI_Orion_iOS_v5.30.1-public-esr.zip
python scripts/build.py --offline
```

The smoke test validates the ESR model's real 4x inference with a seeded synthetic tensor; it is not an iOS runtime test. The build script validates JS syntax, original source identities, manifest-referenced resources, downloaded model/ORT hashes and ZIP CRC/content. It stops on mismatch instead of silently accepting replacement files. A failed network download can be retried; use a valid connection and rerun the command. Do not turn off hash validation.

## 4. Development workflow

Edit extension/ files, run python scripts/build.py --dev, and test the produced ZIP in a browser. The original sources are preserved; --dev relaxes original source identity checks only, not model integrity. JS is shipped directly; the C sources document the existing embedded WASM implementation and the normal packaging step does not recompile those modules. Modifications to C require a separate WASM compilation and embedding workflow, which is not yet reconstructed.

The strict snapshot lock is useful for reproducing a locked release (currently v5.30.1; the v5.0.9 snapshot is in Git history). New releases should update manifest/version labels, source lock, dependencies, CI expected paths and validation documentation in the same change. Use the Git blob SHA calculated by git hash-object extension/<path> for the sources entries. Review dependency changes and preserve upstream attribution.

## 5. Optional historical reproduction

If the original local installer is available, python scripts/build.py --original-zip Clarity_AI_Orion_iOS_v5.0.9.zip --offline reconstructs the original 51 files with exact original asset hashes. This input is not required for the normal public build. Neither the original archive nor the historical Git bundle is hosted in this repository.

## 6. CI and output

The workflow is .github/workflows/build.yml. Pushes that affect the extension/build run a clean network build and verify that a repeated offline build gives the same ZIP on that runner. The workflow also invokes real ESR CPU inference. The default artifact contains only the report. If redistribution terms for all dependencies are cleared, manually dispatch the workflow and select publish_artifact to upload the installation ZIP. The workflow must complete successfully before describing the network build as verified.

## 7. Known boundaries

The public FP32 ESR variant comes from a pinned SkillSafe export of Real-ESRGAN x4plus anime 6B and has a published dynamic NCHW float32 interface. Model runtime compatibility on Orion iOS, quality parity with the original export and device-specific capture failures have not been verified. See KNOWN_ISSUES.md. Build verification is not functional validation.

## 8. Orion iOS lite package

python scripts/build.py --lite builds dist/Clarity_AI_Orion_iOS_v5.30.1-lite.zip (about 13 MB) without models/lama.onnx, models/migan.onnx, models/esr.onnx and models/detector.onnx. Its build report lists the omitted models. See ORION_INSTALL.md for installation.
