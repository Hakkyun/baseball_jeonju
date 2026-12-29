import { createContext, useContext, useMemo, useState } from 'react'
import type { Game } from '../core/types'
import { batting, cmpGame, otherSide, playerKey, sideOf } from '../core/stats'
import { clean, POSITIONS, reuse, sameLineup, toLineup, type Lineup, type Position } from '../core/lineup'
import { makeOrder } from '../core/order'
import { started, toHand, toVotes, voteState, voteWindow, type Vote, type Votes } from '../core/vote'
import { nowOf } from '../core/clock'
import { ME, MY_TEAM } from '../core/sample'
import { dayOf, md, useLeague, useTeam } from './bits'
import { read, useStored } from './store'

/** 로그인이 생기면 그 사람의 역할이 온다. 지금은 예시에서 골라 본다. */
export type Role = '감독' | '총무' | '팀원'
export const ROLES: Role[] = ['감독', '총무', '팀원']
export const RoleCtx = createContext<Role>('감독')
export const useCoach = () => useContext(RoleCtx) === '감독'
export const useTreasurer = () => useContext(RoleCtx) === '총무'
export const MY_KEY = playerKey(MY_TEAM, ME)

export interface Mate { key: string; name: string; no: string; pos: string; avg: number | null }
/** 우리 팀 명단. 기록이 있는 사람, 던지기만 한 사람, 명단에만 있는 사람 순서 */
export function useRoster() {
  const l = useLeague()
  return useMemo(() => {
    const all: Mate[] = []
    const put = (m: Mate) => { if (!all.some(x => x.key === m.key)) all.push(m) }
    batting(l.games, MY_TEAM).sort((a, b) => b.pa - a.pa).forEach(r => put({ key: r.key, name: r.name, no: r.no, pos: r.pos, avg: r.avg }))
    l.games.forEach(x => { const s = sideOf(x, MY_TEAM); if (s) x.pit[s].forEach(p => put({ key: playerKey(MY_TEAM, p), name: p.name, no: p.no, pos: '투수', avg: null })) })
    l.roster?.forEach(p => put({ ...p, key: playerKey(MY_TEAM, p), avg: null }))
    const known = (k: string) => all.some(r => r.key === k)
    // 명단에서 빠진 사람도 이름은 남긴다 (열쇠는 팀|이름|번호)
    const by = (k: string): Mate | undefined => { const [, name, no = ''] = k.split('|'); return all.find(r => r.key === k) ?? (name ? { key: k, name, no, pos: '', avg: null } : undefined) }
    return { all, known, by }
  }, [l])
}

export const readFinal = (seq: number): Lineup | null => { const f = toLineup(read<unknown>(`final-${seq}`, null), seq); return f.slots.some(s => s.key) ? clean(f) : null }

/** 한 경기의 투표와 라인업. 투표 → 타순 → 확정 */
export function useWeek(g: Game | undefined) {
  const l = useLeague(), seq = g?.seq ?? 0
  const [rawVotes, setRawVotes] = useStored<unknown>(`attend-${seq}`, l.votes?.[seq] ?? {})
  const [rawHand, setHand] = useStored<unknown>(`gate-${seq}`, null), hand = toHand(rawHand)
  const [, look] = useState(0)
  const [rawLu, setRawLu] = useStored<unknown>(`lineup-${seq}`, null)
  const [rawFinal, setRawFinal] = useStored<unknown>(`final-${seq}`, null)
  const votes = toVotes(rawVotes), lu = toLineup(rawLu, seq), f = toLineup(rawFinal, seq)
  const final = f.slots.some(s => s.key) ? clean(f) : null
  const setLu = (fn: (p: Lineup) => Lineup) => setRawLu((v: unknown) => fn(toLineup(v, seq)))
  const setVotes = (fn: (p: Votes) => Votes) => setRawVotes((v: unknown) => fn(toVotes(v)))
  const now = nowOf(l), state = g ? voteState(g, now, hand) : 'closed'
  const w = g ? voteWindow(g.date) : { open: '', close: '' }
  const day = (t: string) => `${md(t.slice(0, 10))} (${dayOf(t.slice(0, 10))})`
  const when = state === 'before' ? `${day(w.open)}부터` : state === 'closed' ? '마감됨' : now > w.close ? '경기 전까지' : `${day(w.close)} ${w.close.slice(11)} 마감`
  return {
    votes, setVotes, state, when, lu, setLu, final, mine: votes[MY_KEY] as Vote | undefined,
    // 켜 둔 사이에 닫혔으면 받지 않고 화면만 새로 그린다
    vote: (v: Vote) => { if (g && voteState(g, nowOf(l), hand) === 'open') setVotes(p => ({ ...p, [MY_KEY]: v })); else look(n => n + 1) },
    close: () => setHand({ to: 'closed', at: nowOf(l) }), reopen: () => setHand({ to: 'open', at: nowOf(l) }),
    /** 경기가 시작했거나 끝났는가 */ started: !g || started(g, now),
    /** 확정한 것과 지금 짠 것이 같은가 */ settled: !!final && sameLineup(final, lu),
    /** 확정한 사람 가운데 못 오게 된 사람이 있는가 */ broken: !!final && [...final.slots.map(s => s.key), final.pitcher].some(k => votes[k] === 'X'),
    confirm: () => setRawFinal(clean(lu)),
  }
}
export type Week = ReturnType<typeof useWeek>

/** 다음에 할 일 하나. 홈과 경기 화면의 큰 단추가 이걸 따른다. */
export function nextStep(w: Week, coach: boolean): string {
  if (w.state === 'open' && !w.mine) return '참석 투표'
  return coach ? (w.settled && !w.broken ? '라인업 보기' : '라인업 짜기') : w.final ? '라인업 보기' : '투표 보기'
}

/** 단추 이름이 말하는 단계로 바로 간다 */
export const stepPath = (seq: number, label: string) => `lineup/${seq}${label.endsWith('투표') || label.startsWith('투표') ? '/투표' : ''}`

/** 끝난 경기의 선발. 확정한 라인업이 먼저고, 없으면 기록표의 타순과 (있으면) 수비 위치 */
export function starters(g: Game): Lineup | null {
  const kept = readFinal(g.seq)
  if (kept) return kept
  const s = sideOf(g, MY_TEAM)
  if (!s || !g.bat[s].length) return null
  const first = [...g.bat[s]].sort((a, b) => a.order - b.order).filter((b, i, a) => a.findIndex(x => x.order === b.order) === i).slice(0, 9)
  const slots = first.map(b => ({ key: playerKey(MY_TEAM, b), pos: (POSITIONS.includes(b.pos as Position) ? b.pos : '') as Position | '' }))
  const sp = g.pit[s].find(p => p.role === '선발')
  return { gameSeq: g.seq, slots, pitcher: sp ? playerKey(MY_TEAM, sp) : '', memo: '' }
}

/** 이 경기 바로 앞의 라인업을 이번에 오는 사람만 남겨 가져온다 */
export function useLast(g: Game | undefined, votes: Votes): Lineup | null {
  const l = useLeague()
  if (!g) return null
  for (const x of l.games.filter(x => sideOf(x, MY_TEAM) && cmpGame(x, g) < 0).sort(cmpGame).reverse()) {
    const from = readFinal(x.seq) ?? (x.status === 'done' ? starters(x) : null)
    if (from) return reuse(from, g.seq, k => votes[k] === 'O')
  }
  return null
}

export function useOrder(g: Game | undefined, lu: Lineup, bench: Mate[]) {
  const T = useTeam(), { by } = useRoster()
  if (!g) return null
  return makeOrder(lu, { team: T(MY_TEAM).name, opponent: T(g[otherSide(sideOf(g, MY_TEAM)!)]).name, home: g.home === MY_TEAM, date: g.date, day: dayOf(g.date), time: g.time, venue: g.venue }, by, bench.map(r => ({ name: r.name, no: r.no, pos: r.pos })))
}
