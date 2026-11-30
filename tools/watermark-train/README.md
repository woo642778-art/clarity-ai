# 워터마크 탐지 모델 학습 (CPU)

사이트 워터마크는 크기, 투명도, 위치, 디자인이 매번 달라서 반복 템플릿 방식으로는 찾을 수 없습니다.
이 도구는 실제 샘플에서 워터마크 스탬프를 추출하고, 합성 데이터로 작은 위치 탐지 모델을 학습해
ONNX로 내보냅니다. 지우기는 확장 프로그램의 기존 경로(영역 자동 선별 + MI-GAN)를 그대로 씁니다.

## 준비

```sh
python scripts/build.py --lite          # MI-GAN 등 모델 캐시 (.cache/assets)
python -m venv .venv && .venv/bin/pip install torch==2.5.1 numpy pillow onnx onnxruntime
```

## 1. 샘플 모으기

워터마크가 보이는 원본 이미지(또는 확대하지 않은 스크린샷)를 모읍니다. 디자인, 크기, 배경이 다양할수록
좋습니다. 이미지마다 워터마크를 느슨하게 감싸는 상자를 `pages.json`에 적습니다. 워터마크가 없는
페이지도 넣어 두면 오탐(말풍선 글자, 효과음 등)을 줄이는 데 쓰입니다.

```json
[{"path": "samples/001.png", "watermarks": [[470, 2215, 240, 270]]},
 {"path": "samples/002.png", "watermarks": []}]
```

## 2. 스탬프 추출

```sh
.venv/bin/python tools/watermark-train/extract_stamp.py samples/001.png 470 2215 240 270 stamps/001.npz
```

`stamps/001_preview.png`(원본 / 배경 복원 / 추출된 스탬프)를 확인합니다. 배경 복원이 그림을 크게
바꿨거나 스탬프에 그림 선이 많이 섞였다면 그 스탬프는 빼십시오. 희미하고 큰 워터마크가 복잡한 그림
위에 있으면 추출이 실패할 수 있습니다(2026-11-30 샘플 B가 그 경우).

## 3. 학습과 내보내기

```sh
cd tools/watermark-train
../../.venv/bin/python train.py --pages pages.json --stamps 'stamps/*.npz' --out wm-detector.onnx --steps 4000
```

4코어 CPU에서 약 20분. 마지막에 실제 페이지별로 워터마크 상자 안/밖의 최대 점수(logit)를 출력합니다.
상자 안 점수가 상자 밖 점수보다 분명히 높아야 쓸 수 있습니다.

## 현재 상태

실제 스탬프 1개(샘플 A)와 글꼴 렌더링 스탬프로 학습한 첫 모델의 결과는 docs/CHANGELOG.md 5.3.3 항목에
기록합니다. 첫 모델(2026-11-30): 학습에 쓰지 않은 희미한 샘플 B는 상자 안 6.7~7.0 대 밖 3.7~4.7로 구분됐지만, 샘플 A는 1.9~3.4 대 2.2~3.4로 구분되지 않았고 워터마크 없는 페이지도 최대 2.3이 나와 자동 탐지에는 연결하지 않았습니다. 실제 스탬프가 여러 개 모이면 다시 학습합니다.
