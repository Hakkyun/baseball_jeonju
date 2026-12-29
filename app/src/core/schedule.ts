import type { Game, League } from './types'

/** 팀이 앱에서 고친 일정. 리그에서 받은 경기는 건드리지 않고 위에 덧댄다. */
export interface Edit { off?: string; date?: string; time?: string; venue?: string; /** 날짜가 바뀐 횟수. 투표와 라인업을 새로 받는다 */ round?: number }
export interface Added { seq: number; season: number; date: string; time: string; venue: string; opp: string }
export interface Changes { edit: Record<string, Edit>; added: Added[] }
export const WHY = ['비', '구장 사정', '상대 사정', '우리 사정'] as const

const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const DATE = /^\d{4}-\d\d-\d\d$/, TIME = /^\d\d:\d\d$/
const day = (v: unknown) => (typeof v === 'string' && DATE.test(v) ? v : undefined), hour = (v: unknown) => (typeof v === 'string' && TIME.test(v) ? v : undefined), text = (v: unknown) => (typeof v === 'string' && v ? v : undefined)
export function toChanges(raw: unknown): Changes {
  const r = obj(raw)
  return {
    edit: Object.fromEntries(Object.entries(obj(r.edit)).map(([k, v]) => { const e = obj(v); return [k, { off: text(e.off), date: day(e.date), time: hour(e.time), venue: text(e.venue), round: typeof e.round === 'number' ? e.round : undefined }] })),
    added: (Array.isArray(r.added) ? r.added.map(obj) : []).flatMap(a => (typeof a.seq === 'number' && typeof a.season === 'number' && day(a.date) && hour(a.time) && text(a.opp) ? [{ seq: a.seq, season: a.season, date: day(a.date)!, time: hour(a.time)!, venue: text(a.venue) ?? '', opp: text(a.opp)! }] : [])),
  }
}
/** 고친 일정을 얹은 그 시즌의 리그. 끝난 경기는 기록이 먼저라 바뀌지 않는다. */
export function withChanges(l: League, c: Changes, year: number, team: string): League {
  const own = year === l.season
  const base: Game[] = [...(own ? l.games : []), ...c.added.filter(a => a.season === year).map((a): Game => ({ seq: a.seq, date: a.date, time: a.time, venue: a.venue, status: 'before', home: team, away: a.opp, added: true, score: { home: 0, away: 0 }, innings: { home: [], away: [] }, bat: { home: [], away: [] }, pit: { home: [], away: [] } }))]
  const games = base.map(g => {
    const e = c.edit[g.seq]
    if (!e || g.status === 'done') return g
    return { ...g, date: e.date ?? g.date, time: e.time ?? g.time, venue: e.venue ?? g.venue, ...(e.off ? { status: 'off' as const, why: e.off } : {}), ...(e.round ? { tag: `${g.seq}.${e.round}` } : {}) }
  })
  return { ...l, season: year, games, ...(own ? {} : { votes: undefined, money: undefined }) }
}
export const editGame = (c: Changes, seq: number, p: Edit): Changes => ({ ...c, edit: { ...c.edit, [seq]: { ...c.edit[seq], ...p } } })
/** 날짜나 시간이 바뀌면 투표를 새로 받는다. 취소도 함께 풀린다. */
export const move = (c: Changes, g: Game, to: { date: string; time: string; venue: string }): Changes => editGame(c, g.seq, { ...to, off: undefined, ...(to.date !== g.date || to.time !== g.time ? { round: (c.edit[g.seq]?.round ?? 0) + 1 } : {}) })
export const nextSeq = (c: Changes) => Math.max(800000, ...c.added.map(a => a.seq)) + 1
/** 경기마다 투표와 라인업을 적는 자리 */
export const tagOf = (g: Game) => g.tag ?? String(g.seq)
