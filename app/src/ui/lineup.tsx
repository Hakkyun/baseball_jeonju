import { useState } from 'react'
import { cmpGame, f3, otherSide, sideOf } from '../core/stats'
import { checkLineup, clean, emptyLineup, POSITIONS, type Position } from '../core/lineup'
import { LEAGUE_FORM, orderText, TEAM_FORM, whenWhere, type Form, type Order } from '../core/order'
import { nextVote, VOTE_NAME, type Vote } from '../core/vote'
import { MY_TEAM } from '../core/sample'
import { Badge, Card, Pick, Tabs, dayOf, md, useLeague, useTeam } from './bits'
import { Field } from './field'
import { saveFile, warmSave } from './save'
import { useCoach, useLast, useOrder, useRoster, useWeek, type Mate, type Week } from './week'

const Ic = ({ d }: { d: string }) => <svg viewBox="0 0 16 16" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.600" strokeLinecap="round" strokeLinejoin="round" /></svg>
const COACH = ['투표', '타순', '출력'] as const, MATE = ['투표', '라인업'] as const
type Step = (typeof COACH)[number] | (typeof MATE)[number]
const LOOK: Record<Vote, string> = { O: 'on', '?': 'maybe', X: 'no-go' }
const ORDER: Vote[] = ['O', '?', 'X']

/** 투표. 누구나 자기 것을 고르고, 감독은 남의 것도 대신 적고 아직 안 한 사람을 본다. */
function Ballot({ w, all, coach, onNext }: { w: Week; all: Mate[]; coach: boolean; onNext: () => void }) {
  const n = (v: Vote) => all.filter(r => w.votes[r.key] === v).length
  const none = all.filter(r => !w.votes[r.key])
  const shown = coach ? all : ORDER.flatMap(v => all.filter(r => w.votes[r.key] === v))
  return (
    <>
      <Card title="내 투표" right={<span className="cnt">{w.when}</span>}>
        <div className="seg vote">{ORDER.map(v => <button key={v} aria-pressed={w.mine === v} disabled={w.state !== 'open'} className={w.mine === v ? 'on ' + (v === '?' ? 'T' : v) : ''} onClick={() => w.vote(v)}>{VOTE_NAME[v]}</button>)}</div>
      </Card>
      <Card title="투표 현황" right={<span className="cnt">참석 {n('O')}, 미정 {n('?')}, 불참 {n('X')}</span>}>
        {!shown.length && <p className="empty">아직 투표 없음</p>}
        <div className="pool att">{shown.map(r => { const v = w.votes[r.key]; return <button key={r.key} disabled={!coach} className={v ? LOOK[v] : ''} aria-label={`${r.name} ${v ? VOTE_NAME[v] : '투표 안 함'}`} onClick={() => w.setVotes(p => nextVote(p, r.key))}><b>{r.name}</b><small>{v ? VOTE_NAME[v] : `${r.pos} ${r.no}`}</small></button> })}</div>
      </Card>
      {coach && <div className="btns"><button className="pri" disabled={!n('O')} onClick={onNext}>타순 짜기</button>{w.state === 'open' ? <button onClick={w.close}>투표 마감</button> : <button disabled={w.started} onClick={w.reopen}>{w.state === 'before' ? '투표 열기' : '다시 열기'}</button>}</div>}
      {coach && <Card title="아직 투표 안 함" right={<span className="cnt">{none.length}명</span>}><p className="names">{none.map(r => r.name).join(', ') || '없음'}</p></Card>}
    </>
  )
}

const Sheet = ({ o, children }: { o: Order; children?: React.ReactNode }) => (
  <Card><div className="sheet">
    <h2>{o.team} 오더</h2>
    <p>{whenWhere(o)}<br />상대 {o.opponent}</p>
    <table><thead><tr><th>타순</th><th>번호</th><th>이름</th><th>수비</th></tr></thead>
      <tbody>{o.batters.map((p, i) => <tr key={i}><td>{i + 1}</td><td>{p?.no}</td><td>{p?.name}</td><td>{p?.pos}</td></tr>)}
        {'pitcher' in o && <tr><td>투수</td><td>{o.pitcher?.no}</td><td>{o.pitcher?.name}</td><td>투수</td></tr>}</tbody></table>
    {children}
  </div></Card>
)
const Rest = ({ o }: { o: Order }) => <div className="sheet"><p className="bn"><b>후보</b> {o.bench.map(r => `${r.name}(${r.no})`).join('  ') || '없음'}</p>{o.memo && <p className="bn"><b>메모</b> {o.memo}</p>}</div>

export function Lineup({ seq, want, go }: { seq?: number; want?: string; go: (h: string) => void }) {
  const l = useLeague(), T = useTeam(), isCoach = useCoach(), { all, known, by } = useRoster()
  const ahead = l.games.filter(g => sideOf(g, MY_TEAM) && g.status !== 'done').sort(cmpGame)
  const g = l.games.find(x => x.seq === seq && sideOf(x, MY_TEAM)) ?? ahead.find(x => x.date >= l.today) ?? ahead[0]
  // 끝난 경기는 보기만 한다
  const coach = isCoach && g?.status !== 'done'
  const w = useWeek(g), { votes, lu, setLu, final } = w
  const [picked, setStep] = useState<Step>(() => (want === '투표' ? '투표' : coach ? (w.state === 'open' && !w.mine && !lu.slots.length ? '투표' : '타순') : final ? '라인업' : '투표'))
  // 보는 사람을 바꾸면 없는 단계에 남지 않게
  const step: Step = (coach ? COACH : MATE).includes(picked as never) ? picked : coach ? '타순' : final ? '라인업' : '투표'
  const [copied, setCopied] = useState(''), [saved, setSaved] = useState(''), [busy, setBusy] = useState(false)
  const to = (s: Step) => { setStep(s); setCopied(''); setSaved(''); if (s === '출력') warmSave() }
  const slots = lu.slots, filled = slots.filter(s => s.key)
  const dh = slots.some(s => s.pos === '지명')
  const inOrder = (k: string) => slots.some(s => s.key === k)
  const came = all.filter(r => votes[r.key] === 'O')
  const rest = came.filter(r => !inOrder(r.key) && !(dh && lu.pitcher === r.key))
  const order = useOrder(g, lu, rest), fixed = useOrder(g, final ?? lu, final ? came.filter(r => r.key !== final.pitcher && !final.slots.some(s => s.key === r.key)) : [])
  const last = useLast(g, votes)
  if (!g || !order || !fixed) return <Card><p className="empty">남은 경기 없음</p></Card>
  const opp = g[otherSide(sideOf(g, MY_TEAM)!)]
  const used = [...filled.map(s => s.key), ...(dh && lu.pitcher ? [lu.pitcher] : [])]
  const missing = (say: string, f: (k: string) => boolean) => { const n = [...new Set(used)].filter(f).map(k => by(k)?.name ?? k); return n.length ? [n.length > 3 ? `${say} ${n.length}명` : `${n.join(', ')} ${say}`] : [] }
  const problems = [...missing('명단에 없음', k => !known(k)), ...missing('불참', k => known(k) && votes[k] === 'X'), ...missing('미정', k => known(k) && votes[k] === '?'), ...missing('투표 안 함', k => known(k) && !votes[k]), ...checkLineup(lu)]
  const add = (k: string) => setLu(p => {
    if (p.slots.some(s => s.key === k)) return p
    // 비워 둔 자리가 있으면 그 자리부터 채운다
    const want = by(k)!.pos as Position, fits = p.slots.findIndex(s => !s.key && s.pos === want), hole = fits < 0 ? p.slots.findIndex(s => !s.key) : fits
    if (hole < 0 && p.slots.length >= 9) return p
    const pos: Position | '' = POSITIONS.includes(want) && !p.slots.some(s => s.pos === want) ? want : ''
    const next = hole < 0 ? [...p.slots, { key: k, pos }] : p.slots.map((s, i) => (i === hole ? { key: k, pos: s.pos || pos } : s))
    return { ...p, pitcher: p.pitcher === k ? '' : p.pitcher, slots: next }
  })
  const move = (i: number, d: number) => setLu(p => { const s = [...p.slots], j = i + d; if (j < 0 || j >= s.length) return p; [s[i], s[j]] = [s[j], s[i]]; return { ...p, slots: s } })
  const setPos = (i: number, pos: Position | '') => setLu(p => ({ ...p, slots: p.slots.map((s, n) => (n === i ? { ...s, pos } : s)) }))
  const drop = (i: number) => setLu(p => ({ ...p, slots: p.slots.filter((_, n) => n !== i) }))
  const settle = () => { w.confirm(); to('출력') }

  const copy = () => { const t = orderText(order); (navigator.clipboard?.writeText(t) ?? Promise.reject()).then(() => setCopied('복사됨'), () => setCopied(t)) }
  const save = (f: Form) => { if (busy) return; setBusy(true); setSaved(''); saveFile(f.file(order), f.make(order)).then(setSaved, () => setSaved('저장 안 됨')).finally(() => setBusy(false)) }
  const line = (warn: string[]) => <p className={'chk' + (warn.length ? '' : ' ok')} role="status">{warn.length ? warn.join(', ') : '9명 완료'}</p>
  const check = line(problems)

  const head = (
    <>
      <div className="bar noprint"><Pick aria-label="경기" value={g.seq} onChange={e => go(`lineup/${e.target.value}`)}>{(ahead.includes(g) ? ahead : [g, ...ahead]).map(x => <option key={x.seq} value={x.seq}>{md(x.date)} ({dayOf(x.date)}) {x.time} {T(x[otherSide(sideOf(x, MY_TEAM)!)]).name}</option>)}</Pick><button className="ghost" onClick={() => go(`scout/${opp}`)}><Badge team={T(opp)} size={26} />상대 보기</button></div>
      <div className="bar noprint"><Tabs<Step> items={coach ? COACH : MATE} value={step} onChange={to} /></div>
    </>
  )
  if (step === '투표') return <div>{head}<Ballot w={w} all={all} coach={coach} onNext={() => to('타순')} /></div>
  if (step === '라인업') return <div>{head}{final ? <div className="grid order"><Sheet o={fixed} /><Card><Rest o={fixed} /></Card></div> : <Card><p className="empty">{g.status === 'done' ? '확정한 라인업 없음' : '아직 확정 전'}</p></Card>}</div>
  if (step === '출력') return (
    <div>{head}<div className="grid order"><Sheet o={order}><div className="noprint">{line([...((filled.length || final) && !w.settled ? [final ? '고친 것 확정 전' : '확정 전'] : []), ...problems])}</div></Sheet>
      <div><Card title="팀 공유용"><Rest o={order} />
      <div className="btns noprint"><button className="pri" disabled={!filled.length || busy} onClick={() => save(TEAM_FORM)}>{busy ? '저장 중' : '엑셀 저장'}</button><button disabled={!filled.length} onClick={copy}>글자로 복사</button>{typeof window !== 'undefined' && window.self === window.top && <button onClick={() => window.print()}>인쇄</button>}</div>
      {saved && <p className="cnt noprint" role="status">{saved}</p>}
      {copied && <pre className="cp noprint" role="status">{copied}</pre>}
    </Card>
    <Card title="상대팀 제출용" cls="noprint">{LEAGUE_FORM ? <div className="btns"><button className="pri" disabled={!filled.length || busy} onClick={() => save(LEAGUE_FORM!)}>엑셀 저장</button></div> : <p className="empty">리그 양식 준비 중</p>}</Card></div></div></div>
  )
  return (
    <div>
      {head}
      <div className="grid line">
        <Card title="타순" right={slots.length || !last ? <button className="more" disabled={!slots.length} onClick={() => setLu(() => emptyLineup(g.seq))}>비우기</button> : <button className="more link" onClick={() => setLu(() => last)}>지난 라인업 가져오기</button>}>
          <ol className="lu">{Array.from({ length: 9 }, (_, i) => {
            const s = slots[i], r = s && by(s.key)
            return <li key={i} className={s ? '' : 'none'}><i>{i + 1}</i>{s ? <>
              {s.key ? <span><b>{r?.name}</b><small>{r?.no}번 {f3(r?.avg ?? null)}</small></span> : <span className="hole">비어 있음</span>}
              <Pick aria-label={`${i + 1}번 수비`} value={s.pos} onChange={e => setPos(i, e.target.value as Position)}><option value="">수비</option>{POSITIONS.map(p => <option key={p}>{p}</option>)}</Pick>
              <button aria-label="위로" disabled={i === 0} onClick={() => move(i, -1)}><Ic d="M8 13V3M4 7l4-4 4 4" /></button><button aria-label="아래로" disabled={i === slots.length - 1} onClick={() => move(i, 1)}><Ic d="M8 3v10M4 9l4 4 4-4" /></button><button aria-label="빼기" onClick={() => drop(i)}><Ic d="m4 4 8 8M12 4l-8 8" /></button>
            </> : null}</li>
          })}
            {dh && <li><i>투</i><span><b>투수</b></span><Pick aria-label="투수" className="wide" value={lu.pitcher} onChange={e => setLu(p => ({ ...p, pitcher: e.target.value }))}><option value="">고르기</option>{lu.pitcher && !known(lu.pitcher) && <option value={lu.pitcher}>{by(lu.pitcher)?.name}</option>}{all.filter(r => r.key === lu.pitcher || (votes[r.key] === 'O' && !inOrder(r.key))).map(r => <option key={r.key} value={r.key}>{r.name} ({r.no})</option>)}</Pick></li>}
          </ol>
          {check}
        </Card>
        <div className="col">
          <Field lu={clean(lu)} name={k => by(k)?.name ?? ''} />
          <Card title="남은 참가자" right={<span className="cnt">참석 {came.length}명 중 {rest.length}명</span>}>
            {!came.length && <p className="empty">참석한 선수 없음</p>}
            <div className="pool">{rest.map(r => <button key={r.key} disabled={filled.length >= 9} onClick={() => add(r.key)}><b>{r.name}</b><small>{r.pos} {f3(r.avg)}</small></button>)}</div>
          </Card>
          <Card title="메모" cls="memo"><textarea aria-label="메모" rows={2} value={lu.memo} onChange={e => setLu(p => ({ ...p, memo: e.target.value }))} /></Card>
        </div>
      </div>
      <div className="btns"><button className="pri" disabled={!filled.length || w.settled} onClick={settle}>{w.settled ? '확정됨' : final ? '다시 확정하기' : '확정하기'}</button></div>
    </div>
  )
}
