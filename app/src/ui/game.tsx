import { useState } from 'react'
import type { Game } from '../core/types'
import { cmpGame, otherSide, sideOf } from '../core/stats'
import { editGame, move, nextSeq, WHY } from '../core/schedule'
import { MY_TEAM } from '../core/sample'
import { started } from '../core/vote'
import { nowOf } from '../core/clock'
import { Card, md, Panel, useLeague, useTeam } from './bits'
import { change, read } from './store'
import { useCan, useClub, useFlash, useToday } from './team'

interface Note { id: number | string; text: string; date: string }
const notes = (v: unknown): Note[] => (Array.isArray(v) ? v : [])
/** 일정이 바뀌면 공지에 저절로 올라간다. 한 경기에 하나만 */
const post = (g: Game, text: string, date: string) => change<unknown>('notice', [], (v: unknown) => [{ id: `g${g.seq}`, text, date }, ...notes(v).filter(n => n?.id !== `g${g.seq}`)])

function When({ at, set, opp }: { at: { date: string; time: string; venue: string; opp?: string }; set: (v: { date: string; time: string; venue: string; opp?: string }) => void; opp?: boolean }) {
  const l = useLeague(), venues = [...new Set(l.games.map(g => g.venue).filter(Boolean))]
  return (
    <div className="fields">
      {opp && <label><span>상대</span><span className="txt"><input aria-label="상대" list="teams" value={at.opp ?? ''} onChange={e => set({ ...at, opp: e.target.value })} /></span><datalist id="teams">{l.teams.filter(t => t.id !== MY_TEAM).map(t => <option key={t.id} value={t.name} />)}</datalist></label>}
      <label><span>날짜</span><span className="txt"><input type="date" aria-label="날짜" value={at.date} onChange={e => set({ ...at, date: e.target.value })} /></span></label>
      <label><span>시간</span><span className="txt"><input type="time" aria-label="시간" value={at.time} onChange={e => set({ ...at, time: e.target.value })} /></span></label>
      <label><span>구장</span><span className="txt"><input aria-label="구장" list="venues" value={at.venue} onChange={e => set({ ...at, venue: e.target.value })} /></span><datalist id="venues">{venues.map(v => <option key={v} value={v} />)}</datalist></label>
    </div>
  )
}

/** 남은 경기의 일정. 단장과 감독이 취소하고, 새 날짜를 잡는다. */
export function Plan({ g, go }: { g: Game; go: (h: string) => void }) {
  const l = useLeague(), T = useTeam(), can = useCan(), { changes, setGames } = useClub(), flash = useFlash(), today = useToday()
  const [open, setOpen] = useState<'' | '취소' | '일정'>(''), [at, setAt] = useState({ date: g.date, time: g.time, venue: g.venue })
  if (!can('경기') || g.status === 'done') return null
  const name = `${md(g.date)} ${T(g[otherSide(sideOf(g, MY_TEAM)!)]).name}`, off = g.status === 'off'
  const undo = () => { const was = changes, old = read<unknown>('notice', []); return () => { setGames(() => was); change<unknown>('notice', [], () => old) } }
  const late = started({ ...g, status: 'before' }, nowOf(l)), moved = at.date !== g.date || at.time !== g.time, fine = !!at.date && !!at.time && `${at.date}T${at.time}` > nowOf(l)
  const cancel = (why: string) => { flash(`${name} 취소`, undo()); setGames(c => editGame(c, g.seq, { off: why })); post(g, `${name} 경기 취소, ${why}`, today); setOpen('') }
  const revive = () => { flash('취소 되돌림', undo()); setGames(c => editGame(c, g.seq, { off: undefined })); post(g, `${name} 경기 그대로 함`, today) }
  const save = () => { flash('일정 바꿈', undo()); setGames(c => move(c, g, at)); post(g, `${T(g[otherSide(sideOf(g, MY_TEAM)!)]).name} 경기 ${md(at.date)} ${at.time} ${at.venue}`.trim() + (moved ? '로 옮김' : ''), today); setOpen('') }
  const drop = () => { flash(`${name} 지움`, undo()); setGames(c => ({ ...c, added: c.added.filter(a => a.seq !== g.seq) })); go('games') }
  return (
    <>
      <Card title="일정"><div className="btns">{off ? <button className="pri" onClick={() => { setAt({ date: '', time: g.time, venue: g.venue }); setOpen('일정') }}>새 날짜 잡기</button> : <button onClick={() => { setAt({ date: g.date, time: g.time, venue: g.venue }); setOpen('일정') }}>일정 바꾸기</button>}
        {off ? <button disabled={late} onClick={revive}>취소 되돌리기</button> : <button onClick={() => setOpen('취소')}>경기 취소</button>}{g.added && <button onClick={drop}>지우기</button>}</div></Card>
      {open === '취소' && <Panel title="경기 취소" close={() => setOpen('')}><div className="why">{WHY.map(w => <button key={w} className="tog" onClick={() => cancel(w)}>{w}</button>)}</div></Panel>}
      {open === '일정' && <Panel title={off ? '새 날짜 잡기' : '일정 바꾸기'} close={() => setOpen('')}><When at={at} set={setAt} /><div className="btns"><button className="pri" disabled={!fine || (!moved && at.venue === g.venue)} onClick={save}>{moved ? '바꾸고 투표 새로 받기' : '바꾸기'}</button></div></Panel>}
    </>
  )
}

/** 리그 일정에 없는 경기를 넣는다. */
export function AddGame({ go }: { go: (h: string) => void }) {
  const l = useLeague(), can = useCan(), { changes, setGames } = useClub(), flash = useFlash(), today = useToday()
  const [open, setOpen] = useState(false), [at, setAt] = useState<{ date: string; time: string; venue: string; opp?: string }>({ date: '', time: '', venue: '', opp: '' })
  if (!can('경기')) return null
  const opp = (at.opp ?? '').trim(), fine = !!opp && !!at.time && at.date >= today && at.date.startsWith(String(l.season))
  const save = () => { const seq = nextSeq(changes), id = l.teams.find(t => t.name === opp)?.id ?? opp, was = changes; setGames(c => ({ ...c, added: [...c.added, { seq, season: l.season, date: at.date, time: at.time, venue: at.venue.trim(), opp: id }] })); flash(`${md(at.date)} ${opp} 넣음`, () => setGames(() => was)); setOpen(false); go(`game/${seq}`) }
  return <><button className="ghost plus" onClick={() => setOpen(true)}>경기 넣기</button>{open && <Panel title="경기 넣기" close={() => setOpen(false)}><When at={at} set={setAt} opp /><p className="chk" role="status">{at.date && !at.date.startsWith(String(l.season)) ? `${l.season}년 날짜만 됨` : at.date && at.date < today ? '지난 날짜' : ''}</p><div className="btns"><button className="pri" disabled={!fine} onClick={save}>넣기</button></div></Panel>}</>
}
export const nextOf = (games: Game[], today: string) => games.filter(g => sideOf(g, MY_TEAM) && g.status !== 'done' && g.date >= today).sort(cmpGame)
