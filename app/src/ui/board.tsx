import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { moveOrder, needed, place, posOf, remove, setDh, whoAt, type Lineup, type Position } from '../core/lineup'
import { f3 } from '../core/stats'
import { Card } from './bits'
import { useDrag } from './drag'
import type { Mate } from './team'

/** 자리마다 판의 가운데. 그림은 292 x 268 */
const SPOT: Record<Position, [number, number]> = { 중견: [146, 26], 좌익: [47, 50], 우익: [245, 50], 유격: [94, 108], '2루': [198, 108], '3루': [47, 166], 투수: [146, 166], '1루': [245, 166], 포수: [146, 240], 지명: [245, 240] }
type Set = (f: (l: Lineup) => Lineup) => void

/** 야구장 자리와 이름 카드. 카드를 끌어 자리에 놓거나, 카드를 누르고 자리를 누른다. */
export function Board({ lu, set, came, by, right }: { lu: Lineup; set: Set; came: Mate[]; by: (k: string) => Mate | undefined; right: ReactNode }) {
  const [pick, setPick] = useState(''), [spot, setSpot] = useState<Position | ''>(''), box = useRef<HTMLDivElement>(null)
  const free = came.filter(r => !posOf(lu, r.key)), sel = pick && came.some(r => r.key === pick) ? pick : '', seat = sel ? posOf(lu, sel) : ''
  const clear = () => { setPick(''); setSpot('') }
  const put = (key: string, pos: Position) => { set(l => place(l, key, pos)); clear() }
  const { drag, bind } = useDrag((x, y) => {
    let best = '', near = Infinity
    box.current?.querySelectorAll<HTMLElement>('[data-pos]').forEach(e => {
      const r = e.getBoundingClientRect(), dx = Math.abs(x - r.left - r.width / 2), dy = Math.abs(y - r.top - r.height / 2)
      if (dx < r.width / 2 + 16 && dy < r.height / 2 + 14 && Math.hypot(dx, dy) < near) { near = Math.hypot(dx, dy); best = e.dataset.pos! }
    })
    if (best) return best
    const t = box.current?.querySelector('[data-tray]')?.getBoundingClientRect()
    return t && x > t.left && x < t.right && y > t.top && y < t.bottom ? 'tray' : ''
  }, (key, over) => { if (over === 'tray') set(l => remove(l, key)); else if (over) set(l => place(l, key, over as Position)); clear() })
  const tapSpot = (pos: Position) => {
    const who = whoAt(lu, pos)
    if (sel && sel !== who) return put(sel, pos)
    if (who) { setSpot(''); return setPick(sel === who ? '' : who) }
    setSpot(spot === pos ? '' : pos)
  }
  const tapCard = (key: string) => {
    if (spot) return put(key, spot)
    if (seat) return put(key, seat)
    setPick(sel === key ? '' : key)
  }
  const held = drag && by(drag.id)
  return (
    <div className="card setup" ref={box}>
      <header><h2>수비 위치</h2><label className="check"><input type="checkbox" checked={lu.dh} onChange={e => { set(l => setDh(l, e.target.checked)); clear() }} /><i><svg viewBox="0 0 22 22" aria-hidden="true"><path d="m6.500 11.500 3 3 6-6.500" fill="none" stroke="#0F3A2D" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" /></svg></i>지명타자</label></header>
      <div className="board">
        <svg viewBox="0 0 292 268" aria-hidden="true"><path fill="#7FDDBC" d="M146 262 5 106C62 -16 230 -16 287 106z" /><path fill="#EDC48F" d="M146 262 66 176C82 90 210 90 226 176z" /><path fill="#7FDDBC" stroke="#fff" strokeWidth="2" d="M146 230 96 180 146 130 196 180z" /></svg>
        {needed(lu.dh).map(pos => {
          const who = whoAt(lu, pos), r = who ? by(who) : undefined, [x, y] = SPOT[pos]
          return <button key={pos} data-pos={pos} className={'seat' + (r ? '' : ' free') + ((who && sel === who) || spot === pos ? ' sel' : '') + (drag?.over === pos ? ' over' : '') + (drag && drag.id === who ? ' away' : '')} style={{ left: `${x / 2.92}%`, top: `${y / 2.68}%` }} aria-label={`${pos} ${r?.name ?? '비어 있음'}`} aria-pressed={(!!who && sel === who) || spot === pos} onClick={() => tapSpot(pos)} {...(who ? bind(who) : {})}><small>{pos}</small>{r && <b className={r.name.length > 4 ? 'long' : ''}>{r.name}</b>}</button>
        })}
      </div>
      <div className={'tray' + (drag?.over === 'tray' && drag && posOf(lu, drag.id) ? ' over' : '')} data-tray="">
        <header><h2>참석 {came.length}명</h2>{seat ? <button className="more link" onClick={() => { set(l => remove(l, sel)); clear() }}>빼기</button> : right}</header>
        {!came.length && <p className="empty">참석한 사람 없음</p>}
        <div className="cards" style={{ '--n': Math.ceil(came.length / 4) } as CSSProperties}>
          {free.map(r => { const i = lu.slots.findIndex(s => s.key === r.key); return <button key={r.key} className={'nc' + (sel === r.key ? ' sel' : '') + (drag?.id === r.key ? ' away' : '')} aria-pressed={sel === r.key} onClick={() => tapCard(r.key)} {...bind(r.key)}><b className={r.name.length > 4 ? 'long' : ''}>{r.name}</b><small>{i < 0 ? r.pos : `${i + 1}번 타자`}</small></button> })}
        </div>
      </div>
      {drag && held && <div className="fly" style={{ transform: `translate(${drag.x}px,${drag.y}px)` }} aria-hidden="true"><b>{held.name}</b></div>}
    </div>
  )
}

const ROW = 56
const Ic = ({ d }: { d: string }) => <svg viewBox="0 0 16 16" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.600" strokeLinecap="round" strokeLinejoin="round" /></svg>
/** 타순. 놓은 순서대로 차고, 오른쪽 손잡이를 끌거나 화살표로 바꾼다. */
export function Order({ lu, set, by, foot }: { lu: Lineup; set: Set; by: (k: string) => Mate | undefined; foot: ReactNode }) {
  const n = lu.slots.length, at = (i: number, dy: number) => Math.max(0, Math.min(n - 1, i + Math.round(dy / ROW)))
  const { drag, bind } = useDrag((_x, _y, d) => String(at(+d.id, d.dy)), (id, over) => set(l => moveOrder(l, +id, +over)))
  const from = drag ? +drag.id : -1, to = drag ? +drag.over : -1
  const slide = (i: number) => (!drag ? undefined : i === from ? { transform: `translateY(${drag.dy}px)`, zIndex: 2 } : { transform: `translateY(${from < i && i <= to ? -ROW : to <= i && i < from ? ROW : 0}px)`, transition: 'transform .15s' })
  const pit = lu.dh && lu.pitcher ? by(lu.pitcher) : undefined
  return (
    <Card title="타순">
      <ol className="lu">{Array.from({ length: 9 }, (_, i) => {
        const s = lu.slots[i], r = s?.key ? by(s.key) : undefined
        return <li key={i} className={(s ? '' : 'none') + (i === from ? ' up' : '')} style={s && slide(i)}><i>{i + 1}</i>{s && <>
          <span className={r ? '' : 'hole'}>{r ? <><b>{r.name}</b><small>{s.pos || '수비 없음'} {f3(r.avg)}</small></> : `${s.pos} 비어 있음`}</span>
          <button aria-label={`${i + 1}번 위로`} disabled={i === 0} onClick={() => set(l => moveOrder(l, i, i - 1))}><Ic d="M8 13V3M4 7l4-4 4 4" /></button><button aria-label={`${i + 1}번 아래로`} disabled={i >= n - 1} onClick={() => set(l => moveOrder(l, i, i + 1))}><Ic d="M8 3v10M4 9l4 4 4-4" /></button>
          <span className="grip" aria-hidden="true" {...bind(String(i), false)}><Ic d="M3 5.500h10M3 8h10M3 10.500h10" /></span></>}</li>
      })}
        {lu.dh && <li className="pit"><i>투</i><span className={pit ? '' : 'hole'}>{pit ? <><b>{pit.name}</b><small>투수</small></> : '투수 비어 있음'}</span></li>}</ol>
      {foot}
    </Card>
  )
}
