# -*- coding: utf-8 -*-
"""hs12 실제 화면 대조 — 로컬 서버로 hs12/index.html 을 크롬에서 열고, hs12_indep.py 가 만든 사례를
화면에 그대로 입력해(학년 · 탭 · 과목 · 시나리오 · 조건 → 「지원 라인 보기」) 그려진 안정 · 적정 · 도전 목록과 순서를
파이썬 독립 계산(hs12_indep.py)과 대조한다. 콘솔 오류 · 375px 가로 넘침도 센다.
사용: python -X utf8 _tests/hs12_dom.py   (먼저 hs12_indep.py all 을 돌려 임시 폴더에 cases.json 이 있어야 한다)
결과물은 쓰지 않는다. 띄운 서버는 끝날 때 끈다.
"""
import hashlib, json, os, socket, subprocess, sys, tempfile, time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hs12_indep as IND  # noqa: E402

ROOT = IND.ROOT
HARNESS = r"""async (c) => {
  window.scrollTo=function(){};Element.prototype.scrollIntoView=function(){};
  const $=id=>document.getElementById(id);
  const setv=(el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}))};
  const fillSem=(el,items)=>{
    const nums=[...el.querySelectorAll('input[type=number]')].filter(x=>!x.classList.contains('qv'));
    if(el.querySelector('.esel')){
      for(let k=0;k<3;k++)setv(nums[k],items[k][0]);
      const el2=items.slice(3),box=el.querySelector('.ebox');
      while(box.querySelectorAll('.erow').length<el2.length)box.querySelector('.eadd').click();
      const rows=[...box.querySelectorAll('.erow')];
      el2.forEach((it,j)=>{const s=rows[j].querySelector('select');s.value=it[2];s.dispatchEvent(new Event('change',{bubbles:true}));setv(rows[j].querySelector('input'),it[0])});
    }else items.forEach((it,k)=>setv(nums[k],it[0]));
  };
  if($('app').style.display==='block')$('back').click();
  $({'고1':'p1','고2':'p2','고3':'p3'}[c.grade]).click();
  [...$('tabs').querySelectorAll('button')].find(b=>b.dataset.m===(c.mode==='simple'?'simple':'subj')).click();
  const a=$('inputArea');
  if(c.mode==='simple'){const ins=[...a.querySelectorAll('input[type=number]')].filter(x=>!x.classList.contains('qv'));c.simple.forEach((v,k)=>setv(ins[k],v))}
  else [...a.querySelectorAll('.tgrp[data-sem]')].forEach((el,k)=>fillSem(el,c.subj[k]));
  const sb=$('scen').querySelector('button[data-k="'+c.scen+'"]');if(sb)sb.click();
  if(c.scen==='custom')[...$('cusArea').querySelectorAll('.tgrp[data-sem]')].forEach((el,k)=>fillSem(el,c.custom[k]));
  $('tr').value=c.f.tr;$('rg').value=c.f.rg;$('ty').value=c.f.ty;$('spc').checked=c.f.spc;
  $('go').click();
  for(let t=0;t<200&&!$('out').querySelector('.rhead,.empty:not(.stale)');t++)await new Promise(r=>setTimeout(r,50));
  const rh=$('out').querySelector('.rhead');
  const g=rh?((rh.textContent.match(/졸업 시 예상 평균 ([0-9.]+)등급/)||[])[1]||null):null;
  const s={};
  for(const k of ['safe','fit','try']){
    const sec=[...$('out').querySelectorAll('.sec')].find(x=>x.querySelector('.dot.'+k));
    s[k]=sec?[...sec.querySelectorAll('.row')].map(r=>r.querySelector('.u').firstChild.textContent+'|'+r.querySelector('.m').textContent):[];
  }
  return {g,s};
}"""


def free_port():
    with socket.socket() as so:
        so.bind(('127.0.0.1', 0)); return so.getsockname()[1]


def main():
    from playwright.sync_api import sync_playwright
    IND.gen()
    data = json.load(open(IND.DATA, encoding='utf-8'))
    cases = json.load(open(os.path.join(IND.HERE, 'cases.json'), encoding='utf-8'))
    port = free_port()
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1', '--directory', ROOT],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ok = bad = 0; errs = []
    try:
        time.sleep(1.0)
        with sync_playwright() as p:
            b = p.chromium.launch(channel='chrome')
            pg = b.new_page(viewport={'width': 375, 'height': 812})
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'favicon' not in m.text and '404' not in m.text else None)
            pg.goto(f'http://127.0.0.1:{port}/hs12/?from=home', wait_until='networkidle')
            for c in cases:
                items = [[(it[0], it[1]) for it in s] for s in c.get('subj', [])]
                c2 = dict(c, subj=items, custom=[[(it[0], it[1]) for it in s] for s in c['custom']])
                g100, sc, res = IND.classify_all(data, c2)
                got = pg.evaluate(HARNESS, c)
                same = got['g'] == f'{g100 / 100:.2f}' and all(
                    {'n': len(got['s'][k]), 'h': hashlib.sha256('\n'.join(got['s'][k]).encode('utf-8')).hexdigest()[:16]} == res[k]
                    for k in res)
                if same: ok += 1
                else:
                    bad += 1
                    print('다름', c['i'], '화면', got['g'], {k: len(v) for k, v in got['s'].items()}, '파이썬', g100, {k: v['n'] for k, v in res.items()})
            over = pg.evaluate('()=>document.documentElement.scrollWidth-document.documentElement.clientWidth')
            b.close()
    finally:
        srv.terminate()
        try: srv.wait(5)
        except Exception: srv.kill()
    print(f'화면 대조 {ok + bad}건 중 일치 {ok}건 · 다름 {bad}건 · 콘솔 오류 {len(errs)}건 · 375px 가로 넘침 {over}px')
    for e in errs[:5]: print('  오류:', e[:200])
    return 1 if (bad or errs or over > 0) else 0


if __name__ == '__main__':
    sys.exit(main())
