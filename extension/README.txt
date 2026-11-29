5.0.9: marker calibration fallback is now rate-limited to stop repeated 6-dot flashing; stronger LUT dithering for reduced banding/lines; more aggressive watermark detection and larger restore coverage.
5.0.8: reduced color banding and horizontal seam artifacts with stable LUT dithering; softer edge blending for watermark restoration; more tolerant watermark detection and larger LaMa context.
5.0.7: verified two-capture coordinate calibration fallback; temporary 6-color reference dots are removed before clean capture; rejects changed geometry/pixels. No changes to server fetch permissions.

5.0.7: Browser-authorized screen capture fallback; viewport dimension mapping; independent capture diagnostics; explicit per-origin capture retry. No modification of server access restrictions.
Clarity AI Orion 5.0.4 | Verified display correction
- Preserve image record when direct canvas fails its paint-order check, then use decoded image replacement.
- Count visible enlarged images/tiles using current DOM dimensions and hit testing; distinguish screen capture from source-based output.
- Long readable source images are enlarged in strips rather than reporting a 1x UHD fit.
- Validation: validation-5.0.4.json (synthetic Chromium fixtures with mock extension APIs, GPU/Worker disabled). Orion iOS, real website and original-access restricted cases are not verified. CNN 2x with extra interpolation for UHD targets; not equivalent to native 4K.

Historical notes follow.

Clarity 5.0.3 | Tile seam fix
- No opacity feather on screen capture strips.
- Adjacent edges share device-pixel coordinates.
- Larger capture spans reduce strip boundaries.
- Native recovery replaces captured strips without overlap.

Clarity AI Orion 5.0.1 | Upscaling regression hotfix

Replace the previous extension, then reload the website. Select 보간 (interpolation) or 4K 실시간. The quality section has a dedicated visible-image reprocess button. Fast interpolation and live CNN can render directly to canvas for eligible layouts. If Worker startup fails, live mode tries the same local WASM SIMD CNN before falling back to interpolation. A delayed screen-capture consent lookup no longer deletes original-image direct canvases. Diagnostics report output dimensions and visible direct canvas count. Existing capture consent and original-image access restrictions remain in place. Image interpolation here is spatial, not video frame interpolation. See validation.json for this build's Chromium tests with simulated extension APIs; Orion iOS/WebKit, actual device GPU performance, and site-specific restrictions remain unverified. Previous README entries are historical, not fresh validation.

Historical 5.0.0 — Direct Rendering Edition

Install by replacing 4.9.0 with this ZIP, refreshing the page, and selecting 4K 실시간. Existing settings and manifest ID are preserved.

New: WebGL2 direct two-pass 3x3 CNN residual renderer and 3D LUT color shader, with no output-image encoding or re-decoding for supported layouts. Source stays available for rollback. WASM + Canvas 2D direct fallback. Non-compatible layouts use the previous image replacement/tile paths. Automatic restoration in direct mode is scheduled after the first render and may take longer. Direct mode is limited to eligible image layouts and bounded by canvas/texture/memory limits; GPU context loss restores source. 4K means aspect-preserving fit in 3840x2160 or 2160x3840; the CNN is a lightweight residual model, not a full x4 ONNX model.

Color: supplied classifier and 33^3 LUT basis, validated asset header, fixed local asset transfer fallback, retry on classifier errors, actual pixel grading in direct and tile paths, intensity presets and 0% / original comparison. The supplied identity ONNX is not used as a grading network. Source is not uploaded to remote servers. Existing CSS statistical preview is distinct from true LUT grading. The CPU path uses a local compiled WASM trilinear LUT; JS fallback available.

Validation: see validation.json for actual local ONNX classifier inference, CPU/WASM LUT parity, Chromium simulated extension messaging and direct canvas integration, and native Mesa software GLSL compile/link. WebGL2 could not be created in Chromium test environment; real GPU timing, real Orion iOS execution, and full automatic restoration regression remain unverified. Timings are not guaranteed on iOS.

Clarity AI Orion 4.9.0 | Live CNN

New 4K 실시간 mode: existing 3x3 8-channel luminance residual network compiled to WASM SIMD, with flat-area bypass, bounded residual, native interpolation and no ONNX scheduling for SR. 4K 감상 and 4K 정밀 are retained. Select 4K 실시간 in the quality panel. Output fits UHD bounds, preserves aspect ratio; greater than 2x enlargement uses additional interpolation. Long-image strips retain their separate bounds. If the worker/SIMD is unavailable, interpolation fallback is labelled AI 미사용. Live CNN uses WebP quality 0.90 when no repair is baked in. Existing color grading and repair are independent and may increase processing time. Synthetic browser benchmarks with GPU, auto repair and color disabled: 1080p to UHD 788ms, 540p to UHD 835ms, textured 1080p to UHD 1412ms. Not device-level benchmarks or quality equivalence claims. C source included for reproducibility.

4.9.0: 4K 감상 (경량 CNN 2x + 목표 크기 보간) / 4K 정밀 (기존 ONNX 타일). GPU/worker가 없으면 감상 모드는 일반 보간으로 표시. 실제 성능은 기기별 상이.

Clarity AI Orion 4.7.0 | Optical Glass / UHD

Install: replace the previous extension package; reload the page. The existing extension ID and permissions are retained. In Image Quality select 4K UHD to request an aspect-preserving UHD target (3840x2160 landscape, 2160x3840 portrait). Standard modes remain available. The native model output is 4x when the target ratio exceeds 2x; otherwise 2x is used. Noninteger ratios and enlargement beyond 4x include a final resampling step, not additional inferred detail. Images already at or beyond the UHD envelope are not downsampled. Long reader images, unavailable original sources, and constrained capture paths can use the original bounded tile/preview path instead of full-image UHD. Original access rules and consent requirements remain unchanged.

The UHD preview is interpolation, explicitly separate from the ONNX result. The neural queue processes overlapping 192-pixel input tiles with a 24-pixel context halo, transfers each bounded tile separately, and stitches the results on the output canvas before committing the image. The model internally uses bounded inference subtiles. The panel reports ONNX tile progress and increments the committed ONNX count only after application. Scrolling/visibility can defer inference. A full UHD image can require significant memory and processing time on iOS. The model self-test checks actual 2x and 4x outputs from a 64x64 fixture and the LUT classifier.

UI: new optical ribbon artwork, crystal hero, translucent panels, layered edge reflections, glass controls, dark mode, accessibility preferences, and updated region selection material. Implemented with web SVG and CSS, not Apple's native Liquid Glass API.

Validation: Node ONNX Runtime WASM processed a 960x540 synthetic fixture into a complete 3840x2160 image using native 4x model tiles (15/15; 62.999 seconds; no missing transparent pixels). Chromium offline test with a mock inference message bridge verified full image replacement and final counter, and light/dark popup settings persistence. These are separate tests; the real Orion iOS extension lifecycle, WebGPU and large-source performance remain unverified. Browser navigation and extension installation are restricted in this test environment. See validation.json for precise results.

Prior 4.5.1 repair hotfix retained. User-supplied color model retained unmodified.

Historical 4.5.0 notes (not current-build validation):
Clarity AI Orion 4.5.0
Upgrade of 4.4.0; existing MV2 extension ID and permissions preserved.

UI: redesigned blue optical glass material, ribbon backdrop, translucent grouped controls and precision selection. Web CSS approximation, not native Apple Liquid Glass. Reduced transparency and dark mode retained.

SR: removed inconsistent CPU size gates; models run in padded tiles within 600,000 source pixels and 65-second tiling budget. AnimeVideo v3 is used on CPU; strong mode attempts Real-ESRGAN with GPU and falls back. Larger images may retain the existing Anime4K/preview path. Popup separates processed image count and committed ONNX results, shows errors/output dimensions, and provides a 64x64 real model self-test. Scroll cancellation and bounded queues remain.

Color: user-supplied classifier accepts RGB [1,3,256,256] and emits three signed weights. IAD3DLUT v1 basis header decoded as 3 x 3 x 33^3 float32, B-G-R lattice with R fastest. The supplied transform ONNX is Identity only; it is preserved for provenance, NOT used as a color transform. Actual color grading uses classifier weights + trilinear RGB LUT with conservative highlight/shadow/neutral guard. User-supplied export code is absent; preprocessing and basis layout inferred from tensor shape and lattice corner values. Raw blobs are retained for adjustments and comparison, native tiles retain raw canvas. Screenshot-only or inaccessible sources retain statistical fallback. No uploaded pixels or external inference.

Validation: syntax and actual ONNX Runtime Web WASM in Node (64x64 -> 128x128, 3 classifier samples, nonidentity LUT, alpha and zero-strength preservation). Larger 320/640 test did not complete within the test run; real Orion iOS, GPU, extension message lifecycle and performance unverified. Browser navigation restricted in test environment; static panel preview only if supplied separately. User-supplied color model redistribution rights not established; do not redistribute without permission.


5.0.7: foreground capture trigger, safe exposed-row selection, stale-touch recovery, capture-stage diagnostics, callback API compatibility. Native Orion capture remains device-dependent; a 403 or denied capture is not bypassed.
