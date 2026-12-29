import { useState } from 'react'
import { cmpGame, otherSide, sideOf } from '../core/stats'
import { checkLineup, emptyLineup, people } from '../core/lineup'
import { LEAGUE_FORM, orderText, TEAM_FORM, whenWhere, type Form, type Order as Paper } from '../core/order'
import { VOTE_NAME, type Vote } from '../core/vote'
import { MY_TEAM } from '../core/sample'
import { Badge, Card, Pick, Tabs, dayOf, md, useLeague, useTeam } from './bits'
import { Board, Order } from './board'
import { saveFile, warmSave } from './save'
import { useCan, useFlash, useMe, useRoster, type Mate } from './team'
import { useLast, useOrder, useWeek, type Week } from './week'

const COACH = ['투표', '라인업', '출력'] as const, MATE = ['투표', '라인업'] as const
type Step = (typeof COACH)[number]
const LOOK: Record<Vote, string> = { O: 'on', '?': 'maybe', X: 'no-go' }
const ORDER: Vote[] = ['O', '?', 'X'], DAYS = [1, 2, 3, 4, 5, 6, 0]

/** 투표. 누구나 자기 것만 바꾼다. 감독은 아직 안 한 사람을 보고 여닫는다. */
function Ballot({ w, all, coach, off, onNext }: { w: Week; all: Mate[]; coach: boolean; off: boolean; onNext: () => void }) {
  const me = useMe(), n = (v: Vote) => all.filter(r => w.votes[r.key] === v).length, short = 9 - n('O')
  const none = all.filter(r => !w.votes[r.key]), shown = coach ? [...ORDER.flatMap(v => all.filter(r => w.votes[r.key] === v)), ...none] : ORDER.flatMap(v => all.filter(r => w.votes[r.key] === v))
  const set = (p: Partial<Week['rule']>) => w.setRule({ ...w.rule, ...p })
  return (
    <>
      <Card title="내 투표" right={<span className="cnt">{me?.state === '휴식' ? '쉬는 중' : w.when}</span>}>
        <div className="seg vote">{ORDER.map(v => <button key={v} aria-pressed={w.mine === v} disabled={!w.can(v)} className={w.mine === v ? 'on ' + (v === '?' ? 'T' : v) : ''} onClick={() => w.vote(v)}>{VOTE_NAME[v]}</button>)}</div>
      </Card>
      <Card title="투표 현황" right={<span className="cnt">참석 {n('O')}, 미정 {n('?')}, 불참 {n('X')}</span>}>
        {!shown.length && <p className="empty">아직 투표 없음</p>}
        <ul className="pool att">{shown.map(r => { const v = w.votes[r.key]; return <li key={r.key} className={(v ? LOOK[v] : '') + (r.key === me?.id ? ' mine' : '')}><b>{r.name}</b><small>{!v ? '안 함' : v === 'X' && w.late.includes(r.key) ? '늦은 불참' : VOTE_NAME[v]}</small></li> })}</ul>
        {coach && <p className={'chk' + (short > 0 ? '' : ' ok')}>{short > 0 ? `아홉 명까지 ${short}명 모자람` : '아홉 명 채움'}</p>}
      </Card>
      {coach && <div className="btns"><button className="pri" disabled={!n('O') || off} onClick={onNext}>라인업 짜기</button>{w.state === 'open' ? <button onClick={w.close}>투표 마감</button> : <button disabled={w.over} onClick={w.reopen}>{w.state === 'before' ? '투표 열기' : '다시 열기'}</button>}</div>}
      {coach && <Card title="아직 투표 안 함" right={<span className="cnt">{none.length}명</span>}><p className="names">{none.map(r => r.name).join(', ') || '없음'}</p></Card>}
      {coach && <Card title="매주 투표 시간"><div className="times">{([['여는 때', 'openDay', 'openTime'], ['닫는 때', 'closeDay', 'closeTime']] as const).map(([k, d, t]) => <div key={k}><span>{k}</span><Pick aria-label={`${k} 요일`} value={w.rule[d]} onChange={e => set({ [d]: +e.target.value })}>{DAYS.map(x => <option key={x} value={x}>{'일월화수목금토'[x]}요일</option>)}</Pick><input type="time" aria-label={`${k} 시각`} value={w.rule[t]} onChange={e => e.target.value && set({ [t]: e.target.value })} /></div>)}</div></Card>}
    </>
  )
}

const Sheet = ({ o, children }: { o: Paper; children?: React.ReactNode }) => (
  <Card><div className="sheet">
    <h2>{o.team} 오더</h2>
    <p>{whenWhere(o)}<br />상대 {o.opponent}</p>
    <table><thead><tr><th>타순</th><th>번호</th><th>이름</th><th>수비</th></tr></thead>
      <tbody>{o.batters.map((p, i) => <tr key={i}><td>{i + 1}</td><td>{p?.no}</td><td>{p?.name}</td><td>{p?.pos}</td></tr>)}
        {'pitcher' in o && <tr><td>투수</td><td>{o.pitcher?.no}</td><td>{o.pitcher?.name}</td><td>투수</td></tr>}</tbody></table>
    {children}
  </div></Card>
)
const Rest = ({ o }: { o: Paper }) => <div className="sheet"><p className="bn"><b>후보</b> {o.bench.map(r => `${r.name}(${r.no})`).join('  ') || '없음'}</p>{o.memo && <p className="bn"><b>메모</b> {o.memo}</p>}</div>

export function Lineup({ seq, want, go }: { seq?: number; want?: string; go: (h: string) => void }) {
  const l = useLeague(), T = useTeam(), can = useCan(), flash = useFlash(), { all, by } = useRoster()
  const ahead = l.games.filter(g => sideOf(g, MY_TEAM) && g.status !== 'done').sort(cmpGame), live = ahead.filter(g => g.status !== 'off')
  const g = l.games.find(x => x.seq === seq && sideOf(x, MY_TEAM)) ?? live.find(x => x.date >= l.today) ?? live[0] ?? ahead[0]
  // 끝난 경기는 보기만 한다
  const coach = can('라인업') && g?.status !== 'done', off = g?.status === 'off'
  const w = useWeek(g), { votes, draft: lu, setLu, final } = w
  const [picked, setStep] = useState<Step>(() => ((COACH as readonly string[]).includes(want ?? '') ? (want as Step) : coach ? (w.state === 'open' && !w.mine && !lu.slots.length ? '투표' : '라인업') : final ? '라인업' : '투표'))
  // 보는 사람을 바꾸면 없는 단계에 남지 않게
  const step: Step = coach || picked !== '출력' ? picked : '라인업'
  const [copied, setCopied] = useState(''), [saved, setSaved] = useState(''), [busy, setBusy] = useState(false)
  const to = (s: Step) => { setStep(s); setCopied(''); setSaved(''); if (s === '출력') warmSave() }
  const came = all.filter(r => votes[r.key] === 'O'), rest = came.filter(r => !people(lu).includes(r.key)), filled = people(lu).length
  const order = useOrder(g, lu, rest), fixed = useOrder(g, final ?? lu, final ? came.filter(r => !people(final).includes(r.key)) : [])
  const last = useLast(g, k => came.some(r => r.key === k))
  if (!g || !order || !fixed) return <Card><p className="empty">남은 경기 없음</p></Card>
  const opp = g[otherSide(sideOf(g, MY_TEAM)!)], problems = checkLineup(lu)
  const settle = () => { w.confirm(); to('출력'); flash('팀원에게 보임') }
  const wipe = () => { const was = lu; setLu(p => ({ ...emptyLineup(p.dh), memo: p.memo })); flash('라인업 비움', () => setLu(() => was)) }

  const copy = () => { const t = orderText(order); (navigator.clipboard?.writeText(t) ?? Promise.reject()).then(() => setCopied('복사됨'), () => setCopied(t)) }
  const save = (f: Form) => { if (busy) return; setBusy(true); setSaved(''); saveFile(f.file(order), f.make(order)).then(setSaved, () => setSaved('저장 안 됨')).finally(() => setBusy(false)) }
  const line = (warn: string[]) => <p className={'chk' + (warn.length ? '' : ' ok')} role="status">{warn.length ? warn.join(', ') : '모두 채움'}</p>

  const head = (
    <>
      <div className="bar noprint"><Pick aria-label="경기" value={g.seq} onChange={e => go(`lineup/${e.target.value}`)}>{(ahead.includes(g) ? ahead : [g, ...ahead]).map(x => <option key={x.seq} value={x.seq}>{md(x.date)} ({dayOf(x.date)}) {x.time} {T(x[otherSide(sideOf(x, MY_TEAM)!)]).name}{x.status === 'off' ? ' 취소' : ''}</option>)}</Pick><button className="ghost" onClick={() => go(`scout/${opp}`)}><Badge team={T(opp)} size={26} />상대 보기</button></div>
      <div className="bar noprint"><Tabs<Step> items={coach ? COACH : MATE} value={step} onChange={to} /></div>
    </>
  )
  if (step === '투표') return <div>{head}<Ballot w={w} all={all} coach={coach} off={off} onNext={() => to('라인업')} /></div>
  if (step === '라인업' && !coach) return <div>{head}{final ? <div className="grid order"><Sheet o={fixed} /><Card><Rest o={fixed} /></Card></div> : <Card><p className="empty">{g.status === 'done' ? '확정한 라인업 없음' : '아직 확정 전'}</p></Card>}</div>
  if (off) return <div>{head}<Card><p className="empty">취소된 경기</p></Card></div>
  if (step === '출력') return (
    <div>{head}<div className="grid order"><Sheet o={order}><div className="noprint">{line([...((filled || final) && !w.settled ? [final ? '고친 것 확정 전' : '확정 전'] : []), ...problems])}</div></Sheet>
      <div><Card title="팀 공유용"><Rest o={order} />
      <div className="btns noprint"><button className="pri" disabled={!filled || busy} onClick={() => save(TEAM_FORM)}>{busy ? '저장 중' : '엑셀 저장'}</button><button disabled={!filled} onClick={copy}>글자로 복사</button>{typeof window !== 'undefined' && window.self === window.top && <button onClick={() => window.print()}>인쇄</button>}</div>
      {saved && <p className="cnt noprint" role="status">{saved}</p>}
      {copied && <pre className="cp noprint" role="status">{copied}</pre>}
    </Card>
    <Card title="상대팀 제출용" cls="noprint">{LEAGUE_FORM ? <div className="btns"><button className="pri" disabled={!filled || busy} onClick={() => save(LEAGUE_FORM!)}>엑셀 저장</button></div> : <p className="empty">리그 양식 준비 중</p>}</Card></div></div></div>
  )
  return (
    <div>
      {head}
      <div className="grid make">
        <Board lu={lu} set={setLu} came={came} by={by} right={lu.slots.length || lu.pitcher ? <button className="more" onClick={wipe}>비우기</button> : last && people(last).length ? <button className="more link" onClick={() => setLu(p => ({ ...last, memo: p.memo }))}>지난 라인업 가져오기</button> : undefined} />
        <div>
          <Order lu={lu} set={setLu} by={by} foot={line(problems)} />
          <Card title="메모" cls="memo"><textarea aria-label="메모" rows={2} value={lu.memo} onChange={e => setLu(p => ({ ...p, memo: e.target.value }))} /></Card>
          <div className="btns"><button className="pri" disabled={!filled || w.settled} onClick={settle}>{w.settled ? '확정됨' : final ? '다시 확정하기' : '확정하기'}</button></div>
        </div>
      </div>
    </div>
  )
}
