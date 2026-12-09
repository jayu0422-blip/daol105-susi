/* hs12 계산 시험 — node _tests/hs12_calc.test.js
   calc.js 를 쓰지 않는 독립 참조 계산(정수 분수 · 따로 쓴 규칙)과 수백~수만 건을 대조한다.
   끝에 「통과 N건 / 실패 0건」 한 줄을 찍고, 실패가 있으면 종료 코드 1. */
'use strict';
const fs = require('fs'), path = require('path');
const C = require(process.env.HS12_CALC || path.join(__dirname, '..', 'hs12', 'calc.js'));  /* HS12_CALC: 옛 계산과 비교(빨강 확인)할 때만 */
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0; const fails = [], allFails = [];
function ok(cond, msg) { if (cond) pass++; else { fail++; allFails.push(msg); if (fails.length < 15) fails.push(msg); } }
function eq(a, b, msg) { ok(a === b, msg + ` (기대 ${JSON.stringify(b)} · 실제 ${JSON.stringify(a)})`); }

/* 결정적 난수(재현 가능) */
let seed = 20261208; function rnd() { /* mulberry32 */ seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
function pick(a) { return a[Math.floor(rnd() * a.length)]; }

/* ── 참조 1: 정수 분수로 계산한 수학적 반올림(0.5 올림) ── */
function refH100(num, den) { /* num/den 등급 → 1/100 정수, 반올림 0.5 올림 (정수만 사용) */
  const n100 = num * 100; const q = Math.floor(n100 / den), r = n100 - q * den;
  return (2 * r >= den) ? q + 1 : q;
}
// (a) 과목 학점 가중 평균: 등급은 0.1 단위(정수 10배), 학점 3·4
for (let k = 0; k < 4000; k++) {
  const n = 1 + Math.floor(rnd() * 12), vs = [], cs = [];
  for (let i = 0; i < n; i++) { vs.push(10 + Math.floor(rnd() * 41)); cs.push(pick([3, 4])); }
  let num = 0, den = 0; vs.forEach((v, i) => { num += v * cs[i]; den += cs[i] * 10; });
  const got = C.weightedAvg(vs.map((v, i) => ({ v: v / 10, c: cs[i] })));
  eq(C.h100(got), refH100(num, den), `가중평균 반올림 ${vs}/${cs}`);
  eq(C.fmt(got), (refH100(num, den) / 100).toFixed(2), `가중평균 표시 ${vs}/${cs}`);
}
// (b) 두 값 평균(0.005 경계가 가장 잦은 경우) — 표시와 판정이 같은 값을 쓰는지
for (let a = 100; a <= 500; a += 1) for (let b = a; b <= 500; b += 7) {
  const g = (a / 100 + b / 100) / 2;
  eq(C.h100(g), refH100(a + b, 200), `두 값 평균 ${a / 100},${b / 100}`);
  ok(C.fmt(g) === (C.h100(g) / 100).toFixed(2), `표시=판정 ${g}`);
}
// (c) 학기 무게 0.5 가 섞인 졸업 평균 — 분수로 계산
for (let k = 0; k < 2000; k++) {
  const cur = 100 + Math.floor(rnd() * 401), rest = 100 + Math.floor(rnd() * 401);
  const nDone = pick([1, 3, 4]); const left = { 1: [1, 1, 1, 0.5], 3: [1, 0.5], 4: [0.5] }[nDone];
  // 2배 해서 정수로: 무게 1→2, 0.5→1
  let num = cur * nDone * 2, den = nDone * 2; left.forEach(w => { num += rest * w * 2; den += w * 2; });
  const got = C.finalAvg(cur / 100, nDone, left, rest / 100);
  eq(C.h100(got), refH100(num, den * 100), `졸업평균 cur=${cur} rest=${rest} n=${nDone}`);
}

/* ── 참조 2: 판정 경계 (안정 d>=16 · 적정 -11~15 · 도전 -44~-12 · 그 밖 없음) ── */
function refClass(cutH, gH) { const d = cutH - gH; return d >= 16 ? 'safe' : d >= -11 ? 'fit' : d >= -44 ? 'try' : null; }
for (let gH = 100; gH <= 500; gH += 3) for (let d = -60; d <= 60; d++) {
  const cutH = gH + d; if (cutH < 100 || cutH > 500) continue;
  eq(C.classify(cutH / 100, gH / 100), refClass(cutH, gH), `판정 g=${gH} cut=${cutH}`);
}
// 경계값 이름표(같음 · 바로 위/아래)
[[2.16, 2.00, 'safe'], [2.15, 2.00, 'fit'], [2.00, 2.00, 'fit'], [1.89, 2.00, 'fit'], [1.88, 2.00, 'try'],
 [1.56, 2.00, 'try'], [1.55, 2.00, null], [null, 2.00, null]].forEach(([c, g, k]) => eq(C.classify(c, g), k, `경계 cut=${c} g=${g}`));
// 0.005 짜리 평균도 표시값 기준으로 판정되는지: g=1.045 → 1.05 표시 → cut 1.20 은 d=15 적정
eq(C.fmt(1.045), '1.05', '1.045 표시'); eq(C.classify(1.20, 1.045), 'fit', '1.045 판정은 표시값(1.05) 기준');

/* ── 참조 3: 백분위 실측표 보간 ── */
const PCTR = [1.2, 2.3, 3.3, 4.6, 6.0, 7.6, 9.4, 11.4, 13.6, 15.9, 18.3, 20.9, 23.7, 26.6, 29.7, 33.0, 36.5, 40.2, 44.0, 47.9,
  51.9, 55.8, 59.7, 63.5, 67.1, 70.6, 73.9, 77.1, 80.0, 82.7, 85.1, 87.1, 89.0, 90.6, 92.1, 93.5, 94.8, 95.9, 97.1, 98.2, 100.0];
for (let gH = 100; gH <= 500; gH++) {
  const i = Math.min(39, Math.floor((gH - 100) / 10)), f = (gH - 100 - i * 10) / 10;
  const ref = PCTR[i] + f * (PCTR[i + 1] - PCTR[i]);
  ok(Math.abs(C.pctOf(gH / 100) - ref) < 1e-9, `백분위 ${gH / 100}: 기대 ${ref} 실제 ${C.pctOf(gH / 100)}`);
}
[[1.0, 1.2], [1.3, 4.6], [2.0, 18.3], [3.0, 51.9], [4.0, 85.1], [5.0, 100]].forEach(([g, p]) => ok(Math.abs(C.pctOf(g) - p) < 1e-9, `실측 고정점 ${g}→${p}`));
ok(Math.abs(C.pctOf(1.63) - 10.0) < 1e-9, '평균 1.63 = 상위 10.0%');
eq(C.fmt(C.gradeAtPct(10)), '1.63', '상위 10% = 1.63등급');
ok(C.pctOf(0.5) === C.pctOf(1) && C.pctOf(7) === C.pctOf(5), '범위 밖 등급은 1~5로 묶음');

/* ── 등수 · 목표 ── */
const NS = [20, 21, 25, 35, 45, 55, 99, 150, 225, 280, 300, 317, 450, 800];
NS.forEach(N => {
  let prevLo = 0;
  for (let gH = 100; gH <= 500; gH++) {
    const g = gH / 100, r = C.rankRange(g, N);
    ok(r.lo >= 1 && r.hi <= N && r.lo <= r.hi, `등수 범위 N=${N} g=${g} ${r.lo}~${r.hi}`);
    ok(r.lo >= prevLo, `등수 단조 N=${N} g=${g}`); prevLo = r.lo;
    const u = C.needUp(g, N);
    if (gH === 100) ok(u.top && u.n === 0, `1.00 최상위 N=${N}`);
    else {
      ok(!u.top && u.n >= 1, `'이미 최상위' 오표시 없음 N=${N} g=${g} n=${u.n}`);
      ok(Number.isInteger(u.to) && u.to * 100 < gH && u.to >= 1, `목표 등급 정수·더 좋음 N=${N} g=${g} to=${u.to}`);
      ok(u.to === (gH % 100 === 0 ? gH / 100 - 1 : Math.floor(gH / 100)), `목표 등급 규칙 g=${g} to=${u.to}`);
    }
  }
  // 과목 등급표: 겹침 · 빈틈 없이 1~N, 1등급 끝 = round(N*0.1)
  const t = C.gradeTable(N); let next = 1;
  t.forEach(x => { if (!x.empty) { eq(x.lo, next, `등급표 시작 N=${N} ${x.grade}등급`); next = x.hi + 1; } });
  eq(next - 1, N, `등급표 끝=N (N=${N})`); eq(t[0].hi, Math.round(N * 0.1), `1등급 인원 N=${N}`);
});
/* 등수 범위를 정수로 다시 계산해 대조(단위 1/4000 %p). 오차 폭 = min(구간값, max(0.3, 0.25 x 백분위)) */
const P10 = PCTR.map(v => Math.round(v * 10));
function refRange(gH, N) {
  const i = Math.min(39, Math.floor((gH - 100) / 10)), k = gH - 100 - i * 10;
  const P = (P10[i] * 10 + k * (P10[i + 1] - P10[i])) * 40;          /* 백분위 x 4000 */
  let c; if (gH <= 200) c = 4000; else if (gH <= 300) c = 4000 + 20 * (gH - 200); else if (gH <= 400) c = 6000 + 40 * (gH - 300); else c = 10000;
  const B = Math.min(c, Math.max(1200, P / 4));                       /* 오차 폭 x 4000 (P/4 는 정수) */
  const ceilDiv = (a, d) => a <= 0 ? -Math.floor(-a / d) : Math.floor((a + d - 1) / d);
  let lo = Math.min(N, Math.max(1, ceilDiv((P - B) * N, 400000)));
  let hi = Math.min(N, Math.max(lo, ceilDiv((P + B) * N, 400000)));
  if (gH <= 100) { lo = 1; hi = Math.max(1, Math.floor((24 * N + 1000) / 2000)); }
  else if (gH >= 500) { lo = Math.min(N, Math.floor((1964 * N + 1000) / 2000) + 1); hi = N; }
  return lo + '~' + hi;
}
function refRank(gH, N) {
  const i = Math.min(39, Math.floor((gH - 100) / 10)), k = gH - 100 - i * 10;
  const P = (P10[i] * 10 + k * (P10[i + 1] - P10[i])) * 40;
  return Math.max(1, Math.min(N, Math.floor((2 * P * N + 400000) / 800000)));
}
for (let N = 20; N <= 800; N += 1) for (let gH = 100; gH <= 500; gH += (N % 7 === 0 ? 1 : 13)) {
  const r = C.rankRange(gH / 100, N); eq(r.lo + '~' + r.hi, refRange(gH, N), `등수 범위 정수 대조 g=${gH / 100} N=${N}`);
  eq(C.rankOf(gH / 100, N), refRank(gH, N), `등수 점 정수 대조 g=${gH / 100} N=${N}`);
}
eq(C.rankRange(1.08, 500).hi, 13, '1.08 · 500명 상한 13등(이진 소수 올림 오차)');
[[2.01, 300], [2.006, 300], [3.004, 300]].forEach(([g, N]) => ok(!C.needUp(g, N).top, `정수 바로 뒤 ${g} 최상위 아님`));
eq(C.posOf(2.996), '', '2.996 은 3.00 으로 표시되므로 초반/후반 없음');
eq(C.posOf(2.10), '초반', '2.10 초반'); eq(C.posOf(2.50), '중반', '2.50 중반'); eq(C.posOf(2.80), '후반', '2.80 후반');

/* ── 직접 입력 학기 평균 (빈 학기는 빼야 한다) ── */
eq(C.fmt(C.customAvg(3.0, 1, [{ avg: 1.0, w: 1 }, { avg: null, w: 1 }, { avg: null, w: 1 }, { avg: null, w: 0.5 }])), '2.00', '고1: 1-2만 1.0 → 2.00');
eq(C.customAvg(3.0, 1, [{ avg: null, w: 1 }]), null, '남은 학기 전부 빔 → 계산 안 함');
eq(C.fmt(C.customAvg(3.0, 3, [{ avg: 3.0, w: 1 }, { avg: 1.0, w: 0.5 }])), '2.78', '고2: (9+3+0.5)/4.5');
eq(C.weightedAvg([{ v: '3', c: 4 }, { v: '', c: 4 }, { v: '7', c: 4 }, { v: '0', c: 3 }]), 3, '빈칸 · 1~5 밖 값은 뺌');
eq(C.weightedAvg([]), null, '입력 없음 → null');
eq(C.fmt(C.weightedAvg([{ v: 1, c: 4 }, { v: 2, c: 3 }])), '1.43', '학점 가중(4·3)');
eq(C.fmt(C.finalAvg(3.0, 3, [1, 0.5], 2.0)), '2.67', '고2 졸업평균 예');
eq(C.fmt(C.finalAvg(2.0, 4, [0.5], 1.0)), '1.89', '고3 졸업평균 예');

/* ── 펑크 의심 · 자격 전형 ── */
const ec = r => C.effCut(r);
let e = ec(['광운대학교', '서울', '서울', '자연', '컴퓨터정보공학부', '학생부교과', '지역균형전형', '없음', 2.59, 1.28, 1.30]);
ok(e.punk && e.cut === 1.30, '광운 컴정 2.59·1.28·1.30 → 1.30 판정');
e = ec(['x', '서울', '', '', '', '학생부교과', '일반', '', 2.79, 2.51, 2.30]); ok(!e.punk && e.cut === 2.79, '0.385 차이는 그대로');
e = ec(['x', '서울', '', '', '', '학생부교과', '일반', '', 2.00, 1.50, 1.50]); ok(e.punk && e.cut === 1.50, '정확히 0.50 차이 = 펑크');
e = ec(['x', '서울', '', '', '', '학생부교과', '일반', '', 1.99, 1.50, 1.50]); ok(!e.punk, '0.49 차이 = 그대로');
e = ec(['x', '서울', '', '', '', '학생부교과', '일반', '', 2.10, 1.50, null]); ok(e.punk && e.cut === 1.50, '앞 해 하나 → 그 값');
e = ec(['x', '서울', '', '', '', '학생부교과', '일반', '', null, 1.7, 1.6]); ok(!e.punk && e.cut === 1.7, '최근 없음 → 직전');
e = ec(['x', '서울', '', '', '', '학생부교과', '일반', '', null, null, 1.6]); ok(e.cut === 1.6, '3년 전만');
eq(ec(['x', '서울', '', '', '', '학생부교과', '일반', '', null, null, null]), null, '컷 없음 → null');
e = ec(['x', '서울', '', '', '', '학생부교과', '일반', '', 1.20, 2.00, 2.10]); ok(!e.punk && e.cut === 1.20, '최근이 더 엄격(폭발)은 그대로');
const SPEC_Y = ['지역인재전형', '농어촌학생전형(외)', '기회균형전형', '고른기회 전형 I', '기초생활및차상위전형(외)', '특성화고교졸업자전형(외)',
  '사회적배려대상자전형', '국가보훈대상자전형', '지역전형', '지역교과전형', '지역혁신인재전형', '특수교육대상자전형(외)', '만학도전형', '서해5도민전형(외)', '저소득층학생전형(외)'];
const SPEC_N = ['일반전형', '지역균형전형', 'KU지역균형전형', '지역균형선발전형', '학교장추천전형', '교과우수자전형', '논술전형', '학생부종합전형', '네오르네상스전형', '고교추천전형'];
SPEC_Y.forEach(n => ok(C.isSpecial([0, 0, 0, 0, 0, 0, n]), `자격 전형 ${n}`));
SPEC_N.forEach(n => ok(!C.isSpecial([0, 0, 0, 0, 0, 0, n]), `일반 전형 ${n}`));
['의예과', '약학과', '간호학과', '물리치료학과', '치위생학과', '한의예과', '수의예과', '방사선학과', '임상병리학과'].forEach(n => ok(C.isHighLine([0, 0, 0, 0, n]), `의약·보건 계열 ${n}`));
['경영학과', '컴퓨터공학과', '보건행정학과', '의료경영학과', '국어국문학과', '스마트팩토리공학과'].forEach(n => ok(!C.isHighLine([0, 0, 0, 0, n]), `일반 학과 ${n}`));
eq(C.median([3, 1, 2]), 2, '가운데 값(홀수)'); eq(C.median([4, 1, 2, 3]), 2.5, '가운데 값(짝수)'); eq(C.median([]), null, '가운데 값(빈)');
eq(C.semMean([2, null, 3]), 2.5, '학기 평균: 빈 학기 빼고 같은 무게'); eq(C.semMean([null]), null, '학기 평균: 전부 빔');
/* 과목 수가 다른 두 학기 — 학기끼리는 같은 무게 */
eq(C.fmt(C.semMean([C.weightedAvg([{ v: 1, c: 4 }]), C.weightedAvg([{ v: 3, c: 4 }, { v: 3, c: 4 }, { v: 3, c: 4 }])])), '2.00', '과목 많은 학기가 더 크게 안 들어감');
/* 등급 막대: 칸(25%씩)과 눈금이 같은 자인지 — 1.99 는 1점대 칸 안, 2.00 은 2점대 칸 시작 */
for (let gH = 100; gH <= 500; gH++) {
  const x = C.barX(gH / 100), seg = C.barSeg(gH / 100), want = Math.min(4, Math.floor(gH / 100));
  eq(seg, want, `막대 칸 ${gH / 100}`);
  ok(x >= (want - 1) * 25 - 1e-9 && x <= want * 25 + 1e-9, `막대 위치가 칸 안 ${gH / 100} x=${x}`);
}
['', '__A', '__B', '서울', '제주'].forEach(rg => {
  const r = ['a', '경기']; const want = rg === '' || rg === '__A' ? true : rg === '__B' ? false : rg === '경기';
  eq(C.regionOK(r, rg), want, `지역 필터 ${rg}`);
});

/* ── 실제 입결 자료로 전 조합 대조 (참조 필터 · 참조 판정을 따로 써서 비교) ── */
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, 'data_5g.json'), 'utf8'));
const REF_SPECIAL_WORDS = ['지역인재', '지역학생', '지역전형', '지역교과', '지역종합', '지역혁신', '지역의료', '지역기회', '지역사회적배려', '농어촌', '기회균형', '기회균등',
  '교육기회', '기초생활', '기초차상위', '차상위', '수급', '고른기회', '배려', '사회통합', '사회기여', '이웃사랑', '특성화', '특수교육', '장애', '보훈', '저소득', '서해5도', '만학도', '재직', '다문화', '탈북', '한부모', '조기취업'];
const refSpecial = n => REF_SPECIAL_WORDS.some(w => String(n).includes(w));
function refCut(r) {
  const [a, b, c] = [r[8], r[9], r[10]];
  if (a == null) return b != null ? b : c;
  const pr = [b, c].filter(x => x != null);
  if (pr.length) { const m = pr.reduce((s, x) => s + Math.round(x * 100), 0) / pr.length; if (Math.round(a * 100) - m >= 50) return pr.length === 2 ? [a, b, c].sort((x, y) => x - y)[1] : pr[0]; }
  return a;
}
const METRO = { 서울: 1, 경기: 1, 인천: 1 };
const TRS = ['', '인문', '자연', '예체능', '통합'], TYS = ['학생부교과', '학생부종합', '논술', ''];
const RGS = ['', '__A', '__B', '서울', '경기', '인천', '부산', '충남', '제주', '세종'];
let combos = 0;
for (let k = 0; k < 300; k++) {
  const f = { tr: pick(TRS), ty: pick(TYS), rg: pick(RGS), special: rnd() < 0.3 };
  const g = (100 + Math.floor(rnd() * 401)) / 100;
  const mine = C.filterRows(DATA, f);
  const ref = DATA.filter(r => (!f.tr || r[3] === f.tr || (f.tr === '통합' && r[3] === '공통')) &&   /* 「통합·공통」 고르면 공통도 */ (!f.ty || r[5] === f.ty) &&
    (!f.rg || (f.rg === '__A' ? !!METRO[r[1]] : f.rg === '__B' ? !METRO[r[1]] : r[1] === f.rg)) &&
    (f.special || !refSpecial(r[6])) && refCut(r) != null);
  eq(mine.length, ref.length, `행 수 ${JSON.stringify(f)}`);
  const cnt = rows => { const o = { safe: 0, fit: 0, try: 0 }; rows.forEach(r => { const k2 = refClass(Math.round(refCut(r) * 100), refH100(Math.round(g * 1000), 1000)); if (k2) o[k2]++; }); return o; };
  const cm = { safe: 0, fit: 0, try: 0 }; mine.forEach(r => { const k2 = C.classify(C.effCut(r).cut, g); if (k2) cm[k2]++; });
  eq(JSON.stringify(cm), JSON.stringify(cnt(ref)), `판정 개수 g=${g} ${JSON.stringify(f)}`);
  if (!f.special) ok(mine.every(r => !refSpecial(r[6])), `자격 전형 섞임 없음 ${JSON.stringify(f)}`);
  combos++;
}
// 알려진 함정 재현: 광운대 컴정은 g=2.40 에서 '안정'이 아니어야 한다(펑크 2.59 기준이면 안정으로 뜸)
const kw = DATA.find(r => r[0] === '광운대학교' && r[4] === '컴퓨터정보공학부' && r[6] === '지역균형전형');
ok(!!kw && C.classify(C.effCut(kw).cut, 2.40) !== 'safe', '광운 컴정 g=2.40 안정 아님');
// 「통합·공통」 계열에 공통 행(가톨릭대 특수교육과 2개)이 들어오는지
eq(C.filterRows(DATA, { tr: '통합', special: true }).filter(r => r[3] === '공통').length, 2, '「통합·공통」에 공통 행 2개');
// 「특목·자사 강세」 칩: 펑크 · 자격 전형 컷으로 붙지 않는다(광운 컴정은 교과 펑크 2.59 · 종합 농어촌 1.56 때문에 붙던 곳)
{ const G = C.gapKeys(DATA); ok(!G['광운대학교|컴퓨터정보공학부'], '광운 컴정에 특목·자사 강세 칩 없음');
  const m = {}; DATA.forEach(r => { if ((r[5] === '학생부교과' || r[5] === '학생부종합') && !refSpecial(r[6]) && refCut(r) != null) {
    const k = r[0] + '|' + r[4], t = m[k] || (m[k] = {}), v = Math.round(refCut(r) * 100); if (t[r[5]] == null || v < t[r[5]]) t[r[5]] = v; } });
  const R = Object.keys(m).filter(k => m[k]['학생부교과'] != null && m[k]['학생부종합'] != null && m[k]['학생부교과'] - m[k]['학생부종합'] >= 80).sort();
  eq(JSON.stringify(Object.keys(G).sort()), JSON.stringify(R), '특목·자사 강세 학과 목록 = 참조 계산'); }
// 자격 전형은 기본 결과에서 0건
ok(C.filterRows(DATA, { ty: '학생부교과' }).every(r => !C.isSpecial(r)), '교과 기본 결과에 자격 전형 0건');

/* ── 대학 묶음 · 같은 대학 일반 학과 가운데 값 · 기준선 비교 (독립 계산과 대조) ── */
const GRP_REF = { 건동홍숙: ['건국대학교', '동국대학교', '홍익대학교', '숙명여자대학교'], 광명상가: ['광운대학교', '명지대학교', '상명대학교', '가천대학교'] };
Object.keys(GRP_REF).forEach(name => {
  const want = DATA.filter(r => GRP_REF[name].includes(r[0])).length, got = DATA.filter(r => C.inGroup(r, name)).length;
  eq(got, want, `묶음 ${name} 행 수`);
  ok(got > 0, `묶음 ${name} 자료 있음`);
});
ok(!DATA.some(r => C.inGroup(r, '건동홍숙') && /글로컬|WISE|세종/.test(r[0])), '건동홍숙에 분교 없음');
ok(!DATA.some(r => C.inGroup(r, '광명상가') && /천안/.test(r[0])), '광명상가에 상명 천안 없음');
ok(!C.inGroup(['아무대학교'], '광명상가') && !C.inGroup(['광운대학교'], '없는묶음'), '묶음 밖 · 없는 묶음');
{
  const GMv = C.generalMedians(DATA), buckets = {};
  DATA.forEach(r => { if (refSpecial(r[6]) || C.HIGHLINE.test(String(r[4] || ''))) return; const e = C.effCut(r); if (!e) return; (buckets[r[0] + '|' + r[6]] = buckets[r[0] + '|' + r[6]] || []).push(Math.round(e.cut * 100)); });
  let n = 0;
  Object.keys(buckets).forEach(k => { const a = buckets[k].sort((x, y) => x - y), m = a.length >> 1;
    const ref2 = a.length % 2 ? 2 * a[m] : a[m - 1] + a[m];          /* 가운데 값 × 2 (1/100 단위, 정수) */
    eq(Math.round(GMv[k] * 200), ref2, `일반학과 가운데값 ${k}`); n++; });
  eq(Object.keys(GMv).length, n, '일반학과 가운데값 키 수');
  const hiRows = DATA.filter(r => C.isHighLine(r) && !C.isSpecial(r) && C.effCut(r));
  ok(hiRows.length > 0, '의약·보건 행 있음');
  ok(hiRows.filter(r => GMv[r[0] + '|' + r[6]] == null).length < hiRows.length, '의약·보건 행 대부분에 비교값 있음');
}
{
  const L = [{ g: 2.20, t: 'A' }, { g: 2.21, t: 'B' }, { g: 2.19, t: 'C' }];
  const c1 = C.compareLines(2.20, L);
  eq(c1.above.join(), 'B', '같은 값은 위쪽 아님'); eq(c1.same.join(), 'A', '같은 값은 같은 자리');
  const c2 = C.compareLines(2.204, L); eq(c2.same.join(), 'A', '표시 2.20 이면 같은 자리');
  const c3 = C.compareLines(1.00, L); eq(c3.above.length, 3, '1.00 은 모두 위쪽');
  const c4 = C.compareLines(5.00, L); eq(c4.above.length + c4.same.length, 0, '5.00 은 모두 아래쪽');
  for (let i = 0; i < 2000; i++) { const g = 1 + Math.floor(rnd() * 401) / 100, l = 1 + Math.floor(rnd() * 401) / 100;
    const c = C.compareLines(g, [{ g: l, t: 'x' }]), gi = Math.round(g * 100), li = Math.round(l * 100);
    eq(c.above.length + ':' + c.same.length, (gi < li ? 1 : 0) + ':' + (gi === li ? 1 : 0), `비교 g=${g} 선=${l}`); }
}

/* ── 화면 파일 점검: 학년 표기 · 안내 문구 · 한자 0 · calc.js 연결 ── */
const HTML = fs.readFileSync(path.join(ROOT, 'hs12', 'index.html'), 'utf8');
ok(!/고1\s*·\s*고2\s*전용|고1·고2 전용/.test(HTML), '「고1 · 고2 전용」 표기 없음');
ok(HTML.includes('고1 · 2 · 3 전용'), '「고1 · 2 · 3 전용」 표기 있음');
ok(HTML.includes('설명회 안내 등 신청하신 내용과 관련된 정보성 안내는 보내드릴 수 있지만, 홍보성 안내는 보내지 않습니다.'), '동의 아래 안내 문장');
const agreeAt = HTML.indexOf('개인정보 수집·이용 및 입시 자료 수신 동의'), noteAt = HTML.indexOf('class="gf-note"');
ok(agreeAt > 0 && noteAt > agreeAt && HTML.indexOf('</label>', agreeAt) < noteAt && HTML.indexOf('gfHp', agreeAt) > noteAt, '안내 문장이 동의 칸 바로 아래');
ok(!/[㐀-䶿一-鿿豈-﫿]/.test(HTML), '화면에 한자 0자');
ok(/<script src="calc\.js\?v=\d+"><\/script>/.test(HTML), 'calc.js 연결');
ok(HTML.includes('<body class="d-site">'), '키트 바깥 화면 모양');
ok(HTML.includes('참고용 추정'), '「참고용 추정」 고지 유지');
ok(HTML.includes('제 하남 298호') && HTML.includes('490,000원'), '광고 표시 항목 유지');
ok(!/합격률|합격 보장합니다|1위|최고의/.test(HTML), '금지 표현 없음');
ok(!/아인광가/.test(HTML), '옛 묶음 이름 「아인광가」 없음');
ok(/return C\.median\(v\)/.test(HTML), '권역 기준선은 참 중앙값(C.median)');
ok(HTML.includes("var NM=['1점대','2점대','3점대','4점대']") && HTML.includes('for(i=0;i<4;i++)seg'), '막대 칸 4개(눈금과 같은 자)');
ok(!/prev!=='custom'/.test(HTML), '시나리오 바꿔도 직접 입력값 유지');
ok((HTML.match(/staleOut\(\)/g) || []).length >= 5, '입력 · 조건 바뀌면 이전 결과 지움');
ok(HTML.includes('이 대학 같은 전형 일반 학과 가운데 값') && HTML.includes('일반 학과와 비교할 자료 없음 · 확인 필요') && HTML.includes('계약학과'), '고라인 학과 안내(실제 자료 · 없으면 확인 필요)');
ok(HTML.includes('여러 대학이 섞인 값'), '조건 전체 가운데 값은 여러 대학이 섞인 값이라고 밝힘');
ok(!HTML.includes('100-barPct') && HTML.includes('Math.max(0,Math.min(100,barPct))'), '위치 막대는 상위 0%에서 내 자리까지 채움');
ok(HTML.includes('C.compareLines(g,L)') && !/C\.h100\(g\)<=C\.h100\(L\[i\]\.g\)/.test(HTML), '기준선 비교는 같으면 「같은 자리」');
ok(HTML.includes("C.inGroup(r,'건동홍숙')") && HTML.includes("C.inGroup(r,'광명상가')") && !HTML.includes('가천대 등 경기 주요대'), '묶음 이름 건동홍숙 · 광명상가 표시');
ok(/return card&&\(FORM\.sending\|\|FORM\.sent/.test(HTML) && HTML.includes('if(card)o.appendChild(card)') && HTML.includes("if(card)$('gfSlot').replaceWith(card)"), '결과 칸을 바꿔도 보내는 중 · 접수 완료 · 입력 중 신청 카드 유지');
ok(!/(\$\('out'\)|\bout|\bo)\.innerHTML=(?!h\+actHtml)/.test(HTML.replace("o.innerHTML=html;", '')), '결과 칸 교체는 setOut 한 곳(최종 결과 그리기 빼고)');
ok(HTML.includes("if(gs&&!FORM.sending&&!FORM.sent)gs.value=(g==='고3'?'고3·N수':g)"), '학년을 다시 고르면 열어 둔 신청 폼 학년도 맞춤');
ok(HTML.includes("GM[r[0]+'|'+r[6]]"), '의약·보건 비교값은 같은 대학 · 같은 전형 이름');
ok(HTML.includes("function fAvg(cur,rest){return C.finalAvg(cur,doneN(),leftW(),rest)}") && HTML.includes("return C.customAvg(cur,doneN(),sems);") && HTML.includes("rows=a.querySelectorAll('.trow input[type=number]')") && HTML.includes("return !isNaN(v)&&v>=1&&v<=5}).length") && HTML.includes("return n||DONE[grade].length;"), '졸업 평균의 지난 학기 수는 채운 학기만(Codex 12/9 merge R2-1)');
/* 고2 · 지난 한 학기만 3.00, 남은 한 학기 1.00(무게 1) → 2.00(빈 지난 학기를 3.00 으로 채우면 2.50) */
eq(Math.round(C.customAvg(3.00, 1, [{ avg: 1.00, w: 1 }]) * 100), 200, '부분 입력 같은 무게 평균 2.00');
ok(HTML.includes("var warn=C.rowGap(r,gaps,GAPREF||{});"), '특목·자사 강세 칩은 행마다 판단(자격 전형 행 · 차이 작은 종합 행 제외)');
/* 행마다 칩(Codex 12/8 후속 과제): 같은 학과 일반 종합 A 2.10 · B 2.90, 교과 3.00 → A 에만 칩 */
{ const rows = [
    ['가대', '', '', '', '가학과', '학생부교과', '교과', '-', 3.00, null, null],
    ['가대', '', '', '', '가학과', '학생부종합', '종합A', '-', 2.10, null, null],
    ['가대', '', '', '', '가학과', '학생부종합', '종합B', '-', 2.90, null, null],
    ['가대', '', '', '', '가학과', '학생부종합', '농어촌학생', '-', 1.50, null, null]];
  const K = C.gapKeys(rows), REF = C.gapRef(rows);
  ok(C.rowGap(rows[1], K, REF), '차이 0.90 종합 A 에 칩');
  ok(!C.rowGap(rows[2], K, REF), '차이 0.10 종합 B 에는 칩 없음');
  ok(!C.rowGap(rows[3], K, REF), '자격 전형 행에는 칩 없음');
  ok(!C.rowGap(rows[0], K, REF), '교과 행에는 칩 없음');
  let n = 0; DATA.forEach(r => { if (C.rowGap(r, C.gapKeys(DATA), C.gapRef(DATA))) { n++; const e = C.effCut(r), g = C.gapRef(DATA)[r[0] + '|' + r[4]];
    ok(r[5] === '학생부종합' && !C.isSpecial(r) && Math.round(g * 100) - Math.round(e.cut * 100) >= 80, '실제 자료 칩 행 조건 ' + r[0] + ' ' + r[4] + ' ' + r[6]); } });
  ok(n > 0, '실제 자료에 칩 행이 있음(' + n + ')'); }
ok(HTML.includes('FORM.sending=false;FORM.sent=true;') && HTML.includes("var box2=$('gfBox'),ok2=$('gfOk')"), '접수 완료는 지금 화면의 폼에 표시');
ok(!HTML.includes('가려져 있습니다'), '접근 차단처럼 보이는 「가려져 있습니다」 표현 없음');
ok(HTML.includes("[['고1','고1'],['고2','고2'],['고3·N수','고3']]"), '학년 옵션: 값 고3·N수 · 보이는 글 고3');

/* 공개 페이지 문구 기준: 한자(CJK 통합 한자 · 호환 한자) 0자, AI 말투 「자리」 · 「합니다」 0건 */
{ const han = (HTML.match(/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g) || []).length, jr = (HTML.match(/자리/g) || []).length, hm = (HTML.match(/합니다/g) || []).length;
  eq(han, 0, '한자 0자'); eq(jr, 0, '「자리」 0건'); eq(hm, 0, '「합니다」 0건');
  console.log(`공개 문구: 한자 ${han}자 · 「자리」 ${jr}건 · 「합니다」 ${hm}건`); }
console.log(`대조 조합 ${combos}개 · 통과 ${pass}건 / 실패 ${fail}건`);
if (fail) { const grp = {}; allFails.forEach(m => { const k = m.split(/[ (]/)[0]; grp[k] = (grp[k] || 0) + 1; });
  Object.keys(grp).forEach(k => console.log(`  실패 묶음 ${k}: ${grp[k]}건`)); fails.forEach(m => console.log('  실패: ' + m)); process.exit(1); }
