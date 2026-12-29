import { createContext, useContext, useMemo } from 'react'
import type { League } from '../core/types'
import { allowed, firstMembers, inTeam, recKey, toClub, type Act, type Club, type Member } from '../core/club'
import { toChanges, withChanges, type Changes } from '../core/schedule'
import { nowOf } from '../core/clock'
import { ME, MY_TEAM } from '../core/sample'
import { batting, pitching, playerKey } from '../core/stats'
import { useLeague } from './bits'
import { read, useStored } from './store'

/** 예시에서 골라 보는 사람. 로그인이 생기면 그 계정의 사람이 온다. */
export const NEWBIE = '새 팀원'
export interface Me { me: Member | null; /** 지난 시즌을 보는 중이면 아무것도 고치지 않는다 */ past: boolean }
export const MeCtx = createContext<Me>({ me: null, past: false })
export const useMe = () => useContext(MeCtx).me
export const useCan = () => { const { me, past } = useContext(MeCtx); return (act: Act) => !past && allowed(me, act) }
export const usePast = () => useContext(MeCtx).past

export type Flash = (say: string, back?: () => void) => void
export const FlashCtx = createContext<Flash>(() => {})
export const useFlash = () => useContext(FlashCtx)

/** 저장된 팀과 일정으로 지금 볼 리그를 만든다. data는 리그에서 받은 그대로 */
export function useTeamStore(data: League) {
  const first = useMemo(() => firstMembers(data, MY_TEAM), [data])
  const [rawClub, setRawClub] = useStored<unknown>('club', null), [rawGames, setRawGames] = useStored<unknown>('schedule', null), [see, setSee] = useStored<number | null>('season-see', null)
  const club = toClub(rawClub, first, data.season, MY_TEAM), changes = toChanges(rawGames)
  const year = typeof see === 'number' && see >= data.season && see < club.year ? see : club.year
  const key = JSON.stringify(changes)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const league = useMemo(() => withChanges(data, changes, year, MY_TEAM), [data, key, year])
  return {
    club, league, past: year !== club.year, seasons: Array.from({ length: club.year - data.season + 1 }, (_, i) => club.year - i), see: setSee,
    setClub: (f: (c: Club) => Club) => setRawClub((v: unknown) => f(toClub(v, first, data.season, MY_TEAM))), clearClub: () => setRawClub(null),
    setGames: (f: (c: Changes) => Changes) => setRawGames((v: unknown) => f(toChanges(v))), changes,
  }
}
export type TeamStore = ReturnType<typeof useTeamStore>
export const TeamCtx = createContext<TeamStore>(null as unknown as TeamStore)
export const useClub = () => useContext(TeamCtx)

/** 지금 화면의 사람. 예시에서는 고른 이름표의 사람, 진짜 기록에서는 로그인 전까지 나 */
export function whoAmI(data: League, club: Club, as: string): Member | null {
  const find = (id?: string | null) => club.members.find(m => m.id === id) ?? null
  if (!data.sample) { const m = find(playerKey(MY_TEAM, ME)); return m && { ...m, titles: ['단장', '감독', '총무'] } }
  if (as === NEWBIE) return find(read<string | null>('join-me', null))
  return find(data.cast?.[as] ?? data.cast?.감독) ?? find(playerKey(MY_TEAM, ME))
}
/** 기록표에서 그 사람의 열쇠 */
export function useKeyOf() {
  const l = useLeague()
  return useMemo(() => { const has = new Set([...batting(l.games, MY_TEAM), ...pitching(l.games, MY_TEAM)].map(r => r.key)); return (m: { id: string; name: string; no: string }) => (has.has(recKey(MY_TEAM, m)) || !has.has(m.id) ? recKey(MY_TEAM, m) : m.id) }, [l])
}
export const useMyKey = () => { const me = useMe(), of = useKeyOf(); return me ? of(me) : '' }

export interface Mate { key: string; name: string; no: string; pos: string; avg: number | null; rec: string; member?: Member }
/** 우리 팀 사람들. all은 지금 뛰는 사람, by는 나간 사람과 옛 기록까지 찾는다 */
export function useRoster() {
  const l = useLeague(), { club } = useClub(), of = useKeyOf()
  return useMemo(() => {
    const avg = new Map(batting(l.games, MY_TEAM).map(r => [r.key, r.avg])), pos = new Map(batting(l.games, MY_TEAM).map(r => [r.key, r.pos]))
    const every = club.members.filter(m => m.state !== '신청').map((m): Mate => { const rec = of(m); return { key: m.id, name: m.name, no: m.no, pos: pos.get(rec) ?? m.pos, avg: avg.get(rec) ?? null, rec, member: m } })
    const all = every.filter(m => m.member!.state === '팀원')
    const by = (k: string): Mate | undefined => { const [, name, no = ''] = k.split('|'); return every.find(r => r.key === k) ?? every.find(r => r.rec === k) ?? (name ? { key: k, name, no, pos: '', avg: null, rec: k } : undefined) }
    return { all, every, by, plays: (k: string) => all.some(r => r.key === k) }
  }, [l, club, of])
}
export const useToday = () => { const l = useLeague(); return nowOf(l).slice(0, 10) }
export { inTeam }
