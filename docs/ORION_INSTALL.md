# Orion iOS 설치 가이드 (v5.19.1)

## 1. 설치 파일 만들기

```sh
python scripts/build.py --lite     # 권장: Orion iOS용 경량 패키지 (약 37 MB, MI-GAN 포함)
python scripts/build.py            # 전체 패키지 (약 115 MB, 대형 ONNX 모델 포함)
```

결과물은 `dist/Clarity_AI_Orion_iOS_v5.19.1-lite.zip` 또는 `dist/Clarity_AI_Orion_iOS_v5.19.1-public-esr.zip` 입니다. ZIP의 최상위에 `manifest.json`이 있어야 하며, 빌드 스크립트가 이를 보장합니다.

경량 패키지는 LaMa, Real-ESRGAN 6B, YOLO11 모델을 제외하고, 워터마크 제거용 MI-GAN은 포함합니다. GPU CNN, Anime4K, AnimeVideo v3 업스케일, MI-GAN 워터마크 지우기, 광고·팝업 차단, 이어보기는 그대로 동작합니다. 제외된 모델이 필요한 작업은 픽셀을 업로드하기 전에 즉시 "model not installed (lite package)"로 거절됩니다. iOS에서는 파일 크기와 확장 프로그램 메모리 한도 때문에 경량 패키지를 권장합니다.

## 2. iPhone / iPad에 설치

1. ZIP 파일을 AirDrop, 파일 앱 등으로 기기에 옮깁니다. iCloud Drive에 있는 파일은 권한 문제로 설치가 무반응일 수 있다는 사용자 보고가 있으므로, 파일 앱의 "나의 iPhone" 아래 로컬 폴더로 옮겨 두십시오.
2. Orion을 열고 도구 모음의 확장 프로그램 아이콘 또는 설정 > 확장 프로그램으로 이동합니다.
3. 오른쪽 위 + 버튼에서 "Install from file"(파일에서 설치)을 선택합니다.
4. ZIP을 선택합니다. ZIP이 선택되지 않거나 반응이 없으면, 파일 앱에서 ZIP을 압축 해제한 뒤 폴더 안의 `manifest.json`을 선택합니다. 이 방법은 Orion 커뮤니티 답변에 근거한 것으로, 공식 문서는 아닙니다.
5. 설치 후 확장 프로그램 목록에서 Clarity를 켜고, 사이트 접근 권한을 "모든 웹사이트"로 허용합니다. 특정 사이트만 허용하면 다른 사이트로 옮겼을 때 Clarity가 실행되지 않습니다. Orion이 오래 백그라운드에 있다가 돌아오면 iOS가 확장 프로그램을 정리해 새 페이지에 스크립트가 들어가지 않는 경우가 보고돼 있으며(orionfeedback.org/d/9472), 5.8.0은 페이지를 열거나 탭을 바꿀 때 이를 확인해 자동으로 다시 연결합니다.
6. 이전 Clarity 버전(예: 5.0.7)이 남아 있으면 반드시 삭제하십시오. 두 버전이 동시에 켜져 있으면 서로의 기준점을 화면 캡처에 담을 수 있으며, 5.19.1은 이를 감지하면 화면 캡처를 멈추고 진단에 "다른 Clarity 버전 동시 실행 중"을 표시합니다.
7. 웹툰 페이지를 새로고침하고 Clarity 패널을 엽니다. 패널 상단의 버전이 5.19.1이어야 하며, 다르면 이전 버전을 제거한 뒤 다시 설치하십시오.

## 3. 패널 사용법

화질은 "빠르게 / 기본 / 정밀" 세 가지입니다. 기본은 스크롤을 따라가며 4K로 표시하는 설정(이전의 4K 감상)이며, 이전 버전에서 보간, 자동, 고화질을 쓰던 경우 빠르게 또는 기본으로 자동 전환됩니다. 광고·팝업·리디렉션 차단은 스위치 없이 항상 켜져 있습니다. 사이트 주소가 바뀌면(예: blacktoon511에서 blacktoon512로) 새 주소를 직접 열기만 하면 됩니다. 새 주소의 첫 화면을 열면 이전 주소에서 보던 회차와 위치로 자동으로 이동하며, 취소를 누르면 그대로 머뭅니다. 워터마크는 "영역 선택"을 누른 뒤 패널이 닫히면 워터마크를 감싸도록 드래그하고 "지우기"를 누릅니다.

## 4. 처음 확인할 항목

패널 아래쪽의 "문제 해결"을 엽니다. "403" 값이 계속 증가하면 이미지 서버가 확장 프로그램의 원본 요청을 거부하는 것이며, 이때 화면 기반 처리가 사용됩니다. 화면 기반 처리는 기기 화면 크기마다 처음 한 번만 6개의 작은 기준점을 짧게 표시해 좌표를 측정하고, 이후에는 저장된 측정값을 재사용합니다. 기기를 회전하거나 도구 막대가 접혀 화면 크기가 바뀌면 그 크기에 대해 한 번 더 측정할 수 있습니다.

## 5. 알려진 제한

Orion iOS의 WebExtensions 지원은 부분적이며, `tabs.captureVisibleTab`의 iOS 동작은 공식 문서로 확인되지 않았습니다. 이 저장소에는 실제 기기 테스트 결과가 없으므로, 문제가 있으면 진단 문자열 전체를 함께 보고해 주십시오.

참고: [Kagi Orion iOS/iPadOS 확장 프로그램 도움말](https://help.kagi.com/orion/browser-extensions/ios-ipados-extensions.html), [Orion 피드백: 파일에서 설치](https://orionfeedback.org/d/936-install-from-file-for-extensions/16), [Orion 피드백: iOS 파일 설치 문제](https://orionfeedback.org/d/7297-adding-extensions-from-file-xpi-on-orion-browser-mobile-not-workingdoes-not-work).
