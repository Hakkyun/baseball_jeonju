import oldGames from '../../../data/games.json'
import { batRates, ip, pitRates, playerKey, type Result } from './stats'
import type { Game, Side } from './types'
import { otherSide, resultOf, sideOf } from './stats'

export type Mark = 'O' | 'T' | 'X'
export interface PitRec { role: string; dec: '' | '승' | '패' | '세'; outs: number; np: number; bf: number; h: number; bb: number; hbp: number; so: number; r: number; er: number }
export interface BatRec { pos: string; pa: number; ab: number; h: number; rbi: number; r: number; sb: number; bb: number; hbp: number; so: number; d: number; t: number; hr: number }
export interface Note {
  id: string; seq?: number; date: string; opponent: string; score: string; res: Result | ''
  pit?: PitRec; bat?: BatRec; line?: string
  good: string[]; bad: string; batBad?: string
  review: { topic: string; status: Mark | ''; eval: string }[]; next: string[]
}
interface Old { id: number; date: string; opponent: string; score: string; teamResult: string
  pitching: null | { role: string; decision: string; outs: number; pitch: number; batters: number; hit: number; bb: number; hbp: number; so: number; er: number; r: number; good: string | null; feedback: string | null; review?: { topic: string; status: string; eval: string }[]; next?: string[] }
  batting: null | { position: string | string[]; pa: number; ab: number; hit: number; rbi: number; run: number; bb: number; hbp: number; so: number; sb: number; d: number; t: number; hr: number; feedback: string | null } }

const POS: Record<string, string> = { P: '투수', C: '포수', '1B': '1루', '2B': '2루', '3B': '3루', SS: '유격', LF: '좌익', CF: '중견', RF: '우익', DH: '지명' }
const fromOld = (g: Old): Note => {
  const p = g.pitching, b = g.batting
  return {
    id: 'old' + g.id, date: g.date, opponent: g.opponent, score: g.score.replace('-', ':'), res: ({ win: '승', lose: '패', draw: '무' } as Record<string, Result>)[g.teamResult] ?? '',
    pit: p ? { role: p.role, dec: ({ W: '승', L: '패', S: '세' } as Record<string, PitRec['dec']>)[p.decision] ?? '', outs: p.outs, np: p.pitch, bf: p.batters, h: p.hit, bb: p.bb, hbp: p.hbp, so: p.so, r: p.r, er: p.er } : undefined,
    bat: b ? { pos: [b.position].flat().map(x => POS[x] ?? x).join(' · '), pa: b.pa, ab: b.ab, h: b.hit, rbi: b.rbi, r: b.run, sb: b.sb, bb: b.bb, hbp: b.hbp, so: b.so, d: b.d, t: b.t, hr: b.hr } : undefined,
    good: (p?.good ?? '').split('\n').filter(Boolean), bad: p?.feedback ?? '', batBad: b?.feedback ?? '',
    review: (p?.review ?? []) as Note['review'], next: p?.next ?? [],
  }
}
export const OLD: Note[] = (oldGames as unknown as Old[]).map(fromOld)

/** 내가 나온 경기인지 */
export const played = (g: Game, team: string, me: { name: string; no: string }) => {
  const s = sideOf(g, team)
  const is = (p: { name: string; no: string }) => playerKey(team, p) === playerKey(team, me)
  return !!s && (g.bat[s].some(is) || g.pit[s].some(is))
}

/** 리그 기록에서 내 줄을 옮긴다. 리그는 볼넷과 사구를 합쳐 주므로 모두 볼넷에 넣어 두고 사구를 적으면 나눈다. */
export function fromGame(g: Game, team: string, me: { name: string; no: string }, name: (id: string) => string): Omit<Note, 'review'> {
  const s = sideOf(g, team) as Side, o = otherSide(s)
  const is = (p: { name: string; no: string }) => p.name === me.name && p.no === me.no
  const p = g.pit[s].find(is), b = g.bat[s].find(is)
  return {
    id: 'n' + g.seq, seq: g.seq, date: g.date, opponent: name(g[o]), score: `${g.score[s]}:${g.score[o]}`, res: resultOf(g, team) ?? '',
    pit: p && { role: p.role, dec: p.dec, outs: p.outs, np: p.np, bf: p.bf, h: p.h, bb: p.bb, hbp: 0, so: p.so, r: p.r, er: p.er },
    bat: b && { pos: b.pos, pa: b.pa, ab: b.ab, h: b.h, rbi: b.rbi, r: b.r, sb: b.sb, bb: b.bb, hbp: b.hbp, so: b.so, d: b.d, t: b.t, hr: b.hr },
    good: [], bad: '', next: [],
  }
}

export function pitTotal(ns: Note[]) {
  const ps = ns.flatMap(n => (n.pit ? [n.pit] : []))
  const sum = (k: 'outs' | 'np' | 'bf' | 'h' | 'bb' | 'hbp' | 'so' | 'r' | 'er') => ps.reduce((a, p) => a + p[k], 0)
  const n = (d: string) => ps.filter(p => p.dec === d).length
  const t = { g: ps.length, w: n('승'), l: n('패'), sv: n('세'), outs: sum('outs'), np: sum('np'), bf: sum('bf'), h: sum('h'), bb: sum('bb'), hbp: sum('hbp'), so: sum('so'), r: sum('r'), er: sum('er') }
  return { ...t, era: pitRates({ ...t, hr: 0, bb: t.bb + t.hbp }).era }
}
export function batTotal(ns: Note[]) {
  const bs = ns.flatMap(n => (n.bat ? [n.bat] : []))
  const sum = (k: Exclude<keyof BatRec, 'pos'>) => bs.reduce((a, b) => a + b[k], 0)
  const t = { pa: sum('pa'), ab: sum('ab'), h: sum('h'), rbi: sum('rbi'), r: sum('r'), sb: sum('sb'), d: sum('d'), t: sum('t'), hr: sum('hr'), bb: sum('bb'), hbp: sum('hbp'), so: sum('so'), sf: 0 }
  return { g: bs.length, ...t, ...batRates(t) }
}

/** 지금 경기일지 페이지의 색 기준 */
export type Tone = '' | 'mint' | 'gold' | 'pink'
export const tone = {
  era: (v: number | null): Tone => (v === null ? '' : v <= 5 ? 'mint' : v <= 8 ? 'gold' : 'pink'),
  er: (v: number): Tone => (v <= 3 ? 'mint' : v <= 6 ? 'gold' : 'pink'),
  walk: (v: number): Tone => (v === 0 ? 'mint' : v <= 2 ? 'gold' : 'pink'),
  so: (v: number): Tone => (v >= 3 ? 'mint' : ''),
  h: (v: number): Tone => (v >= 6 ? 'pink' : ''),
}
export const pitLine = (p: PitRec) => `${p.role} ${ip(p.outs)}이닝 ${p.er}자책 ${p.so}삼진`
export const batLine = (b: BatRec) => `${b.ab}타수 ${b.h}안타` + (b.rbi ? ` ${b.rbi}타점` : '')
