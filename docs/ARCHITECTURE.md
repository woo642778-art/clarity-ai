# Architecture

## Runtime

Manifest V2. Content scripts run in the top frame at document_end. The popup controls extension preferences and diagnostics. Background code mediates approved image requests, capture, and ONNX inference.

| Component | Responsibility |
| --- | --- |
| engine-400.js | Image discovery, processing, rendering, queues and state; also contains the WebGL2 direct renderer, UHD tiling and the ad/popup guard (the former direct-500.js, sr-470.js modules were inlined) |
| background-400.js | Browser APIs, capture and neural job protocol |
| work-511.html / work-511.js / work-panel-511.js | Work information page (search, work profile, trending new works, recent works) and its panel entry |
| tts-521.js / shadow-open-521.js | Read-aloud player for novel chapters (Web Speech API) and the document_start patch that opens shadow roots on webtoon and novel sites |
| work-store-515.js | Saved profiles and recently viewed works |
| work-free-512.js | Key-free profile (webtoons, manga, novels) from AniList, Kitsu, Wikidata and Korean Wikipedia (cleaned title variants, exact or close match, cross-source AniList retry, candidate list otherwise), answers to questions from those facts, and the 요즘 뜨는 신작 list |
| api-400.js / bridge-400.js | Extension messaging |
| pixel-worker-400.js | Pixel processing and Worker-based inference |
| neural-core-400.js / neural-worker-400.js | Neural inference |
| enhance-520.js | Image analysis, pre/post filters and the instant GPU display tier |
| frame-grab-512.js | Hidden same-origin frame that reads originals the server refuses to the extension |
| live-cnn-490.c / lut-500.c | Native C implementations for WASM |
| panel-400.html / .css / .js | Settings and diagnostics |
| reader-410.js and reader companions | Reading progress and continuity |

## Rendering and quality

Readable original → GPU/CNN or WASM → canvas or image replacement. If the browser authorizes capture, the visible-area path may be used after original access fails. Capture is not equivalent to original-pixel super-resolution. Long images can be divided into bounded strips. The 4K setting defines an aspect-preserving target; additional resampling can be required.

Colour grading was removed in 5.4.0; the colour models stay in the full package only for provenance and are not loaded. Watermark removal is manual only: the user draws a box, a smart mask picks the stamp pixels inside it, and MI-GAN fills them.

## Limitations

Actual Orion iOS GPU performance and capture API lifecycle have not been verified. The capture fallback flashes six calibration markers once per screen size. See KNOWN_ISSUES.md for open defects. Do not treat successful inference as proof of visible output. Browser access restrictions must be respected.
