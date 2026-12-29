import type { Lineup } from './lineup'
import { xlsx, type Cell } from './xlsx'

export interface Person { name: string; no: string; pos: string }
/** 출력에 들어가는 것을 한데 모은다. 어떤 양식이든 여기서 꺼내 쓴다. */
export interface Order {
  team: string; opponent: string; home: boolean
  /** YYYY-MM-DD */ date: string; day: string; time: string; venue: string
  /** 늘 아홉 자리. 빈 자리는 null */ batters: (Person | null)[]
  /** 지명타자를 쓸 때만. 아직 안 정했으면 null */ pitcher?: Person | null
  bench: Person[]; memo: string
}
export function makeOrder(lu: Lineup, game: Omit<Order, 'batters' | 'pitcher' | 'bench' | 'memo'>, who: (key: string) => Person | undefined, bench: Person[]): Order {
  const dh = lu.slots.some(s => s.pos === '지명')
  const batters = Array.from({ length: 9 }, (_, i) => { const s = lu.slots[i], p = s && who(s.key); return p ? { name: p.name, no: p.no, pos: s.pos } : null })
  const pit = who(lu.pitcher)
  return { ...game, batters, ...(dh ? { pitcher: pit ? { name: pit.name, no: pit.no, pos: '투수' } : null } : {}), bench, memo: lu.memo.trim() }
}

export const whenWhere = (o: Order) => `${+o.date.slice(5, 7)}월 ${+o.date.slice(8)}일 (${o.day}) ${o.time} ${o.venue}`
export const orderText = (o: Order) => [`${o.team} 오더`, whenWhere(o), `상대 ${o.opponent}`, '', ...o.batters.flatMap((p, i) => (p ? [`${i + 1}. ${p.name} ${p.pos}`.trim()] : [])), ...('pitcher' in o ? [`투수 ${o.pitcher?.name ?? ''}`.trim()] : []), ...(o.memo ? ['', o.memo] : [])].join('\n')

/** 팀에 돌리는 엑셀. 메모는 우리끼리 보는 것이라 여기에만 들어간다. */
function teamSheet(o: Order) {
  // 등번호는 숫자로 넣되 07 같은 번호는 글자로 둔다
  const no = (n: string) => (/^(0|[1-9]\d*)$/.test(n) ? +n : n)
  const line = (a: string | number, p: Person | null | undefined): { h: number; cells: Cell[] } => ({ h: 27, cells: [{ v: a, s: 'cell' }, { v: p ? no(p.no) : '', s: 'cell' }, { v: p?.name ?? '', s: 'name' }, { v: p?.pos ?? '', s: 'cell' }] })
  const head = (a: string, d: string) => ({ h: 24, cells: [a, '번호', '이름', d].map((v): Cell => ({ v, s: 'head' })) })
  const rows: { h?: number; cells: (Cell | null)[] }[] = [
    { h: 33, cells: [{ v: `${o.team} 오더`, s: 'title' }] }, { h: 21, cells: [{ v: whenWhere(o) }] }, { h: 21, cells: [{ v: `상대 ${o.opponent}` }] }, { h: 12, cells: [] },
    head('타순', '수비'), ...o.batters.map((p, i) => line(i + 1, p)), ...('pitcher' in o ? [line('투수', o.pitcher)] : []),
  ]
  const merges: string[] = []
  if (o.bench.length) rows.push({ h: 12, cells: [] }, head('후보', '주 포지션'), ...o.bench.map((p, i) => line(i + 1, p)))
  if (o.memo) {
    const lines = o.memo.split('\n').reduce((a, t) => a + Math.max(1, Math.ceil([...t].length / 26)), 0)
    rows.push({ h: 12, cells: [] }, { h: 21, cells: [{ v: '메모' }] }, { h: Math.min(400, 20 * lines + 4), cells: [{ v: o.memo, s: 'text' }] })
    merges.push(`A${rows.length}:D${rows.length}`)
  }
  return xlsx({ name: '오더', widths: [11, 11, 22, 15], rows, merges })
}

export interface Form { file: (o: Order) => string; make: (o: Order) => Uint8Array<ArrayBuffer> }
const safe = (s: string) => s.replace(/[\\/:*?"<>|]/g, ' ').trim()
export const TEAM_FORM: Form = { file: o => `${safe(o.team)} 오더 ${o.date} ${safe(o.opponent)}.xlsx`, make: teamSheet }
/** 상대팀에 내는 리그 양식. 협회 양식을 받으면 여기에 넣고, 화면은 고치지 않는다. */
export const LEAGUE_FORM: Form | null = null
