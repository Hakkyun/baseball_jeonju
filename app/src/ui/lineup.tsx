import { useState } from 'react'
import { batting, cmpGame, f3, otherSide, playerKey, sideOf } from '../core/stats'
import { checkLineup, emptyLineup, POSITIONS, type Lineup as L, type Position } from '../core/lineup'
import { MY_TEAM } from '../core/sample'
import { Badge, Card, Pick, Tabs, dayOf, md, useLeague, useTeam } from './bits'
import { useStored } from './store'

const Ic = ({ d }: { d: string }) => <svg viewBox="0 0 16 16" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.600" strokeLinecap="round" strokeLinejoin="round" /></svg>
const STEP = ['참석', '타순', '오더지'] as const

const SPOT: [Position, number, number][] = [['좌익', 84, 62], ['중견', 220, 36], ['우익', 356, 62], ['유격', 158, 112], ['2루', 282, 112], ['3루', 84, 168], ['1루', 356, 168], ['투수', 220, 172], ['포수', 220, 254]]

/** 어느 자리가 비었는지 한눈에 보는 수비 배치. PC에서만 보인다. */
export function Field({ slots, pitcher, name }: { slots: L['slots']; pitcher: string; name: (key: string) => string }) {
  return (
    <section className="card field" aria-label="수비 배치">
      <svg viewBox="0 0 440 292" role="img" aria-label="수비 배치">
        <path fill="#CDEFE1" d="M220 288 10 104C96 -20 344 -20 430 104z" />
        <path fill="#F0E2CB" d="M220 288 108 180C132 92 308 92 332 180z" />
        <path fill="#CDEFE1" stroke="#fff" strokeWidth="2" d="M220 250 152 188 220 132 288 188z" />
        {SPOT.map(([pos, x, y]) => {
          const who = name(slots.find(s => s.pos === pos)?.key ?? (pos === '투수' ? pitcher : ''))
          return (
            <g key={pos} transform={`translate(${x} ${y})`} textAnchor="middle">
              <rect x="-34" y="-19" width="68" height="38" rx="10" fill="#fff" stroke={who ? '#C3CAC6' : '#AEB6B1'} strokeDasharray={who ? undefined : '3 3'} />
              <text y="-4" fontSize="10.500" fill="#646B67">{pos}</text>
              <text y="12" fontSize="13" fontWeight={who ? 700 : 400} fill={who ? '#1F2421' : '#646B67'}>{who || '-'}</text>
            </g>
          )
        })}
      </svg>
    </section>
  )
}

export function Lineup({ seq, go }: { seq?: number; go: (h: string) => void }) {
  const l = useLeague(), T = useTeam()
  const ahead = l.games.filter(g => sideOf(g, MY_TEAM) && g.status !== 'done').sort(cmpGame)
  const g = l.games.find(x => x.seq === seq && sideOf(x, MY_TEAM)) ?? ahead[0]
  const [lu, setLu] = useStored<L>(`lineup-${g?.seq ?? 0}`, emptyLineup(g?.seq ?? 0))
  const [here, setHere] = useStored<string[]>(`attend-${g?.seq ?? 0}`, [])
  const [step, setStep] = useState<(typeof STEP)[number]>('타순')
  const [copied, setCopied] = useState('')
  if (!g) return <Card><p className="empty">남은 경기 없음</p></Card>
  const roster = batting(l.games, MY_TEAM).sort((a, b) => b.pa - a.pa)
  // 타석이 없는 투수도 명단에 넣는다
  const extra = l.games.flatMap(x => { const s = sideOf(x, MY_TEAM); return s ? x.pit[s] : [] }).filter((p, i, a) => a.findIndex(q => q.name === p.name && q.no === p.no) === i)
    .filter(p => !roster.some(r => r.name === p.name && r.no === p.no)).map(p => ({ key: playerKey(MY_TEAM, p), name: p.name, no: p.no, pos: '투수', avg: null }))
  const seen = [...roster.map(r => ({ key: r.key, name: r.name, no: r.no, pos: r.pos, avg: r.avg })), ...extra]
  const all = [...seen, ...(l.roster ?? []).map(p => ({ ...p, key: playerKey(MY_TEAM, p), avg: null })).filter(p => !seen.some(x => x.key === p.key))]
  const by = (k: string) => all.find(r => r.key === k)
  const opp = g[otherSide(sideOf(g, MY_TEAM)!)]
  const slots = lu.slots
  const dh = slots.some(s => s.pos === '지명')
  const inOrder = (k: string) => slots.some(s => s.key === k)
  // 참석을 고르지 않았으면 모두가 후보다
  const came = here.length ? all.filter(r => here.includes(r.key)) : all
  const rest = came.filter(r => !inOrder(r.key) && !(dh && lu.pitcher === r.key))
  const away = here.length ? slots.filter(s => !here.includes(s.key)).map(s => by(s.key)?.name) : []
  const problems = [...(away.length ? [`${away.join(', ')} 불참`] : []), ...checkLineup(lu)]
  const flip = (k: string) => setHere(h => (h.includes(k) ? h.filter(x => x !== k) : [...h, k]))
  const add = (k: string) => setLu(p => {
    if (p.slots.length >= 9 || p.slots.some(s => s.key === k)) return p
    const want = by(k)!.pos as Position
    return { ...p, pitcher: p.pitcher === k ? '' : p.pitcher, slots: [...p.slots, { key: k, pos: POSITIONS.includes(want) && !p.slots.some(s => s.pos === want) ? want : '' }] }
  })
  const move = (i: number, d: number) => setLu(p => { const s = [...p.slots], j = i + d; if (j < 0 || j >= s.length) return p; [s[i], s[j]] = [s[j], s[i]]; return { ...p, slots: s } })
  const setPos = (i: number, pos: Position | '') => setLu(p => ({ ...p, slots: p.slots.map((s, n) => (n === i ? { ...s, pos } : s)) }))
  const drop = (i: number) => setLu(p => ({ ...p, slots: p.slots.filter((_, n) => n !== i) }))

  const text = () => [`${T(MY_TEAM).name} 오더`, `${+g.date.slice(5, 7)}월 ${+g.date.slice(8)}일 (${dayOf(g.date)}) ${g.time} ${g.venue}`, `상대 ${T(opp).name}`, '', ...slots.map((s, i) => `${i + 1}. ${by(s.key)?.name ?? ''} ${s.pos}`.trim()), ...(dh ? [`투수 ${by(lu.pitcher)?.name ?? ''}`.trim()] : []), ...(lu.memo ? ['', lu.memo] : [])].join('\n')
  const copy = () => { const t = text(); (navigator.clipboard?.writeText(t) ?? Promise.reject()).then(() => setCopied('복사됨'), () => setCopied(t)) }

  const head = (
    <>
      <div className="bar noprint"><Pick aria-label="경기" value={g.seq} onChange={e => go(`lineup/${e.target.value}`)}>{(ahead.includes(g) ? ahead : [g, ...ahead]).map(x => <option key={x.seq} value={x.seq}>{md(x.date)} ({dayOf(x.date)}) {x.time} {T(x[otherSide(sideOf(x, MY_TEAM)!)]).name}</option>)}</Pick><button className="ghost" onClick={() => go(`scout/${opp}`)}><Badge team={T(opp)} size={26} />상대 보기</button></div>
      <div className="bar noprint"><Tabs items={STEP} value={step} onChange={x => { setStep(x); setCopied('') }} /></div>
    </>
  )
  if (step === '참석') return (
    <div>{head}
      <Card title="참석" right={<span className="acts"><span className="cnt">{here.length}명</span><button className="more" onClick={() => setHere(here.length === all.length ? [] : all.map(r => r.key))}>{here.length === all.length ? '모두 빼기' : '모두 넣기'}</button></span>}>
        <div className="pool att">{all.map(r => <button key={r.key} aria-pressed={here.includes(r.key)} className={here.includes(r.key) ? 'on' : ''} onClick={() => flip(r.key)}><b>{r.name}</b><small>{r.pos} {r.no}</small></button>)}</div>
      </Card>
      <div className="btns"><button className="pri" onClick={() => setStep('타순')}>타순 짜기</button></div>
    </div>
  )
  if (step === '오더지') return (
    <div>{head}<div className="grid order"><Card>
      <div className="sheet">
        <h2>{T(MY_TEAM).name} 오더</h2>
        <p>{+g.date.slice(5, 7)}월 {+g.date.slice(8)}일 ({dayOf(g.date)}) {g.time} {g.venue}, 상대 {T(opp).name}</p>
        <table><thead><tr><th>타순</th><th>번호</th><th>이름</th><th>수비</th></tr></thead>
          <tbody>{Array.from({ length: 9 }, (_, i) => { const s = slots[i], r = s && by(s.key); return <tr key={i}><td>{i + 1}</td><td>{r?.no}</td><td>{r?.name}</td><td>{s?.pos}</td></tr> })}
            {dh && <tr><td>투수</td><td>{by(lu.pitcher)?.no}</td><td>{by(lu.pitcher)?.name}</td><td>투수</td></tr>}</tbody></table>
      </div></Card>
      <Card><div className="sheet">
        <p className="bn"><b>후보</b> {rest.map(r => `${r.name}(${r.no})`).join('  ')}</p>
        {lu.memo && <p className="bn"><b>메모</b> {lu.memo}</p>}
      </div>
      <div className="btns noprint"><button className="pri" onClick={copy}>글자로 복사</button>{typeof window !== 'undefined' && window.self === window.top && <button onClick={() => window.print()}>인쇄</button>}</div>
      {copied && <pre className="cp noprint" role="status">{copied}</pre>}
    </Card></div></div>
  )
  return (
    <div>
      {head}
      <div className="grid line">
        <Card title="타순" right={<button className="more" disabled={!slots.length} onClick={() => setLu(emptyLineup(g.seq))}>비우기</button>}>
          <ol className="lu">{Array.from({ length: 9 }, (_, i) => {
            const s = slots[i], r = s && by(s.key)
            return <li key={i} className={s ? '' : 'none'}><i>{i + 1}</i>{s ? <>
              <span><b>{r?.name}</b><small>{r?.no}번 {f3(r?.avg ?? null)}</small></span>
              <Pick aria-label={`${i + 1}번 수비`} value={s.pos} onChange={e => setPos(i, e.target.value as Position)}><option value="">수비</option>{POSITIONS.map(p => <option key={p}>{p}</option>)}</Pick>
              <button aria-label="위로" disabled={i === 0} onClick={() => move(i, -1)}><Ic d="M8 13V3M4 7l4-4 4 4" /></button><button aria-label="아래로" disabled={i === slots.length - 1} onClick={() => move(i, 1)}><Ic d="M8 3v10M4 9l4 4 4-4" /></button><button aria-label="빼기" onClick={() => drop(i)}><Ic d="m4 4 8 8M12 4l-8 8" /></button>
            </> : null}</li>
          })}
            {dh && <li><i>투</i><span><b>투수</b></span><Pick aria-label="투수" className="wide" value={lu.pitcher} onChange={e => setLu(p => ({ ...p, pitcher: e.target.value }))}><option value="">고르기</option>{came.filter(r => !inOrder(r.key) || r.key === lu.pitcher).map(r => <option key={r.key} value={r.key}>{r.name} ({r.no})</option>)}</Pick></li>}
          </ol>
          <p className={'chk' + (problems.length ? '' : ' ok')} role="status">{problems.length ? problems.join(', ') : '9명 완료'}</p>
        </Card>
        <div className="col">
          <Field slots={slots} pitcher={dh ? lu.pitcher : ''} name={k => by(k)?.name ?? ''} />
          <Card title={here.length ? '참석 선수' : '선수'} right={<span className="cnt">{rest.length}명</span>}>
            <div className="pool">{rest.map(r => <button key={r.key} disabled={slots.length >= 9} onClick={() => add(r.key)}><b>{r.name}</b><small>{r.pos} {f3(r.avg)}</small></button>)}</div>
          </Card>
          <Card title="메모" cls="memo"><textarea aria-label="메모" rows={2} value={lu.memo} onChange={e => setLu(p => ({ ...p, memo: e.target.value }))} /></Card>
        </div>
      </div>
    </div>
  )
}
