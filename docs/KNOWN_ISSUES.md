# Known issues

Status: experimental, v5.8.1.

1. Original image requests may fail with HTTP 403 or unreadable cross-origin pixels. Since 5.1.3/5.1.4 a same-origin hidden frame reads referrer-protected originals; confirmed on Orion iOS for one site (2026-11-30). Sites whose policies block framing still fall back to screen capture.
2. Orion iOS capture requests can fail or time out. Six-point calibration (3 px) can still be visible once per viewport size; the stored map is reused afterwards and rejected if page probes disagree. Not verified on-device.
3. Colour grading was removed in 5.4.0, so the grading seams described for earlier versions no longer apply.
4. Automatic watermark removal was removed in 5.4.0; only manual box removal remains. MI-GAN fills of large, faint watermarks over detailed artwork can look painted. Region restoration may fail, produce artifacts, or be rejected. Preserve original pixels on failure.
5. Measured on 2026-11-29 with the bundled YOLO11 watermark model (CPU ONNX Runtime, synthetic pages): a single "site URL" text overlay never exceeded score 0.20 at native 640 px, against the 0.72 acceptance threshold; only large tiled stock-style watermarks approached it (0.75). Automatic neural detection therefore does not find typical webtoon site-URL watermarks; since 5.4.0 removal is manual only.
6. The UHD target is not proof of new spatial detail or native 4× model inference.
8. The 5.2 enhancement features are classical adaptive filters driven by measured image statistics (WebGL2), not neural networks, except the existing Anime4K/Live CNN upscalers. Text recovery sharpens existing glyph contours only. Measured only on synthetic test images and Chromium SwiftShader, not on Orion iOS.
9. Manual watermark removal blocks touch and mouse events from reaching the page while its overlay is open, but pointer events still reach page listeners; a site that redirects on pointerdown/pointerup could still react. Not observed so far.
10. Harmful-ad detection outside the webtoon name list relies on behaviour (popunder ad-network scripts, a popup opened without a tap, two or more gambling ads); a harmful site that shows none of these on a page gets only the ordinary-site rules there. A detected site is remembered on this device and gets the strict guard, which blocks off-site links, until the list is cleared by removing the extension's data. Ordinary sites never get the strict guard.
11. The no-flash reading restore stores the list of saved chapter addresses (not positions) in the site's own localStorage, which that site can read. If the site clears its storage the page is shown first and then moved, as before.
7. Published performance numbers from earlier versions were measured using different models and synthetic environments; they are not equivalent quality benchmarks or iOS guarantees.

Required before a stable release: actual-device testing, stage-specific logs, visible-output checks, pixel comparisons, continuous scrolling and memory tests, third-party model license clearance.
