# Research: repeated semi-transparent overlay removal (not shipped)

`watermark-530.js` discovers an overlay stamped at varying positions across the images of one page
(Harris keypoints on medium-contrast corners, BRIEF descriptors, translation voting, context check that
the surrounding artwork differs) and removes it in the gradient domain (median overlay gradient over
three or more instances, Poisson re-integration, flat-area fill).

Synthetic evaluation (`node research/watermark-test.js`, Playwright Chromium; 6 pages, overlay on 4,
one page with repeated artwork):

| | result |
| --- | --- |
| Template learned | on the 3rd overlaid page |
| False removals on clean / repeated-art pages | 0 / 0 |
| PSNR inside the overlay box | 16.72 → 21.68 dB, 18.04 → 22.57 dB |
| Visual | outline removed, text fill remains as a faint ghost, small colour specks near the box |

Not shipped because it can leave artefacts on artwork. Likely next steps: inpaint the detected mask with
MI-GAN (full package) and accumulate more instances (K ≥ 6) before estimating the overlay.
