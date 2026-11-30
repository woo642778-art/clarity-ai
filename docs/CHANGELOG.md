# Development history

These entries summarize recovered version snapshots, not original Git commits or proof of successful device tests.

| Version | Development milestone |
| --- | --- |
| 4.4.0 | Earliest available package baseline |
| 4.5.0 | Glass UI, ONNX diagnostics, adaptive 3D LUT |
| 4.5.1 | Manual region source-loading and retry changes |
| 4.6.0 | Expanded upscale budgets and glass styling |
| 4.7.0 | UHD target and tiled ONNX path, optical glass redesign |
| 4.8.0 | Anime4K viewing mode separated from precise mode |
| 4.9.0 | Lightweight 3×3 CNN and WASM SIMD |
| 5.0.0 | Direct canvas rendering, LUT processing changes |
| 5.0.1 | GPU/Worker fallback and interpolation regression changes |
| 5.0.2 | Capture tile edge and coordinate fixes |
| 5.0.3 | Direct display fallback and dimension diagnostics |
| 5.0.4 | Visible-result accounting and long-image strips |
| 5.0.5 | Capture fallback and diagnostic changes |
| 5.0.6 | Foreground capture trigger and API compatibility |
| 5.0.7 | Six-point active coordinate calibration |
| 5.0.8 | Dithering and restoration blending adjustments |
| 5.0.9 | Marker rate-limit attempt, dithering and restoration threshold adjustments |
| 5.1.0 | 403 originals retried with browser cookies and page referrer (winning strategy remembered per host); measured capture map persisted per viewport so markers show at most once per viewport size, 30 s recalibration floor, 3 px markers; cross-origin images graded as one element with a CSS chain fitted to the learned LUT on the image's own pixels, so tiles no longer carry a separate LUT; Liquid Glass panel; Orion iOS lite package (`--lite`); missing-model jobs refused before upload |
| 5.1.1 | Captures containing calibration-marker residue are rejected before they become tiles (fixes markers baked into upscaled images); capture refused while another Clarity engine runs in the page (two installed versions); 350 ms + frame settle after marker removal; no capture while markers are on screen |
| 5.1.2 | Device report (Orion iOS, 5.1.1): capture 20/21 received, 1 calibration then calibrated-reuse, 3 upscaled tiles shown, originals still HTTP 403 (20). Content-script original fetch retried with page cookies and full referrer; per-strategy original errors shown in the panel |
| 5.1.3 | Device report (5.1.2): page fetch "Load failed" (CORS), background 403. Hotlink-protected originals are now read through a hidden frame on the image URL (page referrer) with frame-grab-512.js reading the image same-origin and posting the bytes back; verified in a Chromium simulation against a referrer-checking server, not yet on Orion iOS |
| 5.1.4 | Device report (5.1.3): frame timeout. Frame path now reports its stage (frame load, script alive, injection, CSP, relay progress), falls back to tabs.executeScript(allFrames) when the frame script did not run, and to a chunked background relay when window messages are not delivered; all three paths verified in a Chromium simulation. Device report (Orion iOS, 5.1.4, blacktoon511.com): frame original success 43 ms via window message (4 images), HTTP 403 count 0, screen captures 0, originals 760×1100 rendered directly as 2160×3126 with WebGL2 Live CNN |
| 5.1.5 | Panel no longer shows the losing route's failure (page fetch "Load failed") once an original was obtained; shows the winning source route instead. GPU direct display is limited to two on-screen images by design; further images use the CPU Live CNN image replacement with the same weights |
| 5.1.6 | 4K 감상 (Anime4K) is the default and existing installs are switched once; opaque outputs encoded as JPEG q.95 instead of WebP, which WebKit silently turns into PNG (measured at 2160x3126: PNG 10.3 MB / 467 ms, JPEG 2.0 MB / 84 ms, WebP 1.6 MB / 842 ms, Chromium); LUT-graded outputs no longer re-encoded as PNG; images processed up to 2.5 screens ahead; learned LUT weights smoothed across the last 12 images (25 % own, 75 % mean) to remove colour steps between consecutive images |
| 5.2.0 | Automatic enhancement pipeline (enhance-520.js, WebGL2, classical image analysis, no generative model): per-image analysis of JPEG grid blockiness, noise, banding, line art vs photo, speech bubbles, tone and colour drives deblocking, edge-side deringing, edge-preserving denoise and two-radius debanding before upscaling; Anime4K with Restore for line art, Live CNN for photo-like images; line recovery (edge-tangent anti-aliasing, clamped sharpening, thin-stroke density), bubble text contour recovery, colour-region adjustment (skin protection, sky and foliage), local tone mapping with black-point-preserving shadow recovery after upscaling. Synthetic test (half resolution, JPEG q35, banded sky): ringing RMS 6.93 to 3.75, block ratio 1.421 to 1.296 (reference 0.982), sky steps 32 to 24 (reference 11). Custom LUT Studio (.cube 2-65, exposure, contrast, saturation, temperature, shadows/mids/highlights, 6-band HSL) replaces the automatic LUT when enabled |
| 5.2.1 | Frequent missing upscales: (1) every original paid three failing background requests before the hidden frame, exceeding the 0.65 s on-screen deadline, so images were sent to screen capture; image hosts that need the frame are now remembered (extension storage) and go frame-first, and the deadline is 1.6/2.6 s (2.5/4 s for known frame hosts); (2) a failed image was never retried until reload; transient failures now retry three times with back-off, a frame timeout no longer blocks the URL for 2 minutes, and the panel shows the failure count and last reason |
| 5.2.2 | Late upscales: all processing paused while touching and for 320 ms after every scroll event, and the Pixel worker was suspended, so images ahead were only processed in reading pauses. Images at least a third of a screen ahead now keep processing during scrolling with a frame probe (two frames over 40 ms back off for 400 ms); the worker stays active for that work; below-viewport images are prioritised; lookahead 4 screens. Watermark removal research moved to research/ (detection works on synthetic tests, removal leaves a ghost, not shipped) |
| 5.3.0 | Automatic site-watermark removal: watermark-530.js learns a repeated semi-transparent overlay from three images of a page (keypoint voting, context check against repeated art) and returns a strict stroke mask; MI-GAN fills it with 1.5x context (Neural29). Templates persist per site; images shown before learning are reprocessed. MI-GAN is now in the lite package. Synthetic test: 0 false detections on clean/repeated-art pages; text fully removed, PSNR in the box 17.96 to 19.62 dB |

v5.0.8 and v5.0.9 inherited earlier validation records; those are not independent end-to-end regression tests.
