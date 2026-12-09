/* hs12 계산 모듈 — 화면 코드(index.html)와 시험(_tests/hs12_calc.test.js)이 같이 쓴다.
   화면 없이도 돌아가는 순수 함수만 둔다. 값은 모두 "1/100 등급" 정수로 비교한다.
   2026-12-08 적대적 점검 때 고친 것:
   ① 표시(toFixed)와 판정(Math.round(g*100))이 서로 다르게 반올림되던 것 → h100 하나로 통일
   ② 최근 1년 컷이 앞 해보다 0.5 이상 나쁜 '펑크'가 안정으로 뜨던 것 → 3개년 가운데 값으로 판정
   ③ 농어촌 · 기회균형 · 지역인재 같은 자격 전형이 일반 학생 결과에 섞이던 것 → 기본 제외
   ④ 학년 인원이 10의 배수가 아니면 등급표 인원이 겹치던 것
   ⑤ 정수 등급 바로 뒤(예 2.01)에서 '이미 최상위'로 뜨던 것
   같은 날 저녁 독립 대조(_tests/hs12_indep.py)에서 더 고친 것:
   ⑥ 계열 「통합·공통」을 골라도 계열이 '공통'인 행(가톨릭대 특수교육과 2개)이 빠지던 것
   ⑦ 「특목·자사 강세」 칩이 펑크 의심 컷 · 자격 전형 컷으로 계산돼 일반 학과에 잘못 붙던 것(66개 학과 → 20개) */
(function (root, factory) {
  var m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else root.HS12 = m;
})(this, function () {
  'use strict';

  /* 평균등급 → 상위 백분위 실측표. P(평균등급 <= g) x 100, g = 1.0 + 0.1*i
     2025학년도 고1 전 과목 전수분석(경기진학지도협의회 63개교 16,110명 · 부산 88개교 14,331명).
     3.1~3.9 / 4.1~4.9 는 실측점에 고정한 모형 보간(오차 +-2.5%p). 일반고 기준. */
  var PCT = [1.2, 2.3, 3.3, 4.6, 6.0, 7.6, 9.4, 11.4, 13.6, 15.9,
    18.3, 20.9, 23.7, 26.6, 29.7, 33.0, 36.5, 40.2, 44.0, 47.9,
    51.9, 55.8, 59.7, 63.5, 67.1, 70.6, 73.9, 77.1, 80.0, 82.7,
    85.1, 87.1, 89.0, 90.6, 92.1, 93.5, 94.8, 95.9, 97.1, 98.2,
    100.0];

  /* 1/100 등급 정수. 수학적 값 기준 0.5 올림(2.425 → 243). 이진 소수 오차(2.4249999…)를 1e-9 로 흡수.
     평균은 분모가 수백 이하인 유리수라 진짜 값이 .5 경계에서 1e-9 안쪽에 있을 수 없다. */
  function h100(x) { return Math.round(x * 100 + 1e-9) }
  function r2(x) { return h100(x) / 100 }
  function fmt(x) { return r2(x).toFixed(2) }

  function pctOf(g) {
    var x = Math.min(5, Math.max(1, r2(g))), t = (h100(x) - 100) / 10;
    var i = Math.min(PCT.length - 2, Math.floor(t + 1e-9));
    return PCT[i] + (t - i) * (PCT[i + 1] - PCT[i]);
  }
  /* 상위 p% 커트라인의 평균등급. 상위 10% => 1.63 */
  function gradeAtPct(p) {
    if (p <= PCT[0]) return 1.0;
    for (var i = 0; i < PCT.length - 1; i++)
      if (p <= PCT[i + 1]) return 1 + (i + (p - PCT[i]) / (PCT[i + 1] - PCT[i])) * 0.1;
    return 5.0;
  }
  /* 오차 폭(+-%p). 실측 구간은 좁고 보간 구간은 넓다 */
  function bandOf(g) {
    var x = Math.min(5, Math.max(1, r2(g))), c;
    if (x <= 2) c = 1.0; else if (x <= 3) c = 1.0 + 0.5 * (x - 2);
    else if (x <= 4) c = 1.5 + 1.0 * (x - 3); else c = 2.5;
    return Math.min(c, Math.max(0.3, 0.25 * pctOf(x)));
  }
  /* 반올림(0.5 올림)도 같은 이유로 오차를 흡수한다 */
  function roundE(x) { return Math.floor(x + 0.5 + 1e-7) }
  function rankOf(g, N) { return Math.max(1, Math.min(N, roundE(pctOf(g) / 100 * N))) }
  /* 올림. 수학적으로 정수인 값이 이진 소수 오차로 13.000000000000002 가 되어 14 로 올라가는 것을 막는다
     (백분위 · 오차 폭은 1/4000 %p 단위라 진짜 값이 정수 위 1e-7 안쪽에 있을 수 없다) */
  function ceilE(x) { return Math.ceil(x - 1e-7) }
  function rankRange(g, N) {
    var gh = h100(g), p = pctOf(g), b = bandOf(g), tie = '';
    var lo = Math.min(N, Math.max(1, ceilE((p - b) / 100 * N)));
    var hi = Math.min(N, Math.max(lo, ceilE((p + b) / 100 * N)));
    if (gh <= 100) { lo = 1; hi = Math.max(1, roundE(PCT[0] / 100 * N)); tie = 'top'; }
    else if (gh >= 500) { lo = Math.min(N, roundE(PCT[39] / 100 * N) + 1); hi = N; tie = 'bottom'; }
    return { lo: lo, hi: hi, p: p, tie: tie };
  }
  function rankText(g, N) {
    var r = rankRange(g, N);
    return r.lo === r.hi ? ('약 ' + r.lo + '등') : (r.lo + '~' + r.hi + '등');
  }
  function posOf(g) {
    var gh = h100(g), f = gh % 100;
    if (f === 0 || gh >= 500) return '';
    return f < 34 ? '초반' : (f < 67 ? '중반' : '후반');
  }
  /* 바로 윗 정수 등급까지 몇 명을 앞서야 하는가. 2.80→2.00 / 2.00→1.00 / 2.01→2.00 */
  function needUp(g, N) {
    var gh = h100(g);
    if (gh <= 100) return { n: 0, to: 1, tgtRank: rankOf(1, N), top: true };
    var t = gh % 100 === 0 ? gh / 100 - 1 : Math.floor(gh / 100);
    t = Math.max(1, t);
    var tr = rankOf(t, N);
    /* 학년 인원이 적으면 등수가 같게 반올림될 수 있다. 그래도 위로 가려면 최소 1명은 앞서야 한다. */
    return { n: Math.max(1, rankOf(g, N) - tr), to: t, tgtRank: tr, top: false };
  }

  /* 과목 하나의 등급 비율표(5등급제 10·24·32·24·10%). 끝 인원은 반올림, 다음 등급은 바로 다음 등수부터 */
  function gradeTable(N) {
    var CUT = [10, 34, 66, 90, 100], PCTV = [10, 24, 32, 24, 10], out = [], prevHi = 0;
    for (var i = 0; i < 5; i++) {
      var hi = i === 4 ? N : Math.round(CUT[i] * N / 100);
      var lo = prevHi + 1;
      out.push({ grade: i + 1, share: PCTV[i], cum: CUT[i], lo: lo, hi: hi, empty: lo > hi });
      prevHi = Math.max(prevHi, hi);
    }
    return out;
  }

  /* 학점 가중 평균. items = [{v, c}] — v 가 1~5 밖이거나 숫자가 아니면 뺀다 */
  function weightedAvg(items) {
    var s = 0, n = 0;
    items.forEach(function (it) {
      var v = typeof it.v === 'number' ? it.v : parseFloat(it.v);
      if (isNaN(v) || v < 1 || v > 5) return;
      var c = parseFloat(it.c); if (!(c > 0)) c = 4;
      s += v * c; n += c;
    });
    return n ? s / n : null;
  }
  /* 졸업 시 평균: 지난 학기(각 1) + 남은 학기(학기 무게 w) 를 같은 값 rest 로 */
  function finalAvg(cur, nDone, left, rest) {
    var s = cur * nDone, w = nDone;
    left.forEach(function (x) { s += rest * x; w += x });
    return s / w;
  }
  /* 지난 학기 평균: 학기마다 학점 가중 평균을 낸 뒤 학기끼리는 같은 무게(학기별 입력 · 졸업 평균 모형과 같은 기준).
     과목이 많은 학기가 더 크게 들어가지 않게 한다. 빈 학기는 뺀다. */
  function semMean(avgs) {
    var v = avgs.filter(function (x) { return x != null && !isNaN(x) });
    return v.length ? v.reduce(function (s, x) { return s + x }, 0) / v.length : null;
  }
  /* 직접 입력: 학기마다 따로 평균을 내고(빈 학기는 뺀다) 학기 무게로 합친다 */
  function customAvg(cur, nDone, sems) {
    var s = cur * nDone, w = nDone, any = false;
    sems.forEach(function (x) {
      if (x.avg == null || isNaN(x.avg)) return;
      any = true; s += x.avg * x.w; w += x.w;
    });
    return any ? s / w : null;
  }

  /* 자격이 따로 필요한 전형(정원외 · 사회통합 · 지역 출신). 일반 학생 결과에서는 뺀다.
     '지역균형'(학교장 추천, 누구나 지원)은 여기에 넣지 않는다. */
  var SPECIAL = /지역인재|지역학생|지역전형|지역교과|지역종합|지역혁신|지역의료|지역기회|지역사회적배려|농어촌|기회균형|기회균등|교육기회|기초생활|기초차상위|차상위|수급|고른기회|배려|사회통합|사회기여|이웃사랑|특성화|특수교육|장애|보훈|저소득|서해5도|만학도|재직|다문화|탈북|한부모|조기취업/;
  function isSpecial(r) { return SPECIAL.test(String(r[6] || '')) }

  /* 같은 대학이라도 일반 학과보다 라인이 높은 의약 · 보건 · 간호 계열(학과 이름 기준).
     판정은 원래 학과별 컷으로 하므로 숫자는 바꾸지 않고, 화면에서 따로 표시 · 안내한다.
     계약학과는 자료의 학과 이름으로 구분되지 않아 안내만 한다(확인 필요). */
  var HIGHLINE = /의예|의학과|치의|한의|약학|약과학|수의|간호|물리치료|작업치료|임상병리|방사선|치위생|응급구조|언어치료/;
  function isHighLine(r) { return HIGHLINE.test(String(r[4] || '')) }
  function median(v) {
    if (!v.length) return null;
    var a = v.slice().sort(function (x, y) { return x - y }), m = Math.floor(a.length / 2);
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  }

  /* 판정에 쓰는 컷. r[8] 최근 · r[9] 직전 · r[10] 3년 전.
     최근 컷이 앞 해(들) 평균보다 0.50 이상 나쁘면 '펑크 의심' — 그해만 미달이 난 것일 수 있어
     3개년 가운데 값(앞 해가 하나뿐이면 그 값)으로 판정한다. */
  function effCut(r) {
    var a = r[8], b = r[9], c = r[10];
    if (a == null) {
      var v = b != null ? b : c;
      return v == null ? null : { cut: v, latest: null, punk: false };
    }
    var prior = [b, c].filter(function (x) { return x != null });
    if (prior.length) {
      var ph = prior.reduce(function (s, x) { return s + h100(x) }, 0) / prior.length;
      if (h100(a) - ph >= 50) {
        var use = prior.length === 2 ? [a, b, c].sort(function (x, y) { return x - y })[1] : prior[0];
        return { cut: use, latest: a, punk: true };
      }
    }
    return { cut: a, latest: a, punk: false };
  }

  /* 대학 묶음(원장님 기준 이름). 대학 이름이 정확히 같은 행만 — 분교 · 제2캠퍼스(글로컬 · WISE · 세종 · 천안)는 이름이 달라 빠진다. */
  var GROUPS = {
    '건동홍숙': ['건국대학교', '동국대학교', '홍익대학교', '숙명여자대학교'],
    '광명상가': ['광운대학교', '명지대학교', '상명대학교', '가천대학교']
  };
  function inGroup(r, name) { var g = GROUPS[name]; return !!g && g.indexOf(r[0]) >= 0 }

  /* 같은 대학 · 같은 전형(전형 이름까지 같음)의 일반 학과(의약 · 보건 계열과 자격 전형 제외) 컷 가운데 값.
     의약 · 보건 학과 칩에 '이 대학 일반 학과는 이 정도'를 실제 자료로 붙이는 데 쓴다. 자료가 없으면 키가 없다. */
  function generalMedians(data) {
    var b = {}, out = {}, k, i, r, e;
    for (i = 0; i < data.length; i++) {
      r = data[i];
      if (isHighLine(r) || isSpecial(r)) continue;
      e = effCut(r); if (!e) continue;
      k = r[0] + '|' + r[6]; (b[k] = b[k] || []).push(e.cut);
    }
    for (k in b) if (Object.prototype.hasOwnProperty.call(b, k)) out[k] = median(b[k]);
    return out;
  }

  /* 내 등급과 기준선 비교 — 숫자가 작을수록 좋은 등급. 같으면(1/100 단위) '같음'으로 따로 둔다. */
  function compareLines(g, lines) {
    var gh = h100(g), above = [], same = [], i, lh;
    for (i = 0; i < lines.length; i++) {
      lh = h100(lines[i].g);
      if (gh < lh) above.push(lines[i].t); else if (gh === lh) same.push(lines[i].t);
    }
    return { above: above, same: same };
  }

  /* 판정: d = 컷 - 내 등급 (1/100 등급). 안정 d>=+16 · 적정 -11~+15 · 도전 -44~-12 */
  function classify(cut, g) {
    if (cut == null) return null;
    var d = h100(cut) - h100(g);
    if (d >= 16) return 'safe';
    if (d >= -11) return 'fit';
    if (d >= -44) return 'try';
    return null;
  }

  /* 등급 막대: 1.00~5.00 을 0~100% 로. 칸은 1점대 · 2점대 · 3점대 · 4점대 네 개(각 25%) — 눈금과 칸이 같은 자를 쓴다 */
  function barX(g) { return Math.max(0, Math.min(100, (r2(g) - 1) / 4 * 100)) }
  function barSeg(g) { return Math.min(4, Math.floor(r2(g) + 1e-9)) }

  var METRO = ['서울', '경기', '인천'];
  function regionOK(r, rg) {
    if (!rg) return true;
    if (rg === '__A') return METRO.indexOf(r[1]) >= 0;
    if (rg === '__B') return METRO.indexOf(r[1]) < 0;
    return r[1] === rg;
  }
  /* 조회 대상 행: 계열 · 지역 · 전형 유형 + 컷 있음 + (기본) 자격 전형 제외 */
  function filterRows(data, f) {
    return data.filter(function (r) {
      return (!f.tr || r[3] === f.tr || (f.tr === '통합' && r[3] === '공통')) && regionOK(r, f.rg) && (!f.ty || r[5] === f.ty) &&
        (f.special || !isSpecial(r)) && effCut(r) != null;
    });
  }

  /* 학생부종합 컷이 같은 학과 교과 컷보다 0.80 이상 낮은 곳(특목 · 자사 지원자가 많이 붙는 전형).
     판정과 같은 기준으로 — 자격 전형은 빼고, 컷은 effCut(펑크 의심이면 3개년 가운데 값). 키 = 대학|학과 */
  function gapKeys(data) {
    var m = {}, out = {};
    data.forEach(function (r) {
      if ((r[5] !== '학생부교과' && r[5] !== '학생부종합') || isSpecial(r)) return;
      var e = effCut(r); if (!e) return;
      var k = r[0] + '|' + r[4], t = m[k] || (m[k] = {});
      if (t[r[5]] == null || h100(e.cut) < h100(t[r[5]])) t[r[5]] = e.cut;
    });
    Object.keys(m).forEach(function (k) {
      var v = m[k];
      if (v['학생부교과'] != null && v['학생부종합'] != null && h100(v['학생부교과']) - h100(v['학생부종합']) >= 80) out[k] = true;
    });
    return out;
  }

  /* 행마다 칩 판단(Codex 12/8 후속 과제): 학과 키 → 그 학과 일반 교과 컷(가장 낮은 값). 종합 행은 자기 컷과 이 값의 차이가 0.80 이상일 때만 칩 */
  function gapRef(data) {
    var out = {};
    data.forEach(function (r) {
      if (r[5] !== '학생부교과' || isSpecial(r)) return;
      var e = effCut(r); if (!e) return;
      var k = r[0] + '|' + r[4];
      if (out[k] == null || h100(e.cut) < h100(out[k])) out[k] = e.cut;
    });
    return out;
  }
  function rowGap(r, keys, ref) {
    if (r[5] !== '학생부종합' || isSpecial(r)) return false;
    var k = r[0] + '|' + r[4], e = effCut(r);
    return !!(keys[k] && e && ref[k] != null && h100(ref[k]) - h100(e.cut) >= 80);
  }

  return {
    gapKeys: gapKeys, gapRef: gapRef, rowGap: rowGap,
    PCT: PCT, h100: h100, r2: r2, fmt: fmt, pctOf: pctOf, gradeAtPct: gradeAtPct, bandOf: bandOf,
    rankOf: rankOf, rankRange: rankRange, rankText: rankText, posOf: posOf, needUp: needUp,
    gradeTable: gradeTable, weightedAvg: weightedAvg, semMean: semMean, finalAvg: finalAvg, customAvg: customAvg,
    SPECIAL: SPECIAL, isSpecial: isSpecial, HIGHLINE: HIGHLINE, isHighLine: isHighLine, median: median, effCut: effCut, classify: classify,
    regionOK: regionOK, filterRows: filterRows, barX: barX, barSeg: barSeg,
    GROUPS: GROUPS, inGroup: inGroup, generalMedians: generalMedians, compareLines: compareLines
  };
});
