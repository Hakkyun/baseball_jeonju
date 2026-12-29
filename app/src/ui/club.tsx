import { useState } from 'react'
import { accept, apply, comeBack, holder, lastChief, leave, nextSeason, patch, sameAs, setTitle, TITLES, type Club, type Member, type Title } from '../core/club'
import { comma, emptyMoney, nextYear, toMoney, totals } from '../core/dues'
import { MY_TEAM } from '../core/sample'
import { Badge, Card, Panel, Pick, useLeague, useTeam } from './bits'
import { POSITIONS } from '../core/lineup'
import { change, read, useStored } from './store'
import { useCan, useClub, useFlash, useKeyOf, useMe, useRoster, useToday } from './team'

const digits = (s: string) => s.replace(/\D/g, '').slice(0, 3)
const role = (m: Member) => m.titles.join(', ') || (m.state === '팀원' ? '' : m.state)

/** 한 사람의 번호, 직책, 쉬기와 나가기. 단장만 연다. */
function Edit({ id, close }: { id: string; close: () => void }) {
  const { club, setClub } = useClub(), flash = useFlash(), today = useToday(), m = club.members.find(x => x.id === id)!
  const [no, setNo] = useState(m.no), [sure, setSure] = useState(false), clash = holder(club, no, { id }), only = lastChief(club, id), gone = m.state === '탈퇴'
  const undo = (was: Club) => () => setClub(() => was)
  const number = (v: string) => { const n = digits(v); setNo(n); if (n && !holder(club, n, { id })) setClub(c => patch(c, id, { no: n })) }
  const out = () => { if (!sure) return setSure(true); const was = club; setClub(c => leave(c, id, today)); close(); flash(`${m.name} 탈퇴`, undo(was)) }
  return (
    <Panel title={m.name} close={close}>
      {gone ? <div className="btns"><button className="pri" onClick={() => { const was = club; setClub(c => comeBack(c, id, today)); close(); flash(`${m.name} 다시 입단`, undo(was)) }}>다시 입단</button></div> : <>
        <div className="fields"><label><span>등번호</span><span className="txt"><input aria-label="등번호" inputMode="numeric" value={no} onChange={e => number(e.target.value)} /></span></label></div>
        <p className="chk" role="status">{clash ? `${no}번은 ${clash.name}` : !no ? '번호를 적어야 바뀜' : ''}</p>
        <h3>직책</h3>
        <div className="four">{TITLES.map(t => { const on = m.titles.includes(t); return <button key={t} className={'tog' + (on ? ' on' : '')} aria-pressed={on} disabled={on && t === '단장' && only} onClick={() => setClub(c => setTitle(c, id, t, !on))}>{t}</button> })}</div>
        <div className="btns"><button aria-pressed={m.state === '휴식'} className={m.state === '휴식' ? 'on' : ''} onClick={() => setClub(c => patch(c, id, { state: m.state === '휴식' ? '팀원' : '휴식' }))}>{m.state === '휴식' ? '쉬는 중' : '쉬기'}</button><button className={sure ? 'no' : ''} disabled={only} onClick={out}>{sure ? '정말 탈퇴' : '탈퇴'}</button></div>
        {only && <p className="chk">단장을 먼저 넘겨야 함</p>}
      </>}
    </Panel>
  )
}

/** 선수단의 명단. 모두가 보고 단장이 고친다. */
export function Members({ go }: { go: (h: string) => void }) {
  const { club, setClub, seasons, league, see } = useClub(), can = useCan(), flash = useFlash(), today = useToday(), of = useKeyOf(), { every } = useRoster(), me = useMe()
  const [open, setOpen] = useState(''), [name, setName] = useState(''), [no, setNo] = useState(''), [said, setSaid] = useState('')
  const boss = can('팀'), asks = club.members.filter(m => m.state === '신청'), clash = no ? holder(club, no) : undefined
  const rank = (m: Member) => (m.state === '탈퇴' ? 20 : m.state === '휴식' ? 10 : m.titles.length ? TITLES.indexOf(m.titles[0]) : 5)
  const rows = every.map(r => r.member!).sort((a, b) => rank(a) - rank(b)), now = rows.filter(m => m.state !== '탈퇴')
  const undo = () => { const was = club; return () => setClub(() => was) }
  const yes = (m: Member) => { flash(`${m.name} 입단`, undo()); setClub(c => accept(c, m.id, MY_TEAM, today).club) }
  const no_ = (m: Member) => { flash(`${m.name} 신청 거절`, undo()); setClub(c => ({ ...c, members: c.members.filter(x => x.id !== m.id) })) }
  const add = () => { const p = { name: name.trim(), no, pos: '' }; flash(`${p.name} 추가`, undo()); setClub(c => { const a = apply(c, MY_TEAM, p); return accept(a.club, a.id, MY_TEAM, today).club }); setName(''); setNo('') }
  const link = () => { const url = typeof location === 'undefined' ? '' : location.href.split('#')[0] + '#/join'; (navigator.clipboard?.writeText(url) ?? Promise.reject()).then(() => setSaid('복사됨'), () => setSaid('복사 안 됨')) }
  const fresh = club.before && club.year > club.before.year && untouched(club.year)
  const back = () => { const was = club, b = club.before!; setClub(() => ({ year: b.year, members: b.members })); flash(`${b.year} 시즌으로 되돌림`, () => setClub(() => was)) }
  return (
    <>
      {boss && asks.length > 0 && <div className="asks"><h3>입단 신청 {asks.length}명</h3><ul className="lines">{asks.map(m => <li key={m.id}><b>{m.name} {m.no}번{m.pos && `, ${m.pos}`}{sameAs(club, m)?.state === '탈퇴' && ', 전에 있던 팀원'}</b><button className="tog" onClick={() => no_(m)}>거절</button><button className="tog yes" onClick={() => yes(m)}>승인</button></li>)}</ul></div>}
      <ul className="roll">{rows.map(m => <li key={m.id} className={(m.state === '탈퇴' ? 'gone' : '') + (m.id === me?.id ? ' me' : '')}><button className="row" onClick={() => (boss ? setOpen(m.id) : go('player/' + encodeURIComponent(of(m))))}><span className="no">{m.no}</span><span className="tx"><b>{m.name}</b><small>{m.pos}</small></span><span className="v"><small>{role(m)}</small></span></button></li>)}</ul>
      <p className="cap">지금 {now.length}명</p>
      {boss && <div className="asks"><h3>팀원 추가</h3><div className="three"><input aria-label="이름" placeholder="이름" value={name} onChange={e => setName(e.target.value)} /><input aria-label="번호" placeholder="등번호" inputMode="numeric" value={no} onChange={e => setNo(digits(e.target.value))} /><button className="tog" disabled={!name.trim() || !no || !!clash} onClick={add}>추가</button></div><p className="chk" role="status">{clash ? `${no}번은 ${clash.name}` : ''}</p>
        <div className="btns"><button onClick={link}>{said || '초대 링크 복사'}</button></div></div>}
      {(boss || seasons.length > 1) && <div className="asks"><h3>시즌</h3><div className="btns"><span className="wide"><Pick aria-label="보는 시즌" value={league.season} onChange={e => see(+e.target.value === club.year ? null : +e.target.value)}>{seasons.map(y => <option key={y} value={y}>{y} 시즌</option>)}</Pick></span>{boss && (fresh ? <button onClick={back}>시작 되돌리기</button> : <button onClick={() => go('season')}>새 시즌</button>)}</div></div>}
      {open && club.members.some(m => m.id === open) && <Edit id={open} close={() => setOpen('')} />}
    </>
  )
}

/** 새 시즌에 아직 아무것도 적지 않았는가 */
const untouched = (year: number) => { const m = toMoney(read<unknown>(`money-${year}`, null)), s = read<{ added?: { season: number }[] } | null>('schedule', null); return !Object.values(m.paid).flat().some(Boolean) && !m.spends.length && !m.incomes.length && !s?.added?.some(a => a.season === year) }

/** 새 시즌 준비. 명단, 직책, 이월금을 한 화면에서 보고 시작한다. */
export function Season({ go }: { go: (h: string) => void }) {
  const { club, setClub, see } = useClub(), l = useLeague(), can = useCan(), flash = useFlash(), { all } = useRoster()
  const [out, setOut] = useState<string[]>([]), [posts, setPosts] = useState<Partial<Record<Title, string>>>({})
  const [raw] = useStored<unknown>(`money-${club.year}`, l.money ?? emptyMoney()), money = toMoney(raw), next = club.year + 1
  if (!can('팀')) return <Card><p className="empty">단장만 볼 수 있음</p></Card>
  const now = (t: Title) => posts[t] ?? club.members.find(m => m.titles.includes(t) && m.state !== '탈퇴')?.id ?? ''
  const start = () => {
    const was = club, old = read<unknown>(`money-${next}`, null)
    change<unknown>(`money-${next}`, null, () => nextYear(money)); setClub(c => nextSeason(c, out, posts)); see(null); go('')
    flash(`${next} 시즌 시작`, () => { setClub(() => was); change<unknown>(`money-${next}`, null, () => old) })
  }
  return (
    <div>
      <Card title={`${next} 시즌 명단`} right={<span className="cnt">{all.length - out.length}명</span>}><div className="pool att pickers">{all.map(r => { const off = out.includes(r.key); return <button key={r.key} className={off ? '' : 'on'} aria-pressed={!off} onClick={() => setOut(off ? out.filter(k => k !== r.key) : [...out, r.key])}><b>{r.name}</b><small>{off ? '쉼' : '함께'}</small></button> })}</div></Card>
      <div className="grid"><Card title="직책"><div className="fields">{TITLES.map(t => <label key={t}><span>{t}</span><Pick aria-label={t} value={now(t)} onChange={e => setPosts({ ...posts, [t]: e.target.value })}>{!now(t) && <option value="">없음</option>}{club.members.filter(m => m.state === '팀원' || m.id === now(t)).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</Pick></label>)}</div></Card>
        <Card title="넘어가는 돈"><dl className="carry"><div><dt>{club.year} 남은 돈</dt><dd>{comma(totals(money).left)}원</dd></div><div><dt>월 회비</dt><dd>{comma(money.fee)}원</dd></div></dl></Card></div>
      <div className="btns"><button className="pri" onClick={start}>{next} 시즌 시작</button><button onClick={() => go('squad')}>그만두기</button></div>
    </div>
  )
}

/** 아직 팀원이 아닌 사람이 보는 화면. 신청, 기다림, 나간 뒤 */
export function Join() {
  const me = useMe(), { club, setClub } = useClub(), T = useTeam(), [id, setId] = useStored<string | null>('join-me', null)
  const [name, setName] = useState(''), [no, setNo] = useState(''), [pos, setPos] = useState(''), n = name.trim(), clash = no ? holder(club, no, { name: n }) : undefined
  const face = (t: string, s: string) => <section className="hero next door"><Badge team={T(MY_TEAM)} size={60} light /><p><b>{t}</b><span>{s}</span></p></section>
  if (me?.state === '탈퇴') return <div>{face('Rising Star', '팀에서 나온 계정')}</div>
  if (me?.state === '신청') return <div>{face(`${me.name} ${me.no}번`, '단장 승인을 기다리는 중')}<div className="btns"><button onClick={() => { setClub(c => ({ ...c, members: c.members.filter(m => m.id !== id) })); setId(null) }}>신청 취소</button></div></div>
  const send = () => { const a = apply(club, MY_TEAM, { name: n, no, pos }); setClub(c => apply(c, MY_TEAM, { name: n, no, pos }).club); setId(a.id) }
  return (
    <div>{face('Rising Star', '입단 신청')}
      <Card title="내 정보"><div className="fields"><label><span>이름</span><span className="txt"><input aria-label="이름" autoComplete="name" value={name} onChange={e => setName(e.target.value)} /></span></label><label><span>등번호</span><span className="txt"><input aria-label="등번호" inputMode="numeric" value={no} onChange={e => setNo(digits(e.target.value))} /></span></label>
        <label><span>포지션</span><Pick aria-label="포지션" value={pos} onChange={e => setPos(e.target.value)}><option value="">나중에</option>{POSITIONS.filter(p => p !== '지명').map(p => <option key={p}>{p}</option>)}</Pick></label></div>
        <p className="chk" role="status">{clash ? `${no}번은 이미 있음` : ''}</p>
        <div className="btns"><button className="pri" disabled={!n || !no || !!clash} onClick={send}>입단 신청</button></div></Card>
      {id && !me && <p className="cap">지난 신청은 받아들여지지 않음</p>}
    </div>
  )
}
