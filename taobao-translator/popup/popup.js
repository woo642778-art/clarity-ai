(function () {
  'use strict';
  var S = null;
  var BOOL = ['enabled', 'showOriginal', 'searchAuto', 'inputHelper', 'chatAuto', 'fab', 'autoThumbs'];
  var SEL = ['engine', 'imageMode', 'chatTarget'];
  function $(id) { return document.getElementById(id); }

  function status(msg) {
    $('status').textContent = msg;
    clearTimeout(status.t);
    status.t = setTimeout(function () { $('status').textContent = ''; }, 2000);
  }

  function render() {
    BOOL.forEach(function (k) { $(k).checked = !!S[k]; });
    SEL.forEach(function (k) {
      var el = $(k);
      el.value = S[k];
      if (el.value !== S[k]) { el.value = TBT.DEFAULTS[k]; S[k] = TBT.DEFAULTS[k]; } // value from an older version
    });
    $('autoThumbs').disabled = S.imageMode !== 'auto';
  }

  function save() {
    TBT.saveSettings(S).then(function () { status('저장됨'); }, function (e) { status('저장 실패: ' + e.message); });
    render();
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
    $('clear').addEventListener('click', function () {
      TBT.sendMessage({ type: 'clearCache' }, 5000).then(function () { status('캐시를 비웠습니다'); loadStats(); },
        function (e) { status('실패: ' + e.message); });
    });
  });
})();
