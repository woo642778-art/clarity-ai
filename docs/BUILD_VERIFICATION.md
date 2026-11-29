# Verified rebuild

- Date: 2026-11-29
- Tested commit: 952a956bd98be60dab884790c120d66a998fda80
- [GitHub Actions run 46269414806](https://github.com/woo642778-art/clarity-ai/actions/runs/46269414806)
- Result: success
- 37 original source files checked against the lock.
- All 14 external model/runtime assets downloaded or extracted from pinned public dependencies and verified against the lock.
- 52 ZIP entries (51 installation contents + BUILD_INFO.json).
- Public ESR CPU inference: float32 (1,3,32,32) -> (1,3,128,128), finite output.
- Clean online build and repeat offline build produced identical archives on the same runner.
- Both ZIP SHA-256: a2017e8d24021a1b12d80daf6eebd73b242be3b21a40e7456ffddc595dcb2596
- Build report artifact ID: 15313188239.

The first CI run failed because of a typo in the source lock; it was corrected before the successful run. No original installation archive, local cache, or private model input was needed in the successful clean build.

The public ESR export is not byte-identical to the historical ESR file. This is not a validation of Orion iOS capture/rendering, visual quality parity or all neural model execution paths. The installer was not publicly uploaded; only the build report artifact was uploaded. The embedded historical WASM modules are packaged unchanged, not compiled from C by this build.
