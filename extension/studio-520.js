/* Clarity 5.2: Custom LUT Studio panel. Stored in storage.local "lutStudio"; the engine re-renders on change. */
(() => {
  'use strict';
  const api = globalThis.browser || globalThis.chrome;
  const $ = id => document.getElementById(id);
  const SLIDERS = [
    ['exposure', '노출', -100, 100, v => (v / 100).toFixed(2) + ' EV'],
    ['contrast', '대비', -50, 50, v => (v > 0 ? '+' : '') + v],
    ['saturation', '채도', -100, 100, v => (v > 0 ? '+' : '') + v],
    ['temperature', '색온도', -100, 100, v => (v > 0 ? '따뜻 +' : v < 0 ? '차갑게 ' : '') + v],
    ['shadows', '암부', -100, 100, v => (v > 0 ? '+' : '') + v],
    ['mids', '중간톤', -100, 100, v => (v > 0 ? '+' : '') + v],
    ['highlights', '하이라이트', -100, 100, v => (v > 0 ? '+' : '') + v],
    ['cubeAmount', 'LUT 강도', 0, 100, v => v + '%']
  ];
  const HSL = [['h', '색상', -30, 30, v => v + '°'], ['s', '채도', -100, 100, v => v], ['l', '명도', -100, 100, v => v]];
  const blank = () => ({ enabled: false, exposure: 0, contrast: 0, saturation: 0, temperature: 0, shadows: 0, mids: 0, highlights: 0, cubeAmount: 100, hsl: Array.from({ length: 6 }, () => [0, 0, 0]), cube: null, cubeName: '' });
  let st = blank(), band = 0, timer = 0;
  const get = () => new Promise(res => { try { const p = globalThis.browser ? api.storage.local.get(['lutStudio']) : api.storage.local.get(['lutStudio'], res); if (p && p.then) p.then(res, () => res({})); } catch { res({}); } });
  const save = () => { clearTimeout(timer); timer = setTimeout(() => { try { const p = api.storage.local.set({ lutStudio: st }); p && p.catch && p.catch(() => {}); } catch {} status(); }, 350); };
  function slider(host, id, label, min, max, fmt, value, onInput) {
    const wrap = document.createElement('div');
    wrap.innerHTML = `<label class="amount" for="s_${id}"><span>${label}</span><output id="o_${id}"></output></label><input class="slider" id="s_${id}" type="range" min="${min}" max="${max}" step="1">`;
    host.append(wrap);
    const input = wrap.querySelector('input'), out = wrap.querySelector('output');
    input.value = value; out.textContent = fmt(+value);
    input.addEventListener('input', () => { out.textContent = fmt(+input.value); onInput(+input.value); });
    input.addEventListener('dblclick', () => { input.value = id === 'cubeAmount' ? 100 : 0; input.dispatchEvent(new Event('input')); });
    return input;
  }
  function renderHSL() {
    const host = $('hslSliders'); host.textContent = '';
    HSL.forEach(([k, label, min, max, fmt], i) => slider(host, 'hsl_' + k, label, min, max, fmt, st.hsl[band][i], v => { st.hsl[band][i] = v; save(); }));
  }
  function render() {
    $('studioOn').checked = !!st.enabled;
    const host = $('studioSliders'); host.textContent = '';
    for (const [k, label, min, max, fmt] of SLIDERS) slider(host, k, label, min, max, fmt, st[k] ?? (k === 'cubeAmount' ? 100 : 0), v => { st[k] = v; save(); });
    renderHSL();
    $('cubeName').textContent = st.cube ? `${st.cubeName || 'LUT'} · ${st.cube.n}³` : 'LUT 없음';
    status();
  }
  function status() {
    const changed = SLIDERS.some(([k]) => k !== 'cubeAmount' && +st[k]) || st.hsl.some(b => b.some(Number));
    $('studioState').textContent = !st.enabled ? '자동 색감 사용 중 · 직접 보정 꺼짐' : `직접 보정 적용 중${st.cube ? ' · ' + (st.cubeName || 'LUT') : ''}${changed ? ' · 조정값 있음' : ''} · 자동 AI LUT 대신 사용`;
  }
  $('studioOn').addEventListener('change', () => { st.enabled = $('studioOn').checked; save(); });
  document.querySelectorAll('input[name="hslBand"]').forEach(r => r.addEventListener('change', () => { band = +r.value; renderHSL(); }));
  $('cubePick').addEventListener('click', () => $('cubeFile').click());
  $('cubeClear').addEventListener('click', () => { st.cube = null; st.cubeName = ''; render(); save(); });
  $('cubeFile').addEventListener('change', async () => {
    const f = $('cubeFile').files && $('cubeFile').files[0];
    if (!f) return;
    try {
      if (f.size > 12 * 1024 * 1024) throw Error('파일이 너무 큽니다');
      const cube = ClarityEnhance52.parseCube(await f.text());
      st.cube = cube; st.cubeName = f.name.replace(/\.cube$/i, '').slice(0, 40); st.enabled = true;
      render(); save();
    } catch (e) { $('cubeName').textContent = 'LUT 읽기 실패 · ' + String(e.message || e).slice(0, 80); }
    $('cubeFile').value = '';
  });
  $('studioReset').addEventListener('click', () => { const keep = st.enabled; st = { ...blank(), enabled: keep }; render(); save(); });
  get().then(v => { const s = v && v.lutStudio; if (s && typeof s === 'object') st = { ...blank(), ...s, hsl: Array.isArray(s.hsl) && s.hsl.length === 6 ? s.hsl : blank().hsl }; render(); });
})();
