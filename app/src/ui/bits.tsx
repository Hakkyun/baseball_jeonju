import { createContext, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type SelectHTMLAttributes } from 'react'
import type { Game, League, Team } from '../core/types'
import { otherSide, resultOf, sideOf, type Result } from '../core/stats'

export const LeagueCtx = createContext<League>(null as unknown as League)
export const useLeague = () => useContext(LeagueCtx)
export const useTeam = () => { const l = useLeague(); return (id: string): Team => l.teams.find(t => t.id === id) ?? { id, name: id, short: id.slice(0, 1), color: '#7a7266' } }

const DAY = '일월화수목금토'
export const dayOf = (d: string) => DAY[new Date(d + 'T00:00:00Z').getUTCDay()]
export const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8)}`
export const daysTo = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5)

const shade = (c: string) => '#' + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * 0.82).toString(16).padStart(2, '0')).join('')
const OUT = 'M16 1.500 29 5.200v11.600c0 7-5.400 11.200-13 13.900C8.400 28 3 23.800 3 16.800V5.200z', HALF = 'M16 1.500 29 5.200v11.600c0 7-5.400 11.200-13 13.900z', RIM = 'M16 4.100 26.700 7.100v9.700c0 5.500-4.200 9-10.700 11.400C9.500 25.800 5.300 22.300 5.300 16.800V7.100z'
function Arms({ size, fill, half, fg, text }: { size: number; fill: string; half: string; fg: string; text: string }) {
  const two = text.length > 1
  return <svg className="bdg" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true"><path d={OUT} fill={fill} /><path d={HALF} fill={half} /><path d={RIM} fill="none" stroke={fg} strokeOpacity=".5" strokeWidth=".9" /><text x="16" y={two ? 19.800 : 20.600} textAnchor="middle" fontSize={two ? 10.500 : 13} fontWeight="700" fill={fg}>{text}</text></svg>
}
/** 팀 방패. 오른쪽 반을 어둡게 하고 안쪽에 가는 테를 둔다. 색 바탕 위의 우리 방패는 light */
export const Badge = ({ team, size = 40, light }: { team: Team; size?: number; light?: boolean }) => <Arms size={size} text={team.short} fill={light ? '#ffffff' : team.color} half={light ? '#E3EFEA' : shade(team.color)} fg={team.id === 'rs' ? '#0F3A2D' : '#ffffff'} />
/** 색 바탕 위에 놓는 등번호 방패 */
export const Shield = ({ text }: { text: string }) => <Arms size={64} text={text} fill="#ffffff" half="#EEF1EF" fg="#1F2421" />

export const Chev = ({ to = 'right' }: { to?: 'right' | 'down' | 'up' }) => <svg className="chev" viewBox="0 0 12 12" aria-hidden="true"><path d={to === 'right' ? 'M4.500 2.500 8 6l-3.500 3.500' : to === 'down' ? 'M2.500 4.500 6 8l3.500-3.500' : 'M2.500 7.500 6 4l3.500 3.500'} fill="none" stroke="currentColor" strokeWidth="1.500" strokeLinecap="round" strokeLinejoin="round" /></svg>
export const More = ({ children = '전체', onClick }: { children?: string; onClick: () => void }) => <button className="more" onClick={onClick}>{children}<Chev /></button>

/** 목록 줄은 이 모양 하나: 앞 그림, 제목과 덧말, 오른쪽 값 */
export const Row = ({ lead, title, sub, value, note, onClick, cls = '' }: { lead?: ReactNode; title: ReactNode; sub?: ReactNode; value?: ReactNode; note?: ReactNode; onClick?: () => void; cls?: string }) => (
  <li className={cls}><button className="row" onClick={onClick}>{lead}<span className="tx"><b>{title}</b>{sub && <small>{sub}</small>}</span>{value !== undefined && <span className="v"><b>{value}</b>{note && <small>{note}</small>}</span>}</button></li>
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
  <span className={'pick ' + className}><select {...p} /><Chev to="down" /></span>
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
      <button className="next-col" tabIndex={-1} aria-hidden="true" onClick={() => box.current?.scrollBy({ left: 138, behavior: 'smooth' })}><Chev /></button>
    </div>
  )
}

export function Kpis({ items }: { items: [label: string, value: string, tone?: string][] }) {
  return <div className="kpis">{items.map(([l, v, t]) => <div key={l}><span>{l}</span><b className={t}>{v}</b></div>)}</div>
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
  // 등수와 이름 열의 폭은 app.css의 --rk, --nm 한 곳에서 정한다
  let left = 0
  const stick = cols.map(c => { if (!c.fixed) return undefined; const l = `calc(var(--rk) + var(--nm) + ${left}px)`; left += c.w ?? 48; return l })
  const lastFixed = cols.map(c => !!c.fixed).lastIndexOf(true)
  return (
    <Scroll>
      <table className={'st' + (rank ? '' : ' nr')}>
        <thead><tr>
          {rank && <th className="rk stick" style={{ left: 0 }} />}
          <th className="nm stick" style={{ left: 'var(--rk)' }}>{head}</th>
          {cols.map((c, i) => (
            <th key={c.id} className={(c.fixed ? 'stick num ' : '') + (i === lastFixed ? 'edge ' : '') + (by?.id === c.id ? 'sorted' : '')} style={c.fixed ? { '--l': stick[i], width: c.w, minWidth: c.w, maxWidth: c.w } as CSSProperties : undefined} aria-sort={by?.id === c.id ? (by.dir < 0 ? 'descending' : 'ascending') : undefined}>
              <button onClick={() => click(c)}>{c.label}<i>{by?.id === c.id ? (by.dir < 0 ? '▾' : '▴') : ''}</i></button>
            </th>
          ))}
        </tr></thead>
        <tbody>{sorted.map((r, n) => {
          const counted = !(col?.rate && qualified && !qualified(r))
          return (
            <tr key={rowKey(r)} className={(me?.(r) ? 'me ' : '') + (onRow ? 'go' : '')} onClick={onRow && (() => onRow(r))}>
              {rank && <td className="rk stick" style={{ left: 0 }}><span className={best && counted && col!.val(r) !== null && ranks[n] <= 3 ? 'm m' + ranks[n] : ''}>{!best || !counted ? '' : ranks[n]}</span></td>}
              <td className="nm stick" style={{ left: 'var(--rk)' }}>{onRow ? <button onClick={e => { e.stopPropagation(); onRow(r) }}>{name(r)}</button> : name(r)}</td>
              {cols.map((c, i) => <td key={c.id} className={(c.fixed ? 'stick num ' : '') + (i === lastFixed ? 'edge ' : '') + (by?.id === c.id ? 'sorted' : '')} style={c.fixed ? { '--l': stick[i] } as CSSProperties : undefined}>{c.show(r)}</td>)}
            </tr>
          )
        })}</tbody>
      </table>
    </Scroll>
  )
}

export const when = (g: Game) => `${md(g.date)} (${dayOf(g.date)}) ${g.time}`
/** 한 팀의 경기는 상대를 앞에, 리그 전체는 두 팀을 마주 놓는다. */
export function GameRow({ g, team, go }: { g: Game; team?: string; go: (h: string) => void }) {
  const T = useTeam(), done = g.status === 'done', open = () => go(`game/${g.seq}`)
  const us = team ? sideOf(g, team) : null
  if (us) {
    const o = T(g[otherSide(us)]), r = resultOf(g, team!)
    return <Row cls="grow" lead={<Badge team={o} />} title={o.name} sub={`${when(g)} ${g.venue}`} value={done ? <>{g.score[us]}:{g.score[otherSide(us)]}{r && <Res r={r} />}</> : <span className={g.status === 'off' ? 'soon off' : 'soon'}>{g.status === 'off' ? '취소' : '예정'}</span>} onClick={open} />
  }
  const lose = (s: 'home' | 'away') => (done && g.score[s] < g.score[otherSide(s)] ? 'lose' : '')
  return (
    <li className="grow"><button className="duel" onClick={open}>
      <span className="tm r"><b>{T(g.away).name}</b><Badge team={T(g.away)} size={28} /></span>
      <span className="mid">{done ? <b><i className={lose('away')}>{g.score.away}</i>:<i className={lose('home')}>{g.score.home}</i></b> : <b>{g.time}</b>}<small>{done ? g.time + ' ' : ''}{g.venue}</small></span>
      <span className="tm"><Badge team={T(g.home)} size={28} /><b>{T(g.home).name}</b></span>
    </button></li>
  )
}

/** 화면 위에 뜨는 판. 바깥, 닫기, Esc로 닫고 뒤 화면은 멈춘다. */
export function Panel({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), end = useRef(close)
  end.current = close
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null, page = document.body.style
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return end.current()
      if (e.key !== 'Tab' || !box.current) return
      const all = [...box.current.querySelectorAll<HTMLElement>('button:not(:disabled),input,select,textarea')], a = all[0], z = all[all.length - 1]
      if (e.shiftKey ? document.activeElement === a || document.activeElement === box.current : document.activeElement === z) { e.preventDefault(); (e.shiftKey ? z : a)?.focus() }
    }
    box.current?.focus(); page.overflow = 'hidden'; addEventListener('keydown', key)
    return () => { removeEventListener('keydown', key); page.overflow = ''; was?.focus?.() }
  }, [])
  return (
    <div className="veil" onClick={e => e.target === e.currentTarget && close()}>
      <div className="panel" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={box}><header><h2>{title}</h2><button className="more" onClick={close}>닫기</button></header>{children}</div>
    </div>
  )
}
