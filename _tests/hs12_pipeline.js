/* hs12 화면 순서 그대로(curAvg → targetAvg → filterRows → classify → 컷 오름차순) calc.js 로 계산한다.
   node _tests/hs12_pipeline.js <cases.json> <out.json>  — hs12_indep.py 가 파이썬 독립 계산과 대조한다.
   index.html 의 run() · targetAvg() · curAvg() 와 같은 순서를 따른다(바뀌면 이 파일도 같이 고친다). */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const C = require(path.join(__dirname, '..', 'hs12', 'calc.js'));
const DATA = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data_5g.json'), 'utf8'));
const DONE = { '고1': 1, '고2': 3, '고3': 4 };
const LEFT = { '고1': [1, 1, 1, .5], '고2': [1, .5], '고3': [.5] };
const cases = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const semAvg = s => C.weightedAvg(s.map(it => ({ v: it[0], c: it[1] })));
const out = cases.map(c => {
  const cur = c.mode === 'simple'
    ? C.weightedAvg(c.simple.map(v => ({ v: v })))           /* 학기별 칸은 학점 표시가 없어 같은 무게 */
    : C.semMean(c.subj.map(semAvg));
  const nd = DONE[c.grade], lw = LEFT[c.grade];
  let sc = c.scen;
  if (sc === 'up1' && !(C.h100(Math.max(1, cur - 1)) < C.h100(cur))) sc = 'keep';
  if (sc === 'dn1' && !(C.h100(Math.min(5, cur + 1)) > C.h100(cur))) sc = 'keep';
  let g;
  if (sc === 'keep') g = C.finalAvg(cur, nd, lw, cur);
  else if (sc === 'up1') g = C.finalAvg(cur, nd, lw, Math.max(1, cur - 1));
  else if (sc === 'dn1') g = C.finalAvg(cur, nd, lw, Math.min(5, cur + 1));
  else g = C.customAvg(cur, nd, c.custom.map((s, i) => ({ avg: semAvg(s), w: lw[i] })));
  const rows = C.filterRows(DATA, { tr: c.f.tr, rg: c.f.rg, ty: c.f.ty, special: c.f.spc }), cut = r => C.effCut(r).cut;
  const sec = { safe: [], fit: [], try: [] };
  rows.forEach(r => { const k = C.classify(cut(r), g); if (k) sec[k].push(r); });
  const s = {};
  Object.keys(sec).forEach(k => {
    const keys = sec[k].sort((a, b) => cut(a) - cut(b)).map(r => r[0] + '|' + r[4] + ' · ' + r[6]);
    s[k] = { n: keys.length, h: crypto.createHash('sha256').update(keys.join('\n'), 'utf8').digest('hex').slice(0, 16) };
  });
  return { i: c.i, g: C.fmt(g), sc: sc, s: s };
});
fs.writeFileSync(process.argv[3], JSON.stringify(out));
console.log('화면 순서 계산 ' + out.length + '건');
