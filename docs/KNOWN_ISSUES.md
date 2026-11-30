# Known issues

Status: experimental, v5.1.4.

1. Original image requests may fail with HTTP 403 or unreadable cross-origin pixels. Since 5.1.3/5.1.4 a same-origin hidden frame reads referrer-protected originals; confirmed on Orion iOS for one site (2026-11-30). Sites whose policies block framing still fall back to screen capture.
2. Orion iOS capture requests can fail or time out. Six-point calibration (3 px) can still be visible once per viewport size; the stored map is reused afterwards and rejected if page probes disagree. Not verified on-device.
3. Color discontinuities may appear at boundaries between processed and unprocessed image regions. For cross-origin images 5.1.0 applies one CSS transform fitted to the learned LUT to the whole element instead of grading tiles separately; this approximates the LUT (brightness, contrast, saturation only) and is not verified on-device.
4. Site-watermark removal (5.3.0) needs three images of a page carrying the overlay before the first template exists; MI-GAN fills of large text blocks over detailed artwork can look painted. Verified only on synthetic pages. Region restoration may fail, produce artifacts, or be rejected. Preserve original pixels on failure.
5. Measured on 2026-11-29 with the bundled YOLO11 watermark model (CPU ONNX Runtime, synthetic pages): a single "site URL" text overlay never exceeded score 0.20 at native 640 px, against the 0.72 acceptance threshold; only large tiled stock-style watermarks approached it (0.75). Automatic neural detection therefore does not find typical webtoon site-URL watermarks; restoration of those relies on the repeat-consensus and template detectors (which need readable pixels) or on manual region restoration.
6. The UHD target is not proof of new spatial detail or native 4× model inference.
8. The 5.2 enhancement features are classical adaptive filters driven by measured image statistics (WebGL2), not neural networks, except the existing Anime4K/Live CNN upscalers. Text recovery sharpens existing glyph contours only; colour regions are hue/saturation heuristics, not semantic segmentation. Measured only on synthetic test images and Chromium SwiftShader, not on Orion iOS.
7. Published performance numbers from earlier versions were measured using different models and synthetic environments; they are not equivalent quality benchmarks or iOS guarantees.

Required before a stable release: actual-device testing, stage-specific logs, visible-output checks, pixel comparisons, continuous scrolling and memory tests, third-party model license clearance.
