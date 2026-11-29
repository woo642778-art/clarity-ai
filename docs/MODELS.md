# Model inventory and redistribution

The latest local package contains the following model assets (bytes):

| File | Size |
| --- | ---: |
| models/esr.onnx | 17939965 |
| models/lama.onnx | 62074990 |
| models/migan.onnx | 28079181 |
| models/anime.onnx | 2492908 |
| models/detector.onnx | 11068970 |
| models/color-classifier.onnx | 1084765 |
| models/color-identity.onnx | 3153 |
| models/color-luts.bin | 1293756 |

It also contains ONNX Runtime Web JavaScript, WASM assets and license notices. The supplied provenance identifies upstream projects including Anime4K, Real-ESRGAN, LaMa, MI-GAN and YOLO11. Exact exports and redistribution rights must be audited; the detector is reported as AGPL-3.0, and rights for the supplied color model are unknown. Do not publish the installation archive or model binaries before clearance. Do not assume that upstream code licensing automatically licenses a third-party model export.

The install ZIP exceeds GitHub's regular 100 MiB file limit. A permitted release asset or approved LFS workflow is required for the original archive; splitting files is not a substitute for licensing.
