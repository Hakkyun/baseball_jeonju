/** 참석 투표. 자기 것만 바꾼다. O 참석, X 불참, ? 미정, 없으면 아직 안 함 */
export type Vote = 'O' | 'X' | '?'
export type Votes = Record<string, Vote>
export const VOTE_NAME: Record<Vote, string> = { O: '참석', '?': '미정', X: '불참' }
const isVote = (v: unknown): v is Vote => v === 'O' || v === 'X' || v === '?'
/** 예전에는 참석한 사람의 열쇠만 배열로 적었다 */
export const toVotes = (raw: unknown): Votes => Array.isArray(raw) ? Object.fromEntries(raw.map(k => [String(k), 'O' as Vote])) : raw && typeof raw === 'object' ? Object.fromEntries(Object.entries(raw).filter((e): e is [string, Vote] => isVote(e[1]))) : {}
/** 투표를 여닫는 때. 요일은 일요일이 0. 감독이 투표 화면에서 고친다. */
export interface VoteRule { openDay: number; openTime: string; closeDay: number; closeTime: string }
export const VOTE_RULE: VoteRule = { openDay: 1, openTime: '00:00', closeDay: 5, closeTime: '23:59' }
export const toRule = (raw: unknown): VoteRule => {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<VoteRule>, day = (v: unknown, d: number) => (typeof v === 'number' && v >= 0 && v <= 6 ? v | 0 : d), time = (v: unknown, d: string) => (typeof v === 'string' && /^\d\d:\d\d$/.test(v) ? v : d)
  return { openDay: day(r.openDay, VOTE_RULE.openDay), openTime: time(r.openTime, VOTE_RULE.openTime), closeDay: day(r.closeDay, VOTE_RULE.closeDay), closeTime: time(r.closeTime, VOTE_RULE.closeTime) }
}
/** 닫힌 뒤에도 경기 전까지는 자기 표를 불참으로 바꿀 수 있다. */
export const canVote = (state: VoteState, over: boolean, mine: Vote | undefined, v: Vote) => state === 'open' || (state === 'closed' && !over && v === 'X' && mine !== 'X')
export type VoteState = 'before' | 'open' | 'closed'

const DAY = 864e5
const shift = (date: string, n: number) => new Date(Date.parse(date + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10)
const weekday = (date: string) => new Date(date + 'T00:00:00Z').getUTCDay()
/** 경기 전에 돌아오는 여는 요일부터, 그 뒤 첫 닫는 요일까지. 닫는 날이 경기 날에 걸리면 전날로 당긴다. */
export function voteWindow(date: string, rule: VoteRule = VOTE_RULE) {
  const before = shift(date, -1)
  const open = shift(before, -((weekday(before) - rule.openDay + 7) % 7))
  const gap = (rule.closeDay - rule.openDay + 7) % 7
  let close = shift(open, gap || (rule.closeTime > rule.openTime ? 0 : 7))
  if (close >= date) close = before
  return { open: `${open}T${rule.openTime}`, close: `${close}T${rule.closeTime}` }
}
/** 감독이 손으로 여닫은 것과 그때 */
export interface Hand { to: 'open' | 'closed'; at: string }
export const toHand = (raw: unknown): Hand | null => { const h = raw as Hand | null; return h && typeof h === 'object' && (h.to === 'open' || h.to === 'closed') && typeof h.at === 'string' ? h : null }
export const started = (game: { date: string; time: string; status: string }, now: string) => game.status !== 'before' || now >= `${game.date}T${game.time}`
/** 경기가 시작하면 늘 닫힌다. 닫는 때 전에 손으로 연 것은 닫는 때에 닫히고, 그 뒤에 다시 연 것은 경기 때까지 열린다. */
export function voteState(game: { date: string; time: string; status: string }, now: string, hand?: Hand | null, rule?: VoteRule): VoteState {
  if (started(game, now)) return 'closed'
  const w = voteWindow(game.date, rule)
  if (hand?.to === 'closed') return 'closed'
  if (hand?.to === 'open') return hand.at > w.close || now <= w.close ? 'open' : 'closed'
  return now < w.open ? 'before' : now <= w.close ? 'open' : 'closed'
}
