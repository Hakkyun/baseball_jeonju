import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type SelectHTMLAttributes } from 'react'
import type { Game, League, Team } from '../core/types'
import { otherSide, resultOf, sideOf, type Result } from '../core/stats'

export const LeagueCtx = createContext<League>(null as unknown as League)
export const useLeague = () => useContext(LeagueCtx)
export const useTeam = () => { const l = useLeague(); return (id: string): Team => l.teams.find(t => t.id === id) ?? { id, name: id, short: id.slice(0, 1), color: '#7a7266' } }

const DAY = '일월화수목금토'
export const dayOf = (d: string) => DAY[new Date(d + 'T00:00:00Z').getUTCDay()]
export const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8)}`
export const daysTo = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5)

export function Badge({ team, size = 28 }: { team: Team; size?: number }) {
  return (
    <svg className="bdg" width={size} height={size} viewBox="0 0 32 32" role="img" aria-label={team.name}>
      <path d="M16 2 29 6v11c0 7-5.500 11-13 13.500C8.500 28 3 24 3 17V6z" fill={team.color} />
      <text x="16" y="20.500" textAnchor="middle" fontSize={team.short.length > 1 ? 11 : 13} fontWeight="800" fill={team.id === 'rs' ? '#0F3A2D' : '#fff'}>{team.short}</text>
    </svg>
  )
}

/** 색 머리말 위에 놓는 흰 방패 */
export const Shield = ({ text }: { text: string }) => (
  <svg className="bdg" width="52" height="52" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2 29 6v11c0 7-5.500 11-13 13.500C8.500 28 3 24 3 17V6z" fill="#fff" /><text x="16" y="20.500" textAnchor="middle" fontSize="12" fontWeight="800" fill="#2A2320">{text}</text></svg>
)

export const Res = ({ r }: { r: Result }) => <span className={'res ' + (r === '승' ? 'w' : r === '패' ? 'l' : 'd')}>{r}</span>
export const Form = ({ form }: { form: Result[] }) => <span className="form">{form.map((r, i) => <Res key={i} r={r} />)}</span>

export function Tabs<T extends string>({ items, value, onChange }: { items: readonly T[]; value: T; onChange: (v: T) => void }) {
  return <div className="tabs" role="tablist">{items.map(i => <button key={i} role="tab" aria-selected={i === value} className={i === value ? 'on' : ''} onClick={() => onChange(i)}>{i}</button>)}</div>
}

export const Card = ({ title, right, children, flush, cls }: { title?: string; right?: ReactNode; children: ReactNode; flush?: boolean; cls?: string }) => (
  <section className={'card' + (flush ? ' flush' : '') + (cls ? ' ' + cls : '')}>{title && <header><h2>{title}</h2>{right}</header>}{children}</section>
)

/** 글자와 화살표 자리를 브라우저에 맡기지 않는다. */
export const Pick = ({ className = '', ...p }: SelectHTMLAttributes<HTMLSelectElement>) => (
  <span className={'pick ' + className}><select {...p} /><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.500 4.500 6 8l3.500-3.500" fill="none" stroke="#766D62" strokeWidth="1.600" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
)

/** 옆으로 더 있으면 오른쪽 끝을 흐리고 화살표를 보인다. 끝까지 밀면 사라진다. */
export function Scroll({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const see = () => setMore(el.scrollWidth - el.clientWidth - el.scrollLeft > 4)
    see()
    el.addEventListener('scroll', see, { passive: true })
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(see)
    ro?.observe(el)
    return () => { el.removeEventListener('scroll', see); ro?.disconnect() }
  }, [])
  return (
    <div className={'slide' + (more ? ' more-right' : '')}>
      <div className="scroll" ref={box}>{children}</div>
      <button className="next-col" tabIndex={-1} aria-hidden="true" onClick={() => box.current?.scrollBy({ left: 138, behavior: 'smooth' })}><svg viewBox="0 0 12 12"><path d="M4.500 2.500 8 6l-3.500 3.500" fill="none" stroke="#0B7A58" strokeWidth="1.600" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
    </div>
  )
}

export function Kpis({ items }: { items: [label: string, value: string, tone?: string][] }) {
  return <div className="kpis">{items.map(([l, v, t]) => <div key={l}><b className={t}>{v}</b><span>{l}</span></div>)}</div>
}

export interface Col<R> { id: string; label: string; fixed?: boolean; w?: number; val: (r: R) => number | null; show: (r: R) => ReactNode; /** 낮을수록 좋은 비율 */ low?: boolean; rate?: boolean; /** 등수를 매기지 않는 합계 */ plain?: boolean }
interface TableProps<R> { rows: R[]; cols: Col<R>[]; rowKey: (r: R) => string; name: (r: R) => ReactNode; me?: (r: R) => boolean; onRow?: (r: R) => void; sort?: string; qualified?: (r: R) => boolean; rank?: boolean; head?: string }

/** 이름과 핵심 열은 왼쪽에 붙고 나머지는 옆으로 민다. PC에서는 전부 펼쳐진다. */
export function StatTable<R>({ rows, cols, rowKey, name, me, onRow, sort, qualified, rank = true, head = '선수' }: TableProps<R>) {
  const start = sort ? { id: sort, dir: cols.find(c => c.id === sort)?.low ? 1 : -1 } : null
  const [by, setBy] = useState<{ id: string; dir: number } | null>(start)
  const col = by && cols.find(c => c.id === by.id)
  const sorted = useMemo(() => {
    if (!by || !col) return rows
    const q = (r: R) => (col.rate && qualified && !qualified(r) ? 1 : 0)
    return [...rows].sort((a, b) => {
      const d = q(a) - q(b)
      if (d) return d
      const x = col.val(a), y = col.val(b)
      if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1
      return (x - y) * by.dir
    })
  }, [rows, by, col, qualified])
  const click = (c: Col<R>) => setBy(p => {
    const first = c.low ? 1 : -1
    return p?.id !== c.id ? { id: c.id, dir: first } : p.dir === first ? { id: c.id, dir: -first } : null
  })
  const best = by && col && !col.plain && by.dir === (col.low ? 1 : -1)
  const ranks: number[] = []
  if (col) sorted.forEach((r, i) => ranks.push(i && col.val(r) === col.val(sorted[i - 1]) ? ranks[i - 1] : i + 1))
  let left = rank ? 118 : 96
  const stick = cols.map(c => { if (!c.fixed) return undefined; const l = left; left += c.w ?? 46; return l })
  const lastFixed = cols.map(c => !!c.fixed).lastIndexOf(true)
  return (
    <Scroll>
      <table className="st">
        <thead><tr>
          {rank && <th className="rk stick" style={{ left: 0 }} />}
          <th className="nm stick" style={{ left: rank ? 30 : 0 }}>{head}</th>
          {cols.map((c, i) => (
            <th key={c.id} className={(c.fixed ? 'stick ' : '') + (i === lastFixed ? 'edge ' : '') + (by?.id === c.id ? 'sorted' : '')} style={c.fixed ? { left: stick[i], width: c.w, minWidth: c.w, maxWidth: c.w } : undefined} aria-sort={by?.id === c.id ? (by.dir < 0 ? 'descending' : 'ascending') : undefined}>
              <button onClick={() => click(c)}>{c.label}<i>{by?.id === c.id ? (by.dir < 0 ? '▾' : '▴') : ''}</i></button>
            </th>
          ))}
        </tr></thead>
        <tbody>{sorted.map((r, n) => {
          const counted = !(col?.rate && qualified && !qualified(r))
          return (
            <tr key={rowKey(r)} className={(me?.(r) ? 'me ' : '') + (onRow ? 'go' : '')} onClick={onRow && (() => onRow(r))}>
              {rank && <td className="rk stick" style={{ left: 0 }}><span className={best && counted && col!.val(r) !== null && ranks[n] <= 3 ? 'm m' + ranks[n] : ''}>{!best || !counted ? '' : ranks[n]}</span></td>}
              <td className="nm stick" style={{ left: rank ? 30 : 0 }}>{onRow ? <button onClick={e => { e.stopPropagation(); onRow(r) }}>{name(r)}</button> : name(r)}</td>
              {cols.map((c, i) => <td key={c.id} className={(c.fixed ? 'stick ' : '') + (i === lastFixed ? 'edge ' : '') + (by?.id === c.id ? 'sorted' : '')} style={c.fixed ? { left: stick[i] } : undefined}>{c.show(r)}</td>)}
            </tr>
          )
        })}</tbody>
      </table>
    </Scroll>
  )
}

export function GameRow({ g, team, go }: { g: Game; team?: string; go: (h: string) => void }) {
  const T = useTeam()
  const left = team && sideOf(g, team) ? sideOf(g, team)! : 'away'
  const right = otherSide(left)
  const r = team ? resultOf(g, team) : null
  const done = g.status === 'done'
  const cls = (s: 'home' | 'away') => 'sc' + (done && g.score[s] < g.score[otherSide(s)] ? ' lose' : '')
  return (
    <button className="grow" onClick={() => go(`game/${g.seq}`)}>
      <span className="gt"><span>{md(g.date)} ({dayOf(g.date)}) {g.time} · {g.venue}</span>{r ? <Res r={r} /> : <em>{done ? '' : '예정'}</em>}</span>
      <span className="gm">
        <span className="tm"><Badge team={T(g[left])} /><b>{T(g[left]).name}</b></span>
        {done ? <span className="pt"><i className={cls(left)}>{g.score[left]}</i><u>:</u><i className={cls(right)}>{g.score[right]}</i></span> : <span className="pt"><u>vs</u></span>}
        <span className="tm r"><b>{T(g[right]).name}</b><Badge team={T(g[right])} /></span>
      </span>
    </button>
  )
}
