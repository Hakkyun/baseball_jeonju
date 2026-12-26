import { useState, useSyncExternalStore, type ReactNode } from 'react'
import type { Team } from '../core/types'
import { batting, cmpGame, f2, f3, ip, otherSide, pitching, resultOf, sideOf, standings, type Standing } from '../core/stats'
import { MY_TEAM } from '../core/sample'
import { useStored } from './store'
import { dayRoutine, todayName, useRoutineDone } from './practice'
import { dayOf, daysTo, md, Res, useLeague, useTeam } from './bits'
import { MY_KEY, type Go, type Memo } from './screens'

const Q = '(max-width:899px)'
const mq = () => (typeof matchMedia === 'undefined' ? null : matchMedia(Q))
const watch = (f: () => void) => { const m = mq(); m?.addEventListener?.('change', f); return () => m?.removeEventListener?.('change', f) }
const now = () => mq()?.matches ?? false
export const useNarrow = () => useSyncExternalStore(watch, now, now)

const shade = (c: string) => '#' + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * 0.82).toString(16).padStart(2, '0')).join('')
/** 팀 방패. 오른쪽 반을 어둡게 하고 안쪽에 가는 테를 둔다. */
export function Crest({ team, size = 40, light }: { team: Team; size?: number; light?: boolean }) {
  const us = team.id === MY_TEAM, bg = light ? '#ffffff' : team.color, fg = us ? '#0F3A2D' : '#fff', two = team.short.length > 1
  return (
    <svg className="crest" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M16 1.500 29 5.200v11.600c0 7-5.400 11.200-13 13.900C8.400 28 3 23.800 3 16.800V5.200z" fill={bg} />
      <path d="M16 1.500 29 5.200v11.600c0 7-5.400 11.200-13 13.900z" fill={light ? '#E3EFEA' : shade(team.color)} />
      <path d="M16 4.100 26.700 7.100v9.700c0 5.500-4.200 9-10.700 11.400C9.500 25.800 5.300 22.300 5.300 16.800V7.100z" fill="none" stroke={fg} strokeOpacity=".5" strokeWidth=".9" />
      <text x="16" y={two ? 19.800 : 20.600} textAnchor="middle" fontSize={two ? 10.500 : 13} fontWeight="800" fill={fg}>{team.short}</text>
    </svg>
  )
}


/** 홈의 모든 줄은 이 모양 하나: 앞 그림, 제목과 덧말, 오른쪽 값 */
function Row({ lead, title, sub, value, onClick, cls = '' }: { lead?: ReactNode; title: string; sub?: string; value?: ReactNode; onClick?: () => void; cls?: string }) {
  return <li className={cls}><button className="prow" onClick={onClick}>{lead}<span className="ptx"><b>{title}</b>{sub && <small>{sub}</small>}</span>{value !== undefined && <span className="pv">{value}</span>}</button></li>
}
const Chev = ({ down }: { down?: boolean }) => <svg className="chev" viewBox="0 0 12 12" aria-hidden="true"><path d={down ? 'M2.500 4.500 6 8l3.500-3.500' : 'M4.500 2.500 8 6l-3.500 3.500'} fill="none" stroke="#8A918D" strokeWidth="1.500" strokeLinecap="round" strokeLinejoin="round" /></svg>
function Group({ title, act, onAct, children, cls = '' }: { title: string; act?: string; onAct?: () => void; children: ReactNode; cls?: string }) {
  return (
    <section className={'pg ' + cls}>
      <header><h2>{title}</h2>{act && <button className={act === '쓰기' ? 'write' : ''} onClick={onAct}>{act}{act === '전체' && <Chev />}</button>}</header>
      {children}
    </section>
  )
}
const wld = (s: Standing) => `${s.w}승 ${s.l}패` + (s.d ? ` ${s.d}무` : '')
const place = (s: Standing) => (s.g ? `${s.rank}위` : '경기 전')

const X = () => <svg viewBox="0 0 12 12" aria-hidden="true"><path d="m3 3 6 6M9 3 3 9" stroke="currentColor" strokeWidth="1.300" strokeLinecap="round" /></svg>
/** 늘 한 줄. 누르면 그 자리에서 모두 펼쳐지고, 지우기는 펼친 뒤에만 보인다. */
function Notice() {
  const [all, setAll] = useStored<Memo[]>('notice', [])
  const [text, setText] = useStored<string | null>('notice-draft', null)
  const [open, setOpen] = useState(false)
  const put = () => { const t = text!.trim(); if (t) setAll(a => [{ id: Date.now(), text: t, date: new Date().toISOString().slice(0, 10) }, ...a]); setText(null) }
  const last = all[0]
  return (
    <Group title="공지" act={text === null ? '쓰기' : undefined} onAct={() => setText('')}>
      {text !== null && <div className="pwrite"><textarea aria-label="공지" rows={2} value={text} onChange={e => setText(e.target.value)} /><div className="pbtn"><button className="p" disabled={!text.trim()} onClick={put}>올리기</button><button onClick={() => setText(null)}>닫기</button></div></div>}
      {!last && text === null && <p className="pnone">공지 없음</p>}
      {last && !open && <ul><li><button className="prow" aria-expanded="false" onClick={() => setOpen(true)}><span className="ptx"><b>{last.text}</b><small>{md(last.date)}{all.length > 1 && ` · 외 ${all.length - 1}건`}</small></span><Chev down /></button></li></ul>}
      {last && open && <><ul>{all.map(m => <li key={m.id} className="pmemo"><span className="ptx"><b>{m.text}</b><small>{md(m.date)}</small></span><button aria-label="공지 삭제" onClick={() => setAll(a => a.filter(x => x.id !== m.id))}><X /></button></li>)}</ul><button className="pfold" onClick={() => setOpen(false)}>접기</button></>}
    </Group>
  )
}

export function PhoneHome({ go }: { go: Go }) {
  const l = useLeague(), T = useTeam()
  const table = standings(l), mine = l.games.filter(g => sideOf(g, MY_TEAM)).sort(cmpGame)
  const next = mine.find(g => g.status !== 'done' && g.date >= l.today)
  const recent = mine.filter(g => g.status === 'done').reverse()
  const my = table.find(s => s.team === MY_TEAM)!
  const b = batting(l.games, MY_TEAM).find(x => x.key === MY_KEY), p = pitching(l.games, MY_TEAM).find(x => x.key === MY_KEY)
  const opp = next && next[otherSide(sideOf(next, MY_TEAM)!)], os = opp && table.find(s => s.team === opp)
  const h2h = opp ? recent.filter(g => sideOf(g, opp)) : []
  const vs = { 승: 0, 패: 0, 무: 0 }
  h2h.forEach(g => vs[resultOf(g, MY_TEAM)!]++)
  const met = (['승', '패', '무'] as const).filter(r => vs[r]).map(r => vs[r] + r).join(' ')
  const wide = (n: string) => [...n].reduce((a, c) => a + (c > '\u1100' ? 2 : 1), 0) > 18
  const left = next ? daysTo(l.today, next.date) : 0
  const from = Math.max(0, Math.min(table.indexOf(my) - 2, table.length - 5))
  const d = todayName(), [done, flip] = useRoutineDone()
  const us = (g: (typeof mine)[number]) => sideOf(g, MY_TEAM)!
  return (
    <div className="ph">
      {next && opp && os && <section className="phero">
        <h2>다음 경기</h2>
        <div className="pvs">
          <div><Crest team={T(MY_TEAM)} size={60} light /><b className={wide(T(MY_TEAM).name) ? 'long' : ''}>{T(MY_TEAM).name}</b><span>{place(my)}</span></div>
          <strong>{left === 0 ? '오늘' : `D-${left}`}</strong>
          <div><Crest team={T(opp)} size={60} /><b className={wide(T(opp).name) ? 'long' : ''}>{T(opp).name}</b><span>{place(os)}</span></div>
        </div>
        <p><b>{+next.date.slice(5, 7)}월 {+next.date.slice(8)}일 {dayOf(next.date)}요일 {next.time}</b><span>{next.venue}{met && ` · 올해 맞대결 ${met}`}</span></p>
        <div className="pbtn"><button className="p" onClick={() => go(`lineup/${next.seq}`)}>라인업 짜기</button><button onClick={() => go(`scout/${opp}`)}>상대 보기</button></div>
      </section>}
      {!next && <section className="phero end">
        <h2>{l.season} 시즌</h2>
        <Crest team={T(MY_TEAM)} size={60} light />
        <strong>{my.g ? `${my.rank}위` : '경기 전'}</strong>
        <p><b>승점 {my.pts} · {wld(my)}</b><span>득점 {my.rs} · 실점 {my.ra}</span></p>
        <div className="pbtn"><button className="p" onClick={() => go('standings')}>순위 보기</button><button onClick={() => go('games')}>경기 보기</button></div>
      </section>}
      <Notice />
      <Group title="내 기록" act="전체" onAct={() => go('me')} cls="pbig"><ul>
        <Row title="타율" sub={b ? `${b.h}안타 · ${b.rbi}타점 · OPS ${f3(b.ops)}` : '출전 기록 없음'} value={b ? f3(b.avg) : <i>–</i>} onClick={() => go('me')} />
        <Row title="방어율" sub={p ? `${ip(p.outs)}이닝 · ${p.so}삼진 · ${p.w}승 ${p.l}패` : '등판 기록 없음'} value={p ? f2(p.era) : <i>–</i>} onClick={() => go('me')} />
      </ul></Group>
      <Group title="최근 경기" act="전체" onAct={() => go('games')}><ul>
        {recent.slice(0, 3).map(g => { const o = g[otherSide(us(g))]; return <Row key={g.seq} lead={<Crest team={T(o)} />} title={T(o).name} sub={`${md(g.date)} (${dayOf(g.date)}) ${g.venue}`} value={<>{g.score[us(g)]}:{g.score[otherSide(us(g))]}<Res r={resultOf(g, MY_TEAM)!} /></>} onClick={() => go(`game/${g.seq}`)} /> })}
        {!recent.length && <li className="pnone">끝난 경기 없음</li>}
      </ul></Group>
      <Group title="순위" act="전체" onAct={() => go('standings')}><ol>
        {table.slice(from, from + 5).map(s => <Row key={s.team} cls={s.team === MY_TEAM ? 'us' : ''} lead={<><i className="prk">{s.g ? s.rank : ''}</i><Crest team={T(s.team)} size={36} /></>} title={T(s.team).name} sub={wld(s)} value={`${s.pts}점`} onClick={() => go(s.team === MY_TEAM ? 'squad' : `scout/${s.team}`)} />)}
      </ol></Group>
      <Group title={`${d}요일 루틴`} act="전체" onAct={() => go('me/루틴')} cls="ptoday"><ul>
        {dayRoutine(d).items.map(i => <li key={i.name}><label className="prow"><input type="checkbox" checked={done.includes(i.name)} onChange={() => flip(i.name)} /><span className="ptx"><b>{i.name}</b></span><span className="pv">{i.sets}</span></label></li>)}
      </ul></Group>
    </div>
  )
}
