import type { Game, Side } from '../src/core/types'
import { ip } from '../src/core/stats'
/** 크롤링 설계 문서의 항목으로 지어낸 박스스코어. 진짜 jbsa 마크업이 아니다. */
export function boxHtml(g: Game, state = '경기완료') {
  const S: Side[] = ['away', 'home'], n = Math.max(g.innings.home.length, g.innings.away.length)
  const row = (c: (string | number)[], t = 'td') => `<tr>${c.map(x => `<${t}>${x}</${t}>`).join('')}</tr>`
  const nums = Array.from({ length: n }, (_, i) => i + 1)
  const inn = (b: Game['bat']['home'][number]) => nums.map(i => (b.plays ?? []).filter(p => p.startsWith(`${i}회`)).map(p => p.split(' ')[1]).join(','))
  return `<div class="state">${state}</div><table>${row(['팀', ...nums, 'R', 'H'], 'th')}${S.map(s => row([g[s], ...nums.map((_, i) => g.innings[s][i] ?? '-'), g.score[s], g.bat[s].reduce((a, b) => a + b.h, 0)])).join('')}</table>`
    + S.map(s => `<table>${row(['타순', '선수명', '포지션', ...nums.map(i => i + '회'), '타석', '타수', '안타', '타점', '득점', '도루', '타율'], 'th')}${g.bat[s].map(b => row([b.order, `${b.name}(${b.no})`, b.pos, ...inn(b), b.pa, b.ab, b.h, b.rbi, b.r, b.sb, '0.000'])).join('')}${row(['', '합계', '', ...nums.map(() => ''), '', '', '', '', '', '', ''])}</table>`).join('')
    + S.map(s => `<table>${row(['구분', '선수명', '결과', '이닝', '상대타자', '투구수', '피안타', '홈런', '4사구', '삼진', '실점', '자책', '평균자책점'], 'th')}${g.pit[s].map(p => row([p.role, `${p.name}(${p.no})`, p.dec || '-', ip(p.outs), p.bf, p.np, p.h, p.hr, p.bb, p.so, p.r, p.er, '0.00'])).join('')}</table>`).join('')
}
