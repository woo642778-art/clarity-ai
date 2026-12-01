# Clarity AI Orion

Orion iOS용 온디바이스 이미지 품질 개선 확장 프로그램. 개발 기준 버전: v5.14.0 (experimental). Orion iOS 설치는 [Orion 설치 가이드](docs/ORION_INSTALL.md)를 참고하세요.

## Quick start / 리빌드

이 저장소만 복제하면 빌드 스크립트가 필요한 모델 및 ONNX Runtime Web 1.22.0을 공개 원본에서 다운로드하고 SHA-256을 검증합니다. 이전 설치 ZIP이나 ChatGPT 대화, 개인 API 키는 일반 빌드에 필요하지 않습니다. 인터넷 연결이 필요합니다.

Requirements: Git, Python 3.10+ (CI: 3.12), Node.js (CI: 22).

```bash
git clone https://github.com/woo642778-art/clarity-ai.git
cd clarity-ai
python scripts/build.py
```

macOS/Linux에서 Python 명령이 python3인 경우 python 대신 python3를 사용하세요. Windows에서는 py -3 scripts/build.py도 가능합니다.

Output: dist/Clarity_AI_Orion_iOS_v5.14.0-public-esr.zip (Orion iOS 권장: `python scripts/build.py --lite` → dist/Clarity_AI_Orion_iOS_v5.14.0-lite.zip, 약 13 MB)

**Important:** 공개 재현 빌드는 원본 ESR 모델과 동일한 계열의 고정된 공개 FP32 Real-ESRGAN x4plus anime 6B ONNX 내보내기를 사용합니다. 이 모델의 SHA-256은 기존 배포본과 다릅니다. 나머지 13개 외부 자산의 원본 해시와 37개 소스 파일의 Git blob 해시를 검증합니다. [2026-11-29 GitHub Actions 검증](https://github.com/woo642778-art/clarity-ai/actions/runs/46269414806): 신규 체크아웃, 37개 소스 검증, 의존성 다운로드, 설치 ZIP 생성, 실제 ESR 4배 CPU 추론, 동일 러너에서 반복 빌드 ZIP SHA-256 일치까지 모두 통과했습니다. 이후 실행 상태는 [Actions](https://github.com/woo642778-art/clarity-ai/actions/workflows/build.yml)에서 확인하세요. 이전 원본 ZIP과 완전히 동일한 파일 구성 및 모델이 필요하면 아래의 선택적 원본 복원 모드를 사용합니다. 실제 Orion iOS 품질/동작은 별도 검증 대상입니다.

## Development

```bash
# Validate unchanged source (no network)
python scripts/build.py --check-source
# Build modified extension source
python scripts/build.py --dev
# Rebuild from the verified cache without network
python scripts/build.py --offline
# Optional archival reproduction using the original installation ZIP
python scripts/build.py --original-zip Clarity_AI_Orion_iOS_v5.0.9.zip --offline
```

The build report in dist/*.build.json records the exact dependency hashes and variant. ZIP timestamps and entry order are fixed; CI compares two archives built on the same runner. For a deliberately edited checkout use --dev. To cut a new release, update versioning, source lock and workflow/tests together.

## GitHub Actions

Open [Build Clarity extension](https://github.com/woo642778-art/clarity-ai/actions/workflows/build.yml). A change to the build or extension files triggers CI. The workflow checks the source, downloads pinned dependencies, builds the ZIP, runs actual ESR CPU inference and compares a second offline build. It uploads a build report. A manual run can optionally upload the installer after third-party redistribution rights have been verified (publish_artifact). No secrets are required to run the default build.

## Installation

Extract the generated ZIP; manifest.json must be at the root. On a desktop Chromium test browser, use developer mode and Load unpacked (Manifest V2 support depends on the browser version). For Orion iOS use the extension import/install mechanism supported by the installed Orion build. This repository does not include a signed iOS application or guarantee every Orion API is supported.

## Project layout

| Path | Purpose |
| --- | --- |
| extension/ | v5.14.0 source, manifest, UI, engine, embedded WASM and notices |
| build-lock.json | Original source identities and pinned model/runtime dependency hashes |
| scripts/build.py | Source checking, dependency download, cache and reproducible ZIP packaging |
| scripts/smoke.py | Real ONNX ESR inference smoke test |
| .github/workflows/build.yml | Clean-checkout build, smoke test and deterministic rebuild check |
| docs/ | Architecture, development history, known issues and recovery |
| dist/ | Generated ZIP and build report (not tracked) |
| .cache/assets/ | Verified downloaded dependencies (not tracked) |

## Features and limitations

Spatial interpolation, lightweight CNN, Anime4K, ONNX super-resolution; manual watermark/region removal (box selection, MI-GAN); webtoon information and questions (AniList, Kitsu and Korean Wikipedia without a key, with a list of trending new works; optional Claude research with web search using the user's own API key); WebGL2/WASM/Canvas rendering; reading continuity; ad, popup and redirect blocking that is always on; a plain three-option panel. v5.14.0 keeps the fixes for the 403 original retrieval, repeated calibration markers and tile colour seams described in the changelog; on-device behaviour is still unverified. Historic simulated tests are not proof of device reliability. Server restrictions and browser capture permissions must be respected.

Read [Architecture](docs/ARCHITECTURE.md), [Development history](docs/CHANGELOG.md), [Known issues](docs/KNOWN_ISSUES.md), [Build guide](docs/BUILD.md), [Model inventory](docs/MODELS.md), and [Recovery notes](docs/RECOVERY.md).

## Licensing

Third-party models are retrieved from their publishers rather than checked into Git. The detector is declared AGPL-3.0 by its publisher; the public ESR export is BSD-3-Clause; other model and runtime notices must be audited before redistributing a built installer. The project does not claim a blanket license for all components. Use only content you are authorized to process. Public CI defaults to publishing a report, not the installer.
