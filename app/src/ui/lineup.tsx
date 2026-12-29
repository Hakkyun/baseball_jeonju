import { useState } from 'react'
import { batting, cmpGame, f3, otherSide, playerKey, sideOf } from '../core/stats'
import { checkLineup, emptyLineup, POSITIONS, toLineup, type Lineup as L, type Position } from '../core/lineup'
import { LEAGUE_FORM, makeOrder, orderText, TEAM_FORM, whenWhere, type Form } from '../core/order'
import { nextVote, toVotes, type Votes } from '../core/vote'
import { MY_TEAM } from '../core/sample'
import { Badge, Card, Pick, Tabs, dayOf, md, useLeague, useTeam } from './bits'
import { saveFile, warmSave } from './save'
import { useStored } from './store'

const Ic = ({ d }: { d: string }) => <svg viewBox="0 0 16 16" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.600" strokeLinecap="round" strokeLinejoin="round" /></svg>
/** 투표에서 참석한 사람이 타순 후보가 되고, 짠 타순이 출력으로 간다 */
const STEP = ['투표', '타순', '출력'] as const

const SPOT: [Position, number, number][] = [['좌익', 84, 62], ['중견', 220, 36], ['우익', 356, 62], ['유격', 158, 112], ['2루', 282, 112], ['3루', 106, 172], ['1루', 334, 172], ['투수', 220, 172], ['포수', 220, 254]]

/** 어느 자리가 비었는지 한눈에 보는 수비 배치. PC에서만 보인다. */
export function Field({ slots, pitcher, name }: { slots: L['slots']; pitcher: string; name: (key: string) => string }) {
  return (
    <section className="card field" aria-label="수비 배치">
      <svg viewBox="0 0 440 292" role="img" aria-label="수비 배치">
        <path fill="#7FDDBC" d="M220 288 10 104C96 -20 344 -20 430 104z" />
        <path fill="#EDC48F" d="M220 288 108 180C132 92 308 92 332 180z" />
        <path fill="#7FDDBC" stroke="#fff" strokeWidth="2" d="M220 250 152 188 220 132 288 188z" />
        {SPOT.map(([pos, x, y]) => {
          const who = name(slots.find(s => s.pos === pos)?.key ?? (pos === '투수' ? pitcher : ''))
          return (
            <g key={pos} transform={`translate(${x} ${y})`} textAnchor="middle">
              <rect x="-34" y="-19" width="68" height="38" rx="10" fill="#fff" stroke={who ? '#C3CAC6' : '#AEB6B1'} strokeDasharray={who ? undefined : '3 3'} />
              <text y="-5" fontSize="12" fill="#646B67">{pos}</text>
              <text y="11" fontSize="13" fontWeight={who ? 700 : 400} fill={who ? '#1F2421' : '#646B67'}>{who || '-'}</text>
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
  const seqNo = g?.seq ?? 0
  const [box, setBox] = useStored<unknown>(`lineup-${seqNo}`, null)
  const lu = toLineup(box, seqNo), setLu = (f: L | ((p: L) => L)) => setBox((v: unknown) => (typeof f === 'function' ? f(toLineup(v, seqNo)) : f))
  const [raw, setRaw] = useStored<unknown>(`attend-${g?.seq ?? 0}`, {})
  const votes = toVotes(raw), setVotes = (f: (v: Votes) => Votes) => setRaw((v: unknown) => f(toVotes(v)))
  // 투표도 라인업도 없으면 투표부터
  const [step, setStep] = useState<(typeof STEP)[number]>(() => (Object.values(votes).includes('O') || lu.slots.length ? '타순' : '투표'))
  const [copied, setCopied] = useState('')
  const [saved, setSaved] = useState(''), [busy, setBusy] = useState(false)
  const to = (s: (typeof STEP)[number]) => { setStep(s); setCopied(''); setSaved(''); if (s === '출력') warmSave() }
  if (!g) return <Card><p className="empty">남은 경기 없음</p></Card>
  const roster = batting(l.games, MY_TEAM).sort((a, b) => b.pa - a.pa)
  // 타석이 없는 투수도 명단에 넣는다
  const extra = l.games.flatMap(x => { const s = sideOf(x, MY_TEAM); return s ? x.pit[s] : [] }).filter((p, i, a) => a.findIndex(q => q.name === p.name && q.no === p.no) === i)
    .filter(p => !roster.some(r => r.name === p.name && r.no === p.no)).map(p => ({ key: playerKey(MY_TEAM, p), name: p.name, no: p.no, pos: '투수', avg: null }))
  const seen = [...roster.map(r => ({ key: r.key, name: r.name, no: r.no, pos: r.pos, avg: r.avg })), ...extra]
  const all = [...seen, ...(l.roster ?? []).map(p => ({ ...p, key: playerKey(MY_TEAM, p), avg: null })).filter(p => !seen.some(x => x.key === p.key))]
  // 명단에서 빠진 사람도 이름은 남긴다 (열쇠는 팀|이름|번호)
  const known = (k: string) => all.some(r => r.key === k)
  const by = (k: string) => { const [, name, no = ''] = k.split('|'); return all.find(r => r.key === k) ?? (name ? { key: k, name, no, pos: '', avg: null } : undefined) }
  const opp = g[otherSide(sideOf(g, MY_TEAM)!)]
  const slots = lu.slots
  const dh = slots.some(s => s.pos === '지명')
  const inOrder = (k: string) => slots.some(s => s.key === k)
  const came = all.filter(r => votes[r.key] === 'O'), out = all.filter(r => votes[r.key] === 'X').length, left = all.length - came.length - out
  const rest = came.filter(r => !inOrder(r.key) && !(dh && lu.pitcher === r.key))
  const used = [...slots.map(s => s.key), ...(dh && lu.pitcher ? [lu.pitcher] : [])]
  const missing = (say: string, f: (k: string) => boolean) => { const n = [...new Set(used)].filter(f).map(k => by(k)?.name ?? k); return n.length ? [n.length > 3 ? `${say} ${n.length}명` : `${n.join(', ')} ${say}`] : [] }
  const problems = [...missing('명단에 없음', k => !known(k)), ...missing('불참', k => known(k) && votes[k] === 'X'), ...missing('투표 안 함', k => known(k) && !votes[k]), ...checkLineup(lu)]
  const add = (k: string) => setLu(p => {
    if (p.slots.length >= 9 || p.slots.some(s => s.key === k)) return p
    const want = by(k)!.pos as Position
    return { ...p, pitcher: p.pitcher === k ? '' : p.pitcher, slots: [...p.slots, { key: k, pos: POSITIONS.includes(want) && !p.slots.some(s => s.pos === want) ? want : '' }] }
  })
  const move = (i: number, d: number) => setLu(p => { const s = [...p.slots], j = i + d; if (j < 0 || j >= s.length) return p; [s[i], s[j]] = [s[j], s[i]]; return { ...p, slots: s } })
  const setPos = (i: number, pos: Position | '') => setLu(p => ({ ...p, slots: p.slots.map((s, n) => (n === i ? { ...s, pos } : s)) }))
  const drop = (i: number) => setLu(p => ({ ...p, slots: p.slots.filter((_, n) => n !== i) }))

  const order = makeOrder(lu, { team: T(MY_TEAM).name, opponent: T(opp).name, home: g.home === MY_TEAM, date: g.date, day: dayOf(g.date), time: g.time, venue: g.venue }, by, rest.map(r => ({ name: r.name, no: r.no, pos: r.pos })))
  const copy = () => { const t = orderText(order); (navigator.clipboard?.writeText(t) ?? Promise.reject()).then(() => setCopied('복사됨'), () => setCopied(t)) }

  const save = (f: Form) => { if (busy) return; setBusy(true); setSaved(''); saveFile(f.file(order), f.make(order)).then(setSaved, () => setSaved('저장 안 됨')).finally(() => setBusy(false)) }
  const check = <p className={'chk' + (problems.length ? '' : ' ok')} role="status">{problems.length ? problems.join(', ') : '9명 완료'}</p>

  const head = (
    <>
      <div className="bar noprint"><Pick aria-label="경기" value={g.seq} onChange={e => go(`lineup/${e.target.value}`)}>{(ahead.includes(g) ? ahead : [g, ...ahead]).map(x => <option key={x.seq} value={x.seq}>{md(x.date)} ({dayOf(x.date)}) {x.time} {T(x[otherSide(sideOf(x, MY_TEAM)!)]).name}</option>)}</Pick><button className="ghost" onClick={() => go(`scout/${opp}`)}><Badge team={T(opp)} size={26} />상대 보기</button></div>
      <div className="bar noprint"><Tabs items={STEP} value={step} onChange={to} /></div>
    </>
  )
  if (step === '투표') return (
    <div>{head}
      <Card title="참석 투표" right={<span className="acts"><span className="cnt">참석 {came.length}, 불참 {out}</span><button className="more" onClick={() => setVotes(v => (left ? { ...Object.fromEntries(all.map(r => [r.key, 'O' as const])), ...v } : {}))}>{!left ? '모두 지우기' : left < all.length ? '나머지 참석' : '모두 참석'}</button></span>}>
        <div className="pool att">{all.map(r => { const v = votes[r.key]; return <button key={r.key} className={v === 'O' ? 'on' : v === 'X' ? 'no-go' : ''} aria-label={`${r.name} ${v === 'O' ? '참석' : v === 'X' ? '불참' : '투표 안 함'}`} onClick={() => setVotes(p => nextVote(p, r.key))}><b>{r.name}</b><small>{v === 'O' ? '참석' : v === 'X' ? '불참' : `${r.pos} ${r.no}`}</small></button> })}</div>
      </Card>
      <div className="btns"><button className="pri" disabled={!came.length} onClick={() => to('타순')}>타순 짜기</button></div>
    </div>
  )
  if (step === '출력') return (
    <div>{head}<div className="grid order"><Card>
      <div className="sheet">
        <h2>{order.team} 오더</h2>
        <p>{whenWhere(order)}, 상대 {order.opponent}</p>
        <table><thead><tr><th>타순</th><th>번호</th><th>이름</th><th>수비</th></tr></thead>
          <tbody>{order.batters.map((p, i) => <tr key={i}><td>{i + 1}</td><td>{p?.no}</td><td>{p?.name}</td><td>{p?.pos}</td></tr>)}
            {'pitcher' in order && <tr><td>투수</td><td>{order.pitcher?.no}</td><td>{order.pitcher?.name}</td><td>투수</td></tr>}</tbody></table>
        <div className="noprint">{check}</div>
      </div></Card>
      <div><Card title="팀 공유용"><div className="sheet">
        <p className="bn"><b>후보</b> {rest.map(r => `${r.name}(${r.no})`).join('  ') || '없음'}</p>
        {order.memo && <p className="bn"><b>메모</b> {order.memo}</p>}
      </div>
      <div className="btns noprint"><button className="pri" disabled={!slots.length || busy} onClick={() => save(TEAM_FORM)}>{busy ? '저장 중' : '엑셀 저장'}</button><button disabled={!slots.length} onClick={copy}>글자로 복사</button>{typeof window !== 'undefined' && window.self === window.top && <button onClick={() => window.print()}>인쇄</button>}</div>
      {saved && <p className="cnt noprint" role="status">{saved}</p>}
      {copied && <pre className="cp noprint" role="status">{copied}</pre>}
    </Card>
    <Card title="상대팀 제출용" cls="noprint">{LEAGUE_FORM ? <div className="btns"><button className="pri" disabled={!slots.length || busy} onClick={() => save(LEAGUE_FORM!)}>엑셀 저장</button></div> : <p className="empty">리그 양식 준비 중</p>}</Card></div></div></div>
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
            {dh && <li><i>투</i><span><b>투수</b></span><Pick aria-label="투수" className="wide" value={lu.pitcher} onChange={e => setLu(p => ({ ...p, pitcher: e.target.value }))}><option value="">고르기</option>{lu.pitcher && !known(lu.pitcher) && <option value={lu.pitcher}>{by(lu.pitcher)?.name}</option>}{all.filter(r => r.key === lu.pitcher || (votes[r.key] === 'O' && !inOrder(r.key))).map(r => <option key={r.key} value={r.key}>{r.name} ({r.no})</option>)}</Pick></li>}
          </ol>
          {check}
        </Card>
        <div className="col">
          <Field slots={slots} pitcher={dh ? lu.pitcher : ''} name={k => by(k)?.name ?? ''} />
          <Card title="남은 참가자" right={<span className="cnt">참석 {came.length}명 중 {rest.length}명</span>}>
            {!came.length && <p className="empty">참석한 선수 없음</p>}
            <div className="pool">{rest.map(r => <button key={r.key} disabled={slots.length >= 9} onClick={() => add(r.key)}><b>{r.name}</b><small>{r.pos} {f3(r.avg)}</small></button>)}</div>
          </Card>
          <Card title="메모" cls="memo"><textarea aria-label="메모" rows={2} value={lu.memo} onChange={e => setLu(p => ({ ...p, memo: e.target.value }))} /></Card>
        </div>
      </div>
      <div className="btns"><button className="pri" disabled={!slots.length} onClick={() => to('출력')}>저장하고 출력</button></div>
    </div>
  )
}
