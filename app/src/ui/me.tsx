import { useState } from 'react'
import oldGames from '../../../data/games.json'
import routineJson from '../../../data/routine.json'
import { ip, pitRates, f2 } from '../core/stats'
import { Card, Kpis, Tabs, dayOf, md } from './bits'
import { MY_KEY, Player } from './screens'
import { useStored } from './store'

type Mark = 'O' | 'T' | 'X'
export interface Note { id: string; date: string; opponent: string; score: string; line: string; good: string[]; bad: string; review: { topic: string; status: Mark | ''; eval: string }[]; next: string[] }
interface Old { id: number; date: string; opponent: string; score: string; teamResult: string; pitching: null | { role: string; decision: string; inn: string; outs: number; pitch: number; batters: number; hit: number; bb: number; hbp: number; so: number; er: number; r: number; good: string | null; feedback: string | null; review?: { topic: string; status: string; eval: string }[]; next?: string[] }; batting: null | { ab: number; hit: number; rbi: number; feedback: string | null } }
interface Item { name: string; sets: string; points: string[] }
const MARK: Record<Mark, string> = { O: '됨', T: '하는 중', X: '안 됨' }
const old = oldGames as unknown as Old[]
const routine = routineJson as Record<string, { note: string | null; items: Item[] }>

const fromOld = (g: Old): Note => ({
  id: 'old' + g.id, date: g.date, opponent: g.opponent, score: g.score.replace('-', ':'),
  line: [g.pitching && `${g.pitching.role} ${g.pitching.inn}이닝 ${g.pitching.er}자책 ${g.pitching.so}삼진`, g.batting && `${g.batting.ab}타수 ${g.batting.hit}안타 ${g.batting.rbi}타점`].filter(Boolean).join(' · '),
  good: (g.pitching?.good ?? '').split('\n').filter(Boolean),
  bad: [g.pitching?.feedback, g.batting?.feedback].filter(Boolean).join('\n'),
  review: (g.pitching?.review ?? []) as Note['review'], next: g.pitching?.next ?? [],
})
const OLD = old.map(fromOld)

export function Me({ tab, go }: { tab?: string; go: (h: string) => void }) {
  const t = (['기록', '일지', '루틴'] as const).find(x => x === tab) ?? '기록'
  return <div><div className="bar"><Tabs items={['기록', '일지', '루틴'] as const} value={t} onChange={v => go('me/' + v)} /></div>
    {t === '기록' ? <Player id={MY_KEY} go={go} bare /> : t === '일지' ? <Journal /> : <Routine />}</div>
}

const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const tidy = (n: Note): Note => ({ ...n, opponent: n.opponent.trim(), good: n.good.map(x => x.trim()).filter(Boolean), next: n.next.map(x => x.trim()).filter(Boolean) })

function Journal() {
  const [mine, setMine] = useStored<Note[]>('journal', [])
  const all = [...mine, ...OLD].sort((a, b) => b.date.localeCompare(a.date))
  const [open, setOpen] = useState<string | null>(all[0]?.id ?? null)
  const [draft, setDraft] = useState<Note | null>(null)
  const [sure, setSure] = useState<string | null>(null)
  const p = old.flatMap(g => (g.pitching ? [g.pitching] : []))
  const sum = p.reduce((a, x) => ({ outs: a.outs + x.outs, bf: a.bf + x.batters, np: a.np + x.pitch, h: a.h + x.hit, hr: 0, bb: a.bb + x.bb + x.hbp, so: a.so + x.so, r: a.r + x.r, er: a.er + x.er }), { outs: 0, bf: 0, np: 0, h: 0, hr: 0, bb: 0, so: 0, r: 0, er: 0 })
  const start = () => { const last = all.find(n => n.next.length); setDraft({ id: 'n' + Date.now(), date: localDay(), opponent: '', score: '', line: '', good: [], bad: '', review: (last?.next ?? []).map(topic => ({ topic, status: '', eval: '' })), next: [] }) }
  if (draft) return <NoteForm d={draft} set={setDraft} save={() => { setMine(m => [tidy(draft), ...m.filter(x => x.id !== draft.id)]); setOpen(draft.id); setDraft(null) }} close={() => setDraft(null)} />
  return (
    <div className="grid">
      <div><Card title="2026 투구"><Kpis items={[['방어율', f2(pitRates(sum).era), 'mint'], ['이닝', ip(sum.outs)], ['삼진', String(sum.so)], ['4사구', String(sum.bb)]]} /></Card>
        <div className="btns"><button className="pri" onClick={start}>경기 돌아보기</button></div></div>
      <Card title="경기일지" flush><ul className="jr">{all.map(n => (
        <li key={n.id}><button aria-expanded={open === n.id} onClick={() => setOpen(open === n.id ? null : n.id)}><span><b>{n.opponent || '상대'}</b><small>{md(n.date)} ({dayOf(n.date)}) · {n.line}</small></span><em>{n.score}</em></button>
          {open === n.id && <div className="jd">
            {n.good.length > 0 && <><h3>잘된 점</h3><ul>{n.good.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
            {n.bad && <><h3>돌아보기</h3><p>{n.bad}</p></>}
            {n.review.length > 0 && <><h3>지난 숙제</h3><ul className="rv">{n.review.map((r, i) => <li key={i}><span className={'mk ' + r.status}>{r.status ? MARK[r.status as Mark] ?? r.status : '-'}</span><div>{r.topic}{r.eval && <small>{r.eval}</small>}</div></li>)}</ul></>}
            {n.next.length > 0 && <><h3>다음 숙제</h3><ul>{n.next.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
            {n.id.startsWith('n') && <div className="btns"><button onClick={() => setDraft(n)}>고치기</button>{sure === n.id ? <button className="del" onClick={() => setMine(m => m.filter(x => x.id !== n.id))}>정말 지우기</button> : <button onClick={() => setSure(n.id)}>지우기</button>}</div>}
          </div>}</li>
      ))}</ul></Card>
    </div>
  )
}

function NoteForm({ d, set, save, close }: { d: Note; set: (n: Note) => void; save: () => void; close: () => void }) {
  const lines = (s: string) => s.split('\n')
  return (
    <Card title="경기 돌아보기">
      <div className="fm">
        <label>날짜<input type="date" value={d.date} onChange={e => set({ ...d, date: e.target.value })} /></label>
        <label>상대<input value={d.opponent} onChange={e => set({ ...d, opponent: e.target.value })} /></label>
        <label>점수<input value={d.score} placeholder="7:5" onChange={e => set({ ...d, score: e.target.value })} /></label>
        <label>내 기록<input value={d.line} placeholder="선발 3.0이닝 2자책 4삼진" onChange={e => set({ ...d, line: e.target.value })} /></label>
      </div>
      {d.review.length > 0 && <fieldset><legend>지난 숙제</legend>{d.review.map((r, i) => (
        <div className="hw" key={i}><span>{r.topic}</span><div className="seg">{(['O', 'T', 'X'] as Mark[]).map(m => <button key={m} aria-pressed={r.status === m} className={r.status === m ? 'on ' + m : ''} onClick={() => set({ ...d, review: d.review.map((x, n) => (n === i ? { ...x, status: x.status === m ? '' : m } : x)) })}>{MARK[m]}</button>)}</div></div>
      ))}</fieldset>}
      <div className="fm one">
        <label>잘된 점<textarea rows={3} value={d.good.join('\n')} onChange={e => set({ ...d, good: lines(e.target.value) })} /></label>
        <label>돌아보기<textarea rows={3} value={d.bad} onChange={e => set({ ...d, bad: e.target.value })} /></label>
        <label>다음 숙제<textarea rows={3} value={d.next.join('\n')} onChange={e => set({ ...d, next: lines(e.target.value) })} /></label>
      </div>
      <div className="btns"><button className="pri" disabled={!d.date || !d.opponent.trim()} onClick={save}>저장</button><button onClick={close}>닫기</button></div>
    </Card>
  )
}

const WEEK = ['월', '화', '수', '목', '금', '토', '일'] as const
function Routine() {
  const now = new Date()
  const today = WEEK[(now.getDay() + 6) % 7]
  const stamp = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`
  const [day, setDay] = useState<(typeof WEEK)[number]>(today)
  const [done, setDone] = useStored<string[]>('routine-' + stamp, [])
  const r = routine[day]
  return (
    <Card flush><Tabs items={WEEK} value={day} onChange={setDay} />
      {r.note && <p className="rnote">{r.note}</p>}
      <ul className="rt">{r.items.map(i => (
        <li key={i.name}><label>{day === today && <input type="checkbox" checked={done.includes(i.name)} onChange={() => setDone(d => (d.includes(i.name) ? d.filter(x => x !== i.name) : [...d, i.name]))} />}<b>{i.name}</b><span>{i.sets}</span></label><ul>{i.points.map((p, n) => <li key={n}>{p}</li>)}</ul></li>
      ))}</ul>
    </Card>
  )
}
