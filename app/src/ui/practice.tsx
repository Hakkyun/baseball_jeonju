import { useState } from 'react'
import warmup from '../core/warmup.json'
import batting from '../core/batting.json'
import routineJson from '../../../data/routine.json'
import { Card, Tabs } from './bits'
import { useStored, useTab } from './store'

interface Item { name: string; sets: string; points: string[] }
const routine = routineJson as Record<string, { note: string | null; items: Item[] }>
export const WEEK = ['월', '화', '수', '목', '금', '토', '일'] as const
export type Day = (typeof WEEK)[number]
export const todayName = (): Day => WEEK[(new Date().getDay() + 6) % 7]
const stamp = () => { const n = new Date(); return `${n.getFullYear()}-${n.getMonth() + 1}-${n.getDate()}` }
export const dayRoutine = (d: Day) => routine[d]
export function useRoutineDone() {
  const [done, setDone] = useStored<string[]>('routine-' + stamp(), [])
  return [done, (n: string) => setDone(d => (d.includes(n) ? d.filter(x => x !== n) : [...d, n]))] as const
}

function Weekly() {
  const today = todayName()
  const [day, setDay] = useState<Day>(today)
  const [done, flip] = useRoutineDone()
  const [open, setOpen] = useState<string | null>(null)
  const r = routine[day]
  return (
    <Card flush>
      <div className="week" role="tablist">{WEEK.map(d => <button key={d} role="tab" aria-selected={d === day} className={d === day ? 'on' : ''} onClick={() => { setDay(d); setOpen(null) }}>{d}<i>{d === today ? '오늘' : ''}</i></button>)}</div>
      <p className="rnote"><b>{day}요일</b>{r.note}</p>
      <ul className="rt">{r.items.map(i => (
        <li key={i.name}><div className="rh">
          {day === today && <input type="checkbox" aria-label={i.name} checked={done.includes(i.name)} onChange={() => flip(i.name)} />}
          <button aria-expanded={open === i.name} onClick={() => setOpen(open === i.name ? null : i.name)}><b>{i.name}</b><span>{i.sets}</span><Chev open={open === i.name} /></button></div>
          {open === i.name && <ul>{i.points.map((p, n) => <li key={n}>{p}</li>)}</ul>}</li>
      ))}</ul>
    </Card>
  )
}
const Chev = ({ open }: { open: boolean }) => <svg className={'chev' + (open ? ' up' : '')} viewBox="0 0 12 12" aria-hidden="true"><path d="M2.500 4.500 6 8l3.500-3.500" fill="none" stroke="#766D62" strokeWidth="1.600" strokeLinecap="round" strokeLinejoin="round" /></svg>

type Move = (typeof warmup)['moves'][keyof (typeof warmup)['moves']]
const MOVES = warmup.moves as unknown as Record<string, Move>
const TONE: Record<string, string> = { 조깅: 't0', '동적 스트레칭': 't1', '정적 스트레칭': 't2', 활성화: 't3', 재거밴드: 't3', 캐치볼: 't1', '불펜 피칭': 't4' }
function Warm({ kind }: { kind: 'full' | 'short' }) {
  const { rows, after } = warmup[kind]
  const last = rows[rows.length - 1]
  const end = parseInt(last.len.replace(/\D/g, ''))
  const till = (i: number) => rows[i + 1]?.at ?? end
  const [open, setOpen] = useState('')
  return (
    <><Card flush>
      <div className="tbar" aria-hidden="true">{rows.map((r, i) => <span key={i} className={TONE[r.name]} style={{ flexGrow: till(i) - r.at }}>{r.at}</span>)}<em>{end}분</em></div>
      <ol className="wu">{rows.map((r, i) => (
        <li key={i}><span className={'wt ' + TONE[r.name]}>{r.at}–{till(i)}<small>분</small></span>
          <div><b>{r.name}</b>{r.note.map(n => <p key={n}>{n}</p>)}
            {r.moves.length > 0 && <div className="chips">{r.moves.map(m => m.to
              ? <button key={m.name} aria-expanded={open === i + m.name} onClick={() => setOpen(open === i + m.name ? '' : i + m.name)}>{m.name}</button>
              : <span key={m.name}>{m.name}</span>)}</div>}
            {r.moves.map(m => m.to && open === i + m.name && <MoveBox key={m.name} m={MOVES[m.to]} />)}
          </div></li>
      ))}</ol>
    </Card>
    <Card title="불펜 뒤 등판 전"><ul className="dots">{after.map(a => <li key={a}>{a}</li>)}</ul></Card></>
  )
}
const MoveBox = ({ m }: { m: Move }) => (
  <div className="mv"><h3>{m.name}</h3>{m.head && <p>{m.head}</p>}<ol>{m.steps.map(([n, t]) => <li key={n}><i>{n}</i><span>{t}</span></li>)}</ol>{m.tip && <p className="tip">{m.tip}</p>}</div>
)

const KIND = ['주간', '정규 50분', '약식 30분'] as const
export function Routine() {
  const [k, setK] = useTab<(typeof KIND)[number]>('routine', '주간')
  return <div className="narrow"><div className="bar"><Tabs items={KIND} value={k} onChange={setK} /></div>{k === '주간' ? <Weekly /> : <Warm key={k} kind={k === '정규 50분' ? 'full' : 'short'} />}</div>
}

/** 타격 기본기. 증상을 누르면 그 자리에서 동작이 펼쳐진다. */
export function Drills() {
  const [open, setOpen] = useTab('drill', 0)
  const d = batting[open]
  return (
    <div className="grid drill">
      <Card title="타격 기본기" flush><ol className="dl">{batting.map((x, i) => <li key={x.en}><button aria-pressed={i === open} className={i === open ? 'on' : ''} onClick={() => setOpen(i)}><b>{x.title}</b><small>{x.tag}</small></button></li>)}</ol></Card>
      <Card title={d.title} flush right={<span className="cnt en">{d.en}</span>}>
        <div className="ds">{d.steps.map(s => (
          <section key={s.name}><h3>{s.name.replace(/^STEP (\d) · /, '$1. ')}</h3>
            <ol>{s.do.map((t, i) => <li key={i}>{t}</li>)}</ol>
            {s.key.length > 0 && <ul className="key">{s.key.map((t, i) => <li key={i}>{t}</li>)}</ul>}</section>
        ))}
          <section><h3>연습 순서</h3><ol className="ord">{d.order.map((t, i) => <li key={i}><i>{i + 1}</i><span>{t}</span></li>)}</ol>{d.note && <p>{d.note}</p>}</section></div>
      </Card>
    </div>
  )
}
