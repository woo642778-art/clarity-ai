# Known issues

Status: experimental, v5.0.9.

1. Original image requests may fail with HTTP 403 or unreadable cross-origin pixels. Preserve the original if neither a permitted source nor capture is available.
2. Orion iOS capture requests can fail or time out. Six-point calibration can be visible; the rate-limit attempt is not verified on-device.
3. Color discontinuities may appear at boundaries between processed and unprocessed image regions. Dithering alone does not prove a seam fix.
4. Region restoration may fail, produce artifacts, or be rejected. Preserve original pixels on failure.
5. The UHD target is not proof of new spatial detail or native 4× model inference.
6. Published performance numbers from earlier versions were measured using different models and synthetic environments; they are not equivalent quality benchmarks or iOS guarantees.

Required before a stable release: actual-device testing, stage-specific logs, visible-output checks, pixel comparisons, continuous scrolling and memory tests, third-party model license clearance.
