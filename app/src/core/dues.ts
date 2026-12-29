/** 한 해 살림. 금액은 모두 원. 적는 것은 총무만, 보는 것은 모두. */
export interface Spend { id: number; item: string; amount: number; date: string }
export interface Income { id: number; name: string; amount: number; date: string }
export interface Money {
  /** 정해 둔 월 회비 */ fee: number
  /** 지난해에서 넘어온 돈 */ carry: number
  /** 회비를 받는 계좌. 총무가 앱에서 적는다. 코드에는 넣지 않는다. */ bank: string; account: string; holder: string
  items: string[]
  /** 사람 열쇠 → 1월부터 12월까지 낸 돈. 0은 빈칸 */ paid: Record<string, number[]>
  exempt: string[]; titles: Record<string, string>
  spends: Spend[]; incomes: Income[]
}
export const ITEMS = ['리그 참가비', '리그비', '유니폼', '가입비', '구장 대여', '식사비', '물·음료']
export const TITLES = ['단장', '감독', '코치', '총무'] as const
const YEAR = () => Array<number>(12).fill(0)
export const emptyMoney = (): Money => ({ fee: 0, carry: 0, bank: '', account: '', holder: '', items: [...ITEMS], paid: {}, exempt: [], titles: {}, spends: [], incomes: [] })

const won = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0)
const str = (v: unknown) => (typeof v === 'string' ? v : '')
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const list = (v: unknown) => (Array.isArray(v) ? v.map(obj) : [])
/** 저장된 것이 비거나 깨져 있어도 화면이 멈추지 않게 */
export function toMoney(raw: unknown): Money {
  const r = obj(raw), row = (x: Record<string, unknown>) => ({ id: Number(x.id) || 0, amount: won(x.amount), date: str(x.date) })
  return {
    fee: won(r.fee), carry: typeof r.carry === 'number' && Number.isFinite(r.carry) ? Math.round(r.carry) : 0, bank: str(r.bank), account: str(r.account), holder: str(r.holder),
    items: Array.isArray(r.items) ? r.items.filter((x): x is string => typeof x === 'string' && !!x) : [...ITEMS],
    paid: Object.fromEntries(Object.entries(obj(r.paid)).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, YEAR().map((_, i) => won((v as unknown[])[i]))])),
    exempt: Array.isArray(r.exempt) ? r.exempt.filter((x): x is string => typeof x === 'string') : [],
    titles: Object.fromEntries(Object.entries(obj(r.titles)).filter((e): e is [string, string] => typeof e[1] === 'string')),
    spends: list(r.spends).map(x => ({ ...row(x), item: str(x.item) })).filter(x => x.item && x.amount), incomes: list(r.incomes).map(x => ({ ...row(x), name: str(x.name) })).filter(x => x.amount),
  }
}
export const months = (m: Money, key: string) => m.paid[key] ?? YEAR()
/** 칸 하나. 비었으면 월 회비로 채우고, 차 있으면 지운다. */
export const tap = (m: Money, key: string, i: number): Money => ({ ...m, paid: { ...m.paid, [key]: months(m, key).map((v, n) => (n === i ? (v ? 0 : m.fee) : v)) } })
export const setCell = (m: Money, key: string, i: number, v: number): Money => ({ ...m, paid: { ...m.paid, [key]: months(m, key).map((x, n) => (n === i ? won(v) : x)) } })
/** 1년 완납. 이미 낸 달은 그대로 두고 빈 달만 채운다. */
export const fillYear = (m: Money, key: string): Money => ({ ...m, paid: { ...m.paid, [key]: months(m, key).map(v => v || m.fee) } })
export const fullYear = (m: Money, key: string) => months(m, key).every(v => v > 0)

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
export function totals(m: Money) {
  const dues = sum(Object.values(m.paid).flat()), other = sum(m.incomes.map(x => x.amount)), spent = sum(m.spends.map(x => x.amount))
  return { carry: m.carry, dues, other, spent, left: m.carry + dues + other - spent }
}
/** 항목마다 쓴 돈을 쓴 날 순서로. 항목 이름을 바꾸거나 지웠어도 쓴 돈은 남는다. */
export function byItem(m: Money) {
  const names = [...new Set([...m.items, ...m.spends.map(s => s.item)])], sorted = [...m.spends].sort((a, b) => (a.date === b.date ? a.id - b.id : a.date < b.date ? -1 : 1))
  return names.map(item => { const amounts = sorted.filter(s => s.item === item).map(s => s.amount); return { item, amounts, total: sum(amounts) } })
}
/** 직책이 있는 사람을 단장, 감독, 코치, 총무 순서로 먼저 */
export const inOrder = <T extends { key: string }>(m: Money, all: T[]): T[] => { const at = (p: T) => { const i = TITLES.indexOf(m.titles[p.key] as (typeof TITLES)[number]); return i < 0 ? 9 : i }; return [...all].sort((a, b) => at(a) - at(b)) }
export const comma = (n: number) => n.toLocaleString('ko-KR')
/** 표의 칸은 만 원 단위로 적는다 */
export const man = (n: number) => String(Math.round(n / 100) / 100)
/** '12만', '12,000', '3.5' 같은 글에서 숫자만 */
export const num = (s: string) => { const n = Number(s.replace(/[^\d.]/g, '')); return Number.isFinite(n) ? n : 0 }
