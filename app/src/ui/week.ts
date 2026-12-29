import { useState } from 'react'
import type { Game } from '../core/types'
import { cmpGame, otherSide, playerKey, sideOf } from '../core/stats'
import { people, POSITIONS, reuse, sameLineup, toLineup, without, type Lineup, type Position } from '../core/lineup'
import { makeOrder } from '../core/order'
import { canVote, started, toHand, toRule, toVotes, voteState, voteWindow, type Vote } from '../core/vote'
import { tagOf } from '../core/schedule'
import { nowOf } from '../core/clock'
import { MY_TEAM } from '../core/sample'
import { dayOf, md, useLeague, useTeam } from './bits'
import { useFlash, useMe, usePast, useRoster, type Mate } from './team'
import { read, useStored } from './store'

const some = (l: Lineup) => people(l).length > 0
export const readFinal = (g: Game): Lineup | null => { const f = toLineup(read<unknown>(`final-${tagOf(g)}`, null)); return some(f) ? f : null }

/** 한 경기의 투표와 라인업. 투표 → 라인업 → 확정 */
export function useWeek(g: Game | undefined) {
  const l = useLeague(), tag = g ? tagOf(g) : '0', me = useMe(), past = usePast(), { plays } = useRoster(), flash = useFlash()
  const [rawVotes, setRawVotes] = useStored<unknown>(`attend-${tag}`, (g && !g.tag && l.votes?.[g.seq]) ?? {})
  const [rawHand, setHand] = useStored<unknown>(`gate-${tag}`, null), hand = toHand(rawHand)
  const [rawLate, setLate] = useStored<unknown>(`late-${tag}`, []), late = Array.isArray(rawLate) ? rawLate.map(String) : []
  const [rule, setRule] = useStored<unknown>('vote-rule', null), r = toRule(rule)
  const [rawLu, setRawLu] = useStored<unknown>(`lineup-${tag}`, null), [rawFinal, setRawFinal] = useStored<unknown>(`final-${tag}`, null)
  const [, look] = useState(0)
  const votes = toVotes(rawVotes), now = nowOf(l), over = !g || started(g, now), state = g ? voteState(g, now, hand, r) : 'closed'
  // 지금 올 수 있는 사람만 라인업에 남는다. 끝난 경기는 그때 그대로 둔다.
  const comes = (k: string) => plays(k) && votes[k] === 'O'
  const keep = (x: Lineup) => (over ? x : without(x, k => !comes(k)))
  const draft = keep(toLineup(rawLu)), f = toLineup(rawFinal), final = some(f) ? (over ? f : without(f, k => !plays(k) || votes[k] === 'X')) : null
  const gone = over || !some(f) ? [] : people(f).filter(k => !plays(k) || votes[k] === 'X')
  const w = g ? voteWindow(g.date, r) : { open: '', close: '' }
  const day = (t: string) => `${md(t.slice(0, 10))} (${dayOf(t.slice(0, 10))})`
  const when = g?.status === 'off' ? '취소됨' : over ? '끝남' : state === 'before' ? `${day(w.open)}부터` : state === 'closed' ? '마감됨' : now > w.close ? '경기 전까지' : `${day(w.close)} ${w.close.slice(11)} 마감`
  const mine = me ? votes[me.id] : undefined, votable = !!me && me.state === '팀원' && !past
  const setMine = (v: Vote | undefined) => setRawVotes((x: unknown) => { const { [me!.id]: _, ...rest } = toVotes(x); return v ? { ...rest, [me!.id]: v } : rest })
  return {
    votes, state, when, over, final, draft, gone, late, mine, rule: r, setRule, hand,
    can: (v: Vote) => votable && canVote(state, over, mine, v),
    /** 내 표만 바꾼다. 켜 둔 사이에 닫혔으면 받지 않고 화면만 새로 그린다. */
    vote: (v: Vote) => {
      if (!g || !votable) return
      const t = nowOf(l), s = voteState(g, t, hand, r)
      if (!canVote(s, started(g, t), mine, v)) return look(n => n + 1)
      const was = mine
      setMine(v)
      if (s === 'open') return setLate((x: unknown) => (Array.isArray(x) ? x.filter(k => k !== me!.id) : []))
      setLate((x: unknown) => [...(Array.isArray(x) ? x : []), me!.id])
      flash('불참으로 바꿈', () => { if (started(g, nowOf(l))) return; setMine(was); setLate((x: unknown) => (Array.isArray(x) ? x.filter(k => k !== me!.id) : [])) })
    },
    close: () => setHand({ to: 'closed', at: nowOf(l) }), reopen: () => setHand({ to: 'open', at: nowOf(l) }),
    setLu: (fn: (p: Lineup) => Lineup) => setRawLu((v: unknown) => fn(keep(toLineup(v)))),
    /** 확정한 것과 지금 짠 것이 같은가 */ settled: !!final && sameLineup(final, draft),
    confirm: () => setRawFinal(draft),
  }
}
export type Week = ReturnType<typeof useWeek>

/** 다음에 할 일 하나. 홈과 경기 화면의 큰 단추가 이걸 따른다. */
export function nextStep(w: Week, coach: boolean): string {
  if (w.state === 'open' && !w.mine && w.can('O')) return '참석 투표'
  if (coach) return w.gone.length ? '빈자리 채우기' : w.settled ? '라인업 보기' : '라인업 짜기'
  return w.final ? '라인업 보기' : '투표 보기'
}
/** 단추 이름이 말하는 단계로 바로 간다 */
export const stepPath = (seq: number, label: string) => `lineup/${seq}/${/투표/.test(label) ? '투표' : '라인업'}`

/** 끝난 경기의 선발. 확정한 라인업이 먼저고, 없으면 기록표의 타순과 (있으면) 수비 위치 */
export function starters(g: Game): Lineup | null {
  const kept = readFinal(g)
  if (kept) return kept
  const s = sideOf(g, MY_TEAM)
  if (!s || !g.bat[s].length) return null
  const first = [...g.bat[s]].sort((a, b) => a.order - b.order).filter((b, i, a) => a.findIndex(x => x.order === b.order) === i).slice(0, 9)
  const slots = first.map(b => ({ key: playerKey(MY_TEAM, b), pos: (POSITIONS.includes(b.pos as Position) ? b.pos : '') as Position | '' }))
  const sp = g.pit[s].find(p => p.role === '선발')
  return toLineup({ slots, dh: slots.some(x => x.pos === '지명'), pitcher: sp ? playerKey(MY_TEAM, sp) : '' })
}

/** 이 경기 바로 앞의 라인업을 이번에 오는 사람만 남겨 가져온다 */
export function useLast(g: Game | undefined, comes: (key: string) => boolean): Lineup | null {
  const l = useLeague(), { by } = useRoster()
  if (!g) return null
  for (const x of l.games.filter(x => sideOf(x, MY_TEAM) && x.status !== 'off' && cmpGame(x, g) < 0).sort(cmpGame).reverse()) {
    const from = readFinal(x) ?? (x.status === 'done' ? starters(x) : null)
    // 기록표의 열쇠를 지금 팀원의 열쇠로 바꾼다
    const id = (k: string) => (k ? by(k)?.key ?? k : '')
    if (from) return reuse({ ...from, pitcher: id(from.pitcher), slots: from.slots.map(s => ({ ...s, key: id(s.key) })) }, comes)
  }
  return null
}

export function useOrder(g: Game | undefined, lu: Lineup, bench: Mate[]) {
  const T = useTeam(), { by } = useRoster()
  if (!g) return null
  return makeOrder(lu, { team: T(MY_TEAM).name, opponent: T(g[otherSide(sideOf(g, MY_TEAM)!)]).name, home: g.home === MY_TEAM, date: g.date, day: dayOf(g.date), time: g.time, venue: g.venue }, k => (k ? by(k) : undefined), bench.map(r => ({ name: r.name, no: r.no, pos: r.pos })))
}
