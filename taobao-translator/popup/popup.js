(function () {
  'use strict';
  var S = null;
  var BOOL = ['enabled', 'showOriginal', 'searchAuto', 'inputHelper', 'fab', 'autoThumbs'];
  var SEL = ['engine', 'imageMode', 'ocrEngine'];
  var TXT = ['cloudKey', 'ocrSpaceKey'];
  function $(id) { return document.getElementById(id); }

  function status(msg) {
    $('status').textContent = msg;
    clearTimeout(status.t);
    status.t = setTimeout(function () { $('status').textContent = ''; }, 2000);
  }

  function refreshVisibility() {
    var vision = S.ocrEngine === 'google-vision';
    var needCloud = vision || S.engine === 'google-cloud';
    $('cloudKeyRow').classList.toggle('hidden', !needCloud);
    $('ocrSpaceKeyRow').classList.toggle('hidden', vision);
    var hint = '';
    if (S.imageMode !== 'off' && !TBT.ocrReady(S)) {
      hint = vision
        ? '이미지 번역에는 Google Cloud 콘솔에서 Cloud Vision API를 켠 API 키가 필요합니다. (매월 1,000장까지 무료, 이후 과금)'
        : '이미지 번역에는 ocr.space에서 무료로 발급받는 API 키가 필요합니다. (무료 등급: 파일 1MB 이하, 월 사용량 제한)';
    } else if (S.engine === 'google-cloud' && !S.cloudKey) {
      hint = 'Google Cloud Translation 엔진은 API 키가 필요합니다. 키가 없으면 무료 엔진을 쓰세요.';
    } else if (S.imageMode !== 'off') {
      hint = '키는 이 기기의 확장 저장소에만 보관되고, 해당 API로만 전송됩니다.';
    }
    $('keyHint').textContent = hint;
  }

  function render() {
    BOOL.forEach(function (k) { $(k).checked = !!S[k]; });
    SEL.forEach(function (k) { $(k).value = S[k]; });
    TXT.forEach(function (k) { $(k).value = S[k] || ''; });
    refreshVisibility();
  }

  function save() {
    TBT.saveSettings(S).then(function () { status('저장됨'); }, function (e) { status('저장 실패: ' + e.message); });
    refreshVisibility();
  }

  function loadStats() {
    TBT.sendMessage({ type: 'cacheStats' }, 5000).then(function (r) {
      $('stats').textContent = '저장된 번역: 문장 ' + r.texts + '개 · 이미지 ' + r.images + '개';
    }, function () { $('stats').textContent = '캐시 정보를 불러올 수 없습니다'; });
  }

  TBT.loadSettings().then(function (s) {
    S = s; render(); loadStats();
    $('ver').textContent = 'v' + TBT.VERSION;
    BOOL.forEach(function (k) { $(k).addEventListener('change', function () { S[k] = $(k).checked; save(); }); });
    SEL.forEach(function (k) { $(k).addEventListener('change', function () { S[k] = $(k).value; save(); }); });
    TXT.forEach(function (k) {
      $(k).addEventListener('change', function () { S[k] = $(k).value.trim(); save(); });
    });
    $('clear').addEventListener('click', function () {
      TBT.sendMessage({ type: 'clearCache' }, 5000).then(function () { status('캐시를 비웠습니다'); loadStats(); },
        function (e) { status('실패: ' + e.message); });
    });
  });
})();
