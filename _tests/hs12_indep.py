# -*- coding: utf-8 -*-
"""hs12 독립 대조 — 화면 코드(calc.js · index.html)를 쓰지 않고, 메모의 규칙을 파이썬 분수로 다시 계산한다.
사용: python -X utf8 _tests/hs12_indep.py all   → 사례 만들기 → hs12_pipeline.js(화면 순서) → 대조, 끝에 한 줄
      python -X utf8 _tests/hs12_indep.py gen   → 사례만(임시 폴더 cases.json)
결과물은 저장소 밖 임시 폴더(%TEMP%/hs12_indep)에 쓴다.
"""
import json, random, re, sys, hashlib, os, subprocess, tempfile
from fractions import Fraction as Fr

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data_5g.json')
HERE = os.path.join(tempfile.gettempdir(), 'hs12_indep')
os.makedirs(HERE, exist_ok=True)

# 학년별 지난 학기 · 남은 학기 무게(메모 5: 3-1 은 0.5)
DONE = {'고1': ['고1-1'], '고2': ['고1-1', '고1-2', '고2-1'], '고3': ['고1-1', '고1-2', '고2-1', '고2-2']}
LEFT = {'고1': [('고1-2', Fr(1)), ('고2-1', Fr(1)), ('고2-2', Fr(1)), ('고3-1', Fr(1, 2))],
        '고2': [('고2-2', Fr(1)), ('고3-1', Fr(1, 2))], '고3': [('고3-1', Fr(1, 2))]}
# 선택 과목 학점(일반선택 4 · 진로선택 3) — 2022 개정 편제
ELEC = {'세계시민과 지리': 4, '세계사': 4, '사회와 문화': 4, '현대사회와 윤리': 4,
        '한국지리 탐구': 3, '도시의 미래 탐구': 3, '정치': 3, '법과 사회': 3, '경제': 3, '윤리와 사상': 3,
        '물리학': 4, '화학': 4, '생명과학': 4, '지구과학': 4,
        '역학과 에너지': 3, '물질과 에너지': 3, '화학 반응의 세계': 3, '생물의 유전': 3, '행성우주과학': 3,
        '__etc': 3}

# 자격 전형(메모 2) — 전형 이름 476개를 눈으로 보고 정리한 독립 목록
SPECIAL = re.compile(
    r'농어촌|기초생활|기초수급|기초차상위|차상위|수급|고른기회|기회균형|기회균등|교육기회|'
    r'지역인재|지역학생|지역의료|지역혁신|지역기회|지역사회적배려|^지역전형$|^지역교과전형$|^지역종합전형$|'
    r'특성화|특수교육|장애|보훈|서해5도|만학도|재직|다문화|탈북|한부모|사회통합|사회기여|배려|이웃사랑|저소득|조기취업')
METRO = {'서울', '경기', '인천'}


def h100(x: Fr) -> int:
    """1/100 등급, 0.5 올림(메모 3: JS Math.round 와 같은 쪽)"""
    q = x * 100
    f = q.numerator // q.denominator
    return f + 1 if (q - f) * 2 >= 1 else f


def fr(v):
    return Fr(str(v))


def eff_cut(r):
    a, b, c = r[8], r[9], r[10]
    if a is None:
        v = b if b is not None else c
        return None if v is None else (fr(v), False)
    prior = [fr(x) for x in (b, c) if x is not None]
    if prior and fr(a) - sum(prior) / len(prior) >= Fr(1, 2):   # 메모 1: 앞 해 평균보다 0.5 이상 나쁨 = 펑크
        use = sorted([fr(a)] + prior)[1] if len(prior) == 2 else prior[0]
        return use, True
    return fr(a), False


def judge(cut100, g100):
    d = cut100 - g100
    if d >= 16: return 'safe'
    if -11 <= d <= 15: return 'fit'
    if -44 <= d <= -12: return 'try'
    return None


def sem_avg(items):
    s = sum(Fr(str(v)) * c for v, c in items); n = sum(c for _, c in items)
    return s / n if n else None


def final(cur, n_done, left, rest):
    w = Fr(n_done) + sum(x for _, x in left)
    return (cur * n_done + rest * sum(x for _, x in left)) / w


def target(case):
    g = case['grade']
    if case['mode'] == 'simple':
        vals = [fr(v) for v in case['simple']]
        cur = sum(vals) / len(vals)
    else:
        avgs = [sem_avg(s) for s in case['subj']]
        avgs = [a for a in avgs if a is not None]
        cur = sum(avgs) / len(avgs)
    nd, left = len(DONE[g]), LEFT[g]
    sc = case['scen']
    if sc == 'up1' and not h100(max(Fr(1), cur - 1)) < h100(cur): sc = 'keep'
    if sc == 'dn1' and not h100(min(Fr(5), cur + 1)) > h100(cur): sc = 'keep'
    if sc == 'keep': t = final(cur, nd, left, cur)
    elif sc == 'up1': t = final(cur, nd, left, max(Fr(1), cur - 1))
    elif sc == 'dn1': t = final(cur, nd, left, min(Fr(5), cur + 1))
    else:
        s, w = cur * nd, Fr(nd)
        for (code, wt), items in zip(left, case['custom']):
            a = sem_avg(items)
            if a is None: continue
            s += a * wt; w += wt
        t = s / w
    return t, sc


def rows_for(data, f):
    out = []
    for r in data:
        if f['tr'] and not (r[3] == f['tr'] or (f['tr'] == '통합' and r[3] == '공통')): continue
        rg = f['rg']
        if rg == '__A' and r[1] not in METRO: continue
        if rg == '__B' and r[1] in METRO: continue
        if rg and not rg.startswith('__') and r[1] != rg: continue
        if f['ty'] and r[5] != f['ty']: continue
        if not f['spc'] and SPECIAL.search(r[6] or ''): continue
        e = eff_cut(r)
        if e is None: continue
        out.append((r, e[0]))
    return out


def key(r):
    return f"{r[0]}|{r[4]} · {r[6]}"


def classify_all(data, case):
    t, sc = target(case)
    g100 = h100(t)
    secs = {'safe': [], 'fit': [], 'try': []}
    for r, cut in rows_for(data, case['f']):
        k = judge(h100(cut), g100)
        if k: secs[k].append((cut, key(r)))
    res = {}
    for k, v in secs.items():
        v.sort(key=lambda x: x[0])                 # 컷 오름차순, 같으면 자료 순서(안정 정렬)
        keys = [x[1] for x in v]
        res[k] = {'n': len(keys), 'h': hashlib.sha256('\n'.join(keys).encode('utf-8')).hexdigest()[:16]}
    return g100, sc, res


def gen(n=150, seed=20261208):
    rnd = random.Random(seed)
    cases = []
    regions = ['', '__A', '__B', '서울', '경기', '인천', '부산', '대구', '충남', '경북']
    for i in range(n):
        g = rnd.choice(['고1', '고2', '고3'])
        mode = rnd.choice(['simple', 'subj'])
        base = rnd.uniform(1.0, 4.6)
        def v1():  # 0.1 단위 과목 등급
            return round(min(5.0, max(1.0, base + rnd.uniform(-0.8, 0.8))), 1)
        def v2():  # 0.01 단위 학기 평균
            return round(min(5.0, max(1.0, base + rnd.uniform(-0.5, 0.5))), 2)
        def subj_sem(code):
            if code.startswith('고1-'):
                return [[v1(), 4] for _ in range(5)]
            items = [[v1(), 4] for _ in range(3)]
            for name in rnd.sample(list(ELEC), rnd.randint(1, 5)):
                items.append([v1(), ELEC[name], name])
            return items
        c = {'i': i, 'grade': g, 'mode': mode}
        if mode == 'simple':
            c['simple'] = [v2() for _ in DONE[g]]
        else:
            c['subj'] = [subj_sem(x) for x in DONE[g]]
        c['scen'] = rnd.choice(['keep', 'up1', 'dn1', 'custom'])
        c['custom'] = [subj_sem(code) for code, _ in LEFT[g]] if c['scen'] == 'custom' else []
        c['f'] = {'tr': rnd.choice(['', '인문', '자연', '예체능', '통합']), 'rg': rnd.choice(regions),
                  'ty': rnd.choice(['학생부교과', '학생부교과', '학생부종합', '논술', '']), 'spc': rnd.random() < 0.25}
        cases.append(c)
    # 경계 사례: 1.00 · 5.00 · 2.425 같은 반올림 경계
    extra = [('고2', [1.0, 1.0, 1.0]), ('고2', [5.0, 5.0, 5.0]), ('고3', [2.42, 2.43, 2.42, 2.43]),
             ('고2', [2.41, 2.42, 2.44]), ('고1', [1.99]), ('고1', [3.005])]
    for g, vals in extra:
        for sc in ['keep', 'up1', 'dn1']:
            cases.append({'i': len(cases), 'grade': g, 'mode': 'simple', 'simple': vals, 'scen': sc, 'custom': [],
                          'f': {'tr': '', 'rg': '', 'ty': '학생부교과', 'spc': False}})
    # subj 항목에서 학점 숫자는 파이썬 계산용, 이름은 화면 입력용 — 둘 다 넘긴다
    json.dump(cases, open(HERE + '/cases.json', 'w', encoding='utf-8'), ensure_ascii=False)
    print('사례', len(cases))


def check(path):
    data = json.load(open(DATA, encoding='utf-8'))
    cases = json.load(open(HERE + '/cases.json', encoding='utf-8'))
    got = {x['i']: x for x in json.load(open(path, encoding='utf-8'))}
    ok = bad = 0
    for c in cases:
        items = [[(it[0], it[1]) for it in s] for s in c.get('subj', [])]
        c2 = dict(c, subj=items, custom=[[(it[0], it[1]) for it in s] for s in c['custom']])
        g100, sc, res = classify_all(data, c2)
        b = got.get(c['i'])
        if b is None:
            bad += 1; print('화면 결과 없음', c['i']); continue
        same = (b['g'] == f'{g100 / 100:.2f}') and all(
            b['s'].get(k, {'n': 0, 'h': hashlib.sha256(b'').hexdigest()[:16]}) == res[k] for k in res)
        if same: ok += 1
        else:
            bad += 1
            print('다름', c['i'], c['grade'], c['mode'], sc, '파이썬', g100, {k: v['n'] for k, v in res.items()},
                  '화면', b['g'], {k: v['n'] for k, v in b['s'].items()})
    print(f'대조 {ok + bad}건 중 일치 {ok}건 · 다름 {bad}건')
    return bad


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'all'
    if cmd == 'gen':
        gen()
    elif cmd == 'check':
        sys.exit(1 if check(sys.argv[2]) else 0)
    else:
        gen()
        outp = os.path.join(HERE, 'pipeline.json')
        r = subprocess.run(['node', os.path.join(ROOT, '_tests', 'hs12_pipeline.js'), os.path.join(HERE, 'cases.json'), outp])
        if r.returncode:
            print('화면 순서 계산 실패'); sys.exit(1)
        sys.exit(1 if check(outp) else 0)
