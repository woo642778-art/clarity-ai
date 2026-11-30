# Research notes: repeated semi-transparent overlay removal

Shipped in 5.3.0 as `extension/watermark-530.js` (detection) + MI-GAN inpainting (Neural29 'lama' plans).

Detection: Harris keypoints restricted to medium local contrast (semi-transparent overlays), BRIEF
descriptors, translation voting between images of one page, rejection when the surrounding artwork also
matches (repeated art), template from three instances; mask = edges present in every instance, dilated 1 px.

Synthetic evaluation (6 pages, overlay on 4, one clean page, one page with repeated artwork):
template learned on the 3rd overlaid page, later instances found by template, 0 false detections.

Removal methods tried before MI-GAN (not shipped): matte inversion I = (1-a)B + c (unstable with 3
instances), gradient-domain subtraction with Poisson re-integration (PSNR +3.6 to +5 dB but a visible
ghost of the text fill remained). MI-GAN on the strict mask with 1.5x context: text fully removed,
PSNR in the box 17.96 -> 19.62 dB on the test page (CPU 512x512 inference about 0.5 s on the build host).

5.3.1: masks closed and grown, frame growth, chained-pair learning, MI-GAN hole pre-fill (black hole pixels caused a dark outline).

5.3.2 evaluation on two real screenshots of the site watermark (mascot + three text lines, ~3x size difference, different backgrounds): orientation-template NCC at 1/4.6 resolution scored the true second instance 0.26 while non-watermark regions in other screenshots reached 0.34; YOLO11 watermark model 0.57 on a tight crop, 0.33-0.46 on medium crops, 0.02-0.12 on whole screenshots. Varying watermark designs need a trained detector (e.g. fine-tuned on synthetic composites of extracted stamps).
