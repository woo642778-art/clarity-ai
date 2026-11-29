# Architecture

## Runtime

Manifest V2. Content scripts run in the top frame at document_end. The popup controls extension preferences and diagnostics. Background code mediates approved image requests, capture, and ONNX inference.

| Component | Responsibility |
| --- | --- |
| engine-400.js | Image discovery, processing, rendering, queues and state |
| background-400.js | Browser APIs, capture and neural job protocol |
| api-400.js / bridge-400.js | Extension messaging |
| pixel-worker-400.js | Pixel processing and Worker-based inference |
| direct-500.js | WebGL2 direct rendering |
| neural-core-400.js / neural-worker-400.js | Neural inference |
| sr-470.js | UHD target sizing and tiled assembly |
| learned-color-450.js / color-420.js | LUT and statistical color processing |
| live-cnn-490.c / lut-500.c | Native C implementations for WASM |
| panel-400.html / .css / .js | Settings and diagnostics |
| reader-410.js and reader companions | Reading progress and continuity |

## Rendering and quality

Readable original → GPU/CNN or WASM → canvas or image replacement. If the browser authorizes capture, the visible-area path may be used after original access fails. Capture is not equivalent to original-pixel super-resolution. Long images can be divided into bounded strips. The 4K setting defines an aspect-preserving target; additional resampling can be required.

The color classifier predicts weights for a 33³ LUT basis. The identity ONNX is retained as provenance rather than used as a color transform. Statistical preview and actual LUT application are distinct.

## Limitations

Actual Orion iOS GPU performance and capture API lifecycle have not been verified. The current capture fallback may fail or flash markers. Color differences at tile boundaries and incomplete restoration remain open defects. Do not treat successful inference as proof of visible output. Browser access restrictions must be respected.
