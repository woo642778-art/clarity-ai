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

v5.0.8 and v5.0.9 inherited earlier validation records; those are not independent end-to-end regression tests.
