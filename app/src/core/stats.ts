import type { BatLine, Game, League, PitLine, Side } from './types'

/** 기존 The Clubhouse 화면과 같은 7이닝 기준 */
export const ERA_INNINGS = 7
export const POINTS = { w: 3, d: 1, l: 0 }

export type Result = '승' | '패' | '무'
export const otherSide = (s: Side): Side => (s === 'home' ? 'away' : 'home')
export const sideOf = (g: Game, team: string): Side | null => (g.home === team ? 'home' : g.away === team ? 'away' : null)
export const doneGames = (l: League) => l.games.filter(g => g.status === 'done').sort((a, b) => cmpGame(a, b))
export const cmpGame = (a: Game, b: Game) => (a.date + a.time).localeCompare(b.date + b.time) || a.seq - b.seq

export function resultOf(g: Game, team: string): Result | null {
  const s = sideOf(g, team)
  if (!s || g.status !== 'done') return null
  const d = g.score[s] - g.score[otherSide(s)]
  return d > 0 ? '승' : d < 0 ? '패' : '무'
}

export const playerKey = (team: string, p: { name: string; no: string }) => `${team}|${p.name}|${p.no}`
const div = (a: number, b: number) => (b > 0 ? a / b : null)

export interface BatSum {
  key: string; team: string; name: string; no: string; pos: string
  g: number; pa: number; ab: number; h: number; rbi: number; r: number; sb: number
  d: number; t: number; hr: number; bb: number; hbp: number; so: number; sf: number
  avg: number | null; obp: number | null; slg: number | null; ops: number | null
}
const BAT = ['pa', 'ab', 'h', 'rbi', 'r', 'sb', 'd', 't', 'hr', 'bb', 'hbp', 'so', 'sf'] as const

export function batRates<T extends Pick<BatLine, (typeof BAT)[number]>>(x: T) {
  const avg = div(x.h, x.ab)
  const obp = div(x.h + x.bb + x.hbp, x.ab + x.bb + x.hbp + x.sf)
  const slg = div(x.h + x.d + 2 * x.t + 3 * x.hr, x.ab)
  return { avg, obp, slg, ops: obp === null || slg === null ? null : obp + slg }
}

export function batting(games: Game[], team?: string): BatSum[] {
  const m = new Map<string, BatSum & { posCount: Record<string, number> }>()
  for (const g of games) {
    if (g.status !== 'done') continue
    for (const side of ['home', 'away'] as Side[]) {
      const tid = g[side]
      if (team && tid !== team) continue
      for (const b of g.bat[side]) {
        const key = playerKey(tid, b)
        let s = m.get(key)
        if (!s) {
          s = { key, team: tid, name: b.name, no: b.no, pos: b.pos, g: 0, pa: 0, ab: 0, h: 0, rbi: 0, r: 0, sb: 0, d: 0, t: 0, hr: 0, bb: 0, hbp: 0, so: 0, sf: 0, avg: null, obp: null, slg: null, ops: null, posCount: {} }
          m.set(key, s)
        }
        s.g++
        for (const k of BAT) s[k] += b[k]
        s.posCount[b.pos] = (s.posCount[b.pos] ?? 0) + 1
      }
    }
  }
  return [...m.values()].map(({ posCount, ...s }) => ({
    ...s, ...batRates(s),
    pos: Object.entries(posCount).sort((a, b) => b[1] - a[1])[0][0],
  }))
}

export interface PitSum {
  key: string; team: string; name: string; no: string
  g: number; gs: number; w: number; l: number; sv: number
  outs: number; bf: number; np: number; h: number; hr: number; bb: number; so: number; r: number; er: number
  era: number | null; whip: number | null; oavg: number | null; k7: number | null
}
const PIT = ['outs', 'bf', 'np', 'h', 'hr', 'bb', 'so', 'r', 'er'] as const

export function pitching(games: Game[], team?: string): PitSum[] {
  const m = new Map<string, PitSum>()
  for (const g of games) {
    if (g.status !== 'done') continue
    for (const side of ['home', 'away'] as Side[]) {
      const tid = g[side]
      if (team && tid !== team) continue
      for (const p of g.pit[side]) {
        const key = playerKey(tid, p)
        let s = m.get(key)
        if (!s) {
          s = { key, team: tid, name: p.name, no: p.no, g: 0, gs: 0, w: 0, l: 0, sv: 0, outs: 0, bf: 0, np: 0, h: 0, hr: 0, bb: 0, so: 0, r: 0, er: 0, era: null, whip: null, oavg: null, k7: null }
          m.set(key, s)
        }
        s.g++
        if (p.role === '선발') s.gs++
        if (p.dec === '승') s.w++
        if (p.dec === '패') s.l++
        if (p.dec === '세') s.sv++
        for (const k of PIT) s[k] += p[k]
      }
    }
  }
  return [...m.values()].map(s => ({ ...s, ...pitRates(s) }))
}

export function pitRates(s: Pick<PitLine, (typeof PIT)[number]>) {
  const ip = s.outs / 3
  return {
    era: div(s.er * ERA_INNINGS, ip),
    whip: div(s.h + s.bb, ip),
    oavg: div(s.h, s.bf - s.bb),
    k7: div(s.so * ERA_INNINGS, ip),
  }
}

export interface Standing {
  team: string; rank: number; g: number; w: number; l: number; d: number; pts: number
  pct: number | null; gb: number; rs: number; ra: number; form: Result[]
}

/** 승점, 승률, 득실차 순. 셋 다 같으면 같은 순위. 승점제라 1위가 승차에서도 앞선다는 보장이 없어, 승차는 가장 앞선 팀 기준. */
export function standings(l: League): Standing[] {
  const games = doneGames(l)
  const rows = l.teams.map(t => {
    const mine = games.filter(g => sideOf(g, t.id))
    const res = mine.map(g => resultOf(g, t.id)!)
    const n = (r: Result) => res.filter(x => x === r).length
    const w = n('승'), lo = n('패'), d = n('무')
    const sum = (own: boolean) => mine.reduce((a, g) => { const s = sideOf(g, t.id)!; return a + g.score[own ? s : otherSide(s)] }, 0)
    return { team: t.id, rank: 0, g: mine.length, w, l: lo, d, pts: w * POINTS.w + d * POINTS.d, pct: div(w, w + lo), gb: 0, rs: sum(true), ra: sum(false), form: res.slice(-5) }
  })
  const order = (a: Standing, b: Standing) => b.pts - a.pts || (b.pct ?? 0) - (a.pct ?? 0) || b.rs - b.ra - (a.rs - a.ra)
  rows.sort(order)
  const lead = Math.max(...rows.map(r => (r.w - r.l) / 2))
  rows.forEach((r, i) => {
    r.rank = i > 0 && order(rows[i - 1], r) === 0 ? rows[i - 1].rank : i + 1
    r.gb = lead - (r.w - r.l) / 2
  })
  return rows
}

export const f3 = (n: number | null) => (n === null ? '-' : n.toFixed(3).replace(/^0/, ''))
export const f2 = (n: number | null) => (n === null ? '-' : n.toFixed(2))
export const ip = (outs: number) => `${Math.floor(outs / 3)}.${outs % 3}`
export const gbText = (n: number) => (n === 0 ? '-' : n.toFixed(1))

export interface PlayerLog { game: Game; opp: string; res: Result; bat?: BatLine; pit?: PitLine }
export function playerLog(l: League, key: string): PlayerLog[] {
  const [team, name, no] = key.split('|')
  return doneGames(l).flatMap(g => {
    const s = sideOf(g, team)
    if (!s) return []
    const is = (p: { name: string; no: string }) => p.name === name && p.no === no
    const bat = g.bat[s].find(is), pit = g.pit[s].find(is)
    return bat || pit ? [{ game: g, opp: g[otherSide(s)], res: resultOf(g, team)!, bat, pit }] : []
  }).reverse()
}

/** 상대에서 조심할 타자: 팀 경기당 1.5타석 이상 들어선 선수의 OPS 순 */
export function threats(l: League, team: string) {
  const games = doneGames(l).filter(g => sideOf(g, team))
  const min = games.length * 1.5
  const bats = batting(games, team).filter(b => b.pa >= min).sort((a, b) => (b.ops ?? 0) - (a.ops ?? 0))
  const pits = pitching(games, team).sort((a, b) => b.outs - a.outs)
  const all = batting(games, team)
  const n = games.length || 1
  const tot = (k: 'sb' | 'hr' | 'bb' | 'so' | 'r') => all.reduce((a, b) => a + b[k], 0)
  return { games: games.length, bats, pits, perGame: { r: tot('r') / n, sb: tot('sb') / n, hr: tot('hr') / n, bb: tot('bb') / n, so: tot('so') / n } }
}

/** 박스스코어가 스스로 맞는지 본다. 수집한 기록을 넣기 전에 쓴다. */
export function checkGame(g: Game): string[] {
  const out: string[] = []
  if (g.status !== 'done') return out
  for (const s of ['home', 'away'] as Side[]) {
    const o = otherSide(s)
    const inn = g.innings[s].reduce<number>((a, b) => a + (b ?? 0), 0)
    const runs = g.bat[s].reduce((a, b) => a + b.r, 0)
    const hits = g.bat[s].reduce((a, b) => a + b.h, 0)
    const allowed = g.pit[o].reduce((a, p) => a + p.r, 0)
    const hitsAllowed = g.pit[o].reduce((a, p) => a + p.h, 0)
    if (inn !== g.score[s]) out.push(`${s} 이닝 합 ${inn} ≠ 점수 ${g.score[s]}`)
    if (runs !== g.score[s]) out.push(`${s} 타자 득점 합 ${runs} ≠ 점수 ${g.score[s]}`)
    if (allowed !== g.score[s]) out.push(`${s} 상대 투수 실점 합 ${allowed} ≠ 점수 ${g.score[s]}`)
    if (hits !== hitsAllowed) out.push(`${s} 안타 ${hits} ≠ 상대 투수 피안타 ${hitsAllowed}`)
    for (const b of g.bat[s]) {
      if (b.h > b.ab || b.ab > b.pa) out.push(`${s} ${b.name} 타석/타수/안타가 안 맞음`)
      // 희생번트와 타격방해는 따로 세지 않아 타석이 더 많을 수는 있다
      if (b.ab + b.bb + b.hbp + b.sf > b.pa) out.push(`${s} ${b.name} 타수+4사구+희생이 타석보다 많음`)
      if (b.d + b.t + b.hr > b.h) out.push(`${s} ${b.name} 장타가 안타보다 많음`)
    }
    const pa = g.bat[s].reduce((a, b) => a + b.pa, 0), bf = g.pit[o].reduce((a, p) => a + p.bf, 0)
    if (pa !== bf) out.push(`${s} 타석 ${pa} ≠ 상대 투수가 상대한 타자 ${bf}`)
    const played = g.innings[s].filter(x => x !== null).length, got = g.pit[o].reduce((a, p) => a + p.outs, 0)
    if (got > played * 3 || got < (played - 1) * 3) out.push(`${s} ${played}회 공격인데 상대 투수 아웃 ${got}`)
    if (!g.bat[s].length || !g.pit[s].length) out.push(`${s} 기록이 비어 있음`)
  }
  return out
}
