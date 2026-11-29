# Source archive recovery

A local handoff was generated from all 17 available installation ZIPs (v4.4.0 through v5.0.9). The recovered history is not original Git history: each snapshot is a new archival commit with a version tag.

Verification performed on the local archive:
- 37 tracked source/documentation/icon files in the latest snapshot match their original ZIP hashes.
- Node syntax checks passed for top-level JavaScript files.
- A rebuilt v5.0.9 install archive matches all 51 original file contents, including separately provided model and runtime assets.
- Git bundle fetch and merge were tested against a local mock repository; 17 version tags were recovered.
- No new Orion iOS runtime verification was performed.

Latest installation ZIP SHA-256:
`56765514c6a69cb4f09a6efc4b1e5e4c6e525729a802b5283e5c974408f0fed2`

Recovered source bundle SHA-256:
`92b5e6ecb9e4970eab1b5e9b37be8935c5b15983695a67105a96b3cd1901d7f9`

The source bundle and full installation ZIP are currently in the local handoff, not on GitHub. The model files, runtime assets and original installer are excluded from the proposed public source import pending license review. The source bundle also requires review of embedded third-party coefficients/templates before public distribution. See the local IMPORT_TO_GITHUB.md for import commands.
