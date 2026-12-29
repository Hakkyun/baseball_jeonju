import { batting, pitching, playerKey } from './stats'
import type { League } from './types'

/** 직책 하나가 곧 권한이다. 한 사람이 여럿 맡아도 된다. */
export const TITLES = ['단장', '감독', '코치', '총무'] as const
export type Title = (typeof TITLES)[number]
export type State = '신청' | '팀원' | '휴식' | '탈퇴'
/** id는 처음 들어올 때의 팀|이름|번호. 번호가 바뀌어도 그대로다. */
export interface Member { id: string; name: string; no: string; pos: string; titles: Title[]; state: State; since?: string; left?: string }
/** before: 새 시즌을 시작하기 바로 전. 잘못 눌렀을 때 되돌린다. */
export interface Club { year: number; members: Member[]; before?: { year: number; members: Member[] } }

export type Act = '라인업' | '경기' | '돈' | '팀' | '공지'
/** 무엇을 누가 할 수 있는지는 이 표 하나로 정한다. 로그인을 붙이면 서버 규칙도 이 표를 따른다. */
const ALLOW: Record<Act, readonly Title[]> = { 라인업: ['감독', '코치'], 경기: ['단장', '감독', '코치'], 돈: ['총무'], 팀: ['단장'], 공지: TITLES }
export const inTeam = (m?: Member | null) => !!m && (m.state === '팀원' || m.state === '휴식')
export const allowed = (m: Member | null | undefined, act: Act) => inTeam(m) && m!.titles.some(t => ALLOW[act].includes(t))

const str = (v: unknown) => (typeof v === 'string' ? v : '')
const STATES: State[] = ['신청', '팀원', '휴식', '탈퇴']
const toMember = (v: unknown): Member | null => {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  if (!str(r.id) || !str(r.name)) return null
  return { id: str(r.id), name: str(r.name), no: str(r.no), pos: str(r.pos), titles: TITLES.filter(t => Array.isArray(r.titles) && r.titles.includes(t)), state: STATES.includes(r.state as State) ? (r.state as State) : '팀원', ...(str(r.since) ? { since: str(r.since) } : {}), ...(str(r.left) ? { left: str(r.left) } : {}) }
}
const list = (v: unknown) => (Array.isArray(v) ? v.flatMap(x => toMember(x) ?? []) : [])
/** 기록표의 열쇠. 지금 번호로 만든다. */
export const recKey = (team: string, m: { name: string; no: string }) => playerKey(team, m)

/** 기록과 명단에서 뽑은 처음 팀원. 많이 나온 사람부터 */
export function firstMembers(l: League, team: string): Member[] {
  const all: Member[] = [], put = (p: { name: string; no: string; pos: string }) => { const id = playerKey(team, p); if (!all.some(m => m.id === id)) all.push({ id, name: p.name, no: p.no, pos: p.pos, titles: TITLES.filter(t => l.titles?.[id]?.includes(t)), state: '팀원' }) }
  batting(l.games, team).sort((a, b) => b.pa - a.pa).forEach(put)
  pitching(l.games, team).forEach(p => put({ ...p, pos: '투수' }))
  l.roster?.forEach(put)
  return all
}
/** 저장된 팀에, 기록에만 새로 나타난 사람을 더한다. */
export function toClub(raw: unknown, first: Member[], year: number, team: string): Club {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, kept = list(r.members)
  if (!kept.length) return { year, members: first }
  const b = r.before as Record<string, unknown> | undefined
  return {
    year: typeof r.year === 'number' && r.year >= year ? r.year : year,
    members: [...kept, ...first.filter(f => !kept.some(m => m.id === f.id || recKey(team, m) === f.id))],
    ...(b && typeof b.year === 'number' && list(b.members).length ? { before: { year: b.year, members: list(b.members) } } : {}),
  }
}

export const patch = (c: Club, id: string, p: Partial<Member>): Club => ({ ...c, members: c.members.map(m => (m.id === id ? { ...m, ...p } : m)) })
const chiefs = (c: Club) => c.members.filter(m => inTeam(m) && m.titles.includes('단장'))
/** 단장은 늘 한 명은 있어야 한다. */
export const lastChief = (c: Club, id: string) => { const a = chiefs(c); return a.length === 1 && a[0].id === id }
export function setTitle(c: Club, id: string, t: Title, on: boolean): Club {
  if (!on && t === '단장' && lastChief(c, id)) return c
  const m = c.members.find(x => x.id === id)
  return m ? patch(c, id, { titles: TITLES.filter(x => (x === t ? on : m.titles.includes(x))) }) : c
}
export const leave = (c: Club, id: string, day: string): Club => (lastChief(c, id) ? c : patch(c, id, { state: '탈퇴', titles: [], left: day }))
export const comeBack = (c: Club, id: string, day: string): Club => patch(c, id, { state: '팀원', left: undefined, since: day })
/** 그 번호를 이미 쓰는 사람. 나간 사람의 번호는 비어 있는 것으로 친다. */
export const holder = (c: Club, no: string, but: { id?: string; name?: string } = {}) => c.members.find(m => inTeam(m) && m.no === no && m.id !== but.id && m.name !== but.name)
/** 입단 신청. 같은 신청은 하나만 둔다. */
export function apply(c: Club, team: string, p: { name: string; no: string; pos: string }): { club: Club; id: string } {
  const id = `신청|${playerKey(team, p)}`
  return { id, club: { ...c, members: [...c.members.filter(m => m.id !== id), { id, ...p, titles: [], state: '신청' }] } }
}
/** 전에 있던 사람이면 예전 기록에 잇고, 이미 명단에 있는 사람이면 그 사람으로 본다. */
export const sameAs = (c: Club, a: Member) => c.members.find(m => m.state !== '신청' && m.name === a.name && (m.state === '탈퇴' || m.no === a.no))
export function accept(c: Club, id: string, team: string, day: string): { club: Club; id: string } {
  const a = c.members.find(m => m.id === id && m.state === '신청')
  if (!a) return { club: c, id }
  const old = sameAs(c, a), rest = c.members.filter(m => m.id !== id)
  if (old) return { id: old.id, club: { ...c, members: rest.map(m => (m.id === old.id ? { ...m, no: a.no, pos: a.pos || m.pos, state: m.state === '탈퇴' ? '팀원' : m.state, left: undefined } : m)) } }
  const to = playerKey(team, a)
  return { id: to, club: { ...c, members: [...rest, { ...a, id: to, state: '팀원', since: day }] } }
}
/** 새 시즌. 같이 안 하는 사람은 휴식으로 두고, 직책은 고른 사람에게 넘긴다. */
export function nextSeason(c: Club, out: string[], posts: Partial<Record<Title, string>>): Club {
  let members = c.members.map(m => (m.state === '팀원' && out.includes(m.id) ? { ...m, state: '휴식' as State } : m))
  for (const t of TITLES) { const to = posts[t]; if (to) members = members.map(m => ({ ...m, titles: TITLES.filter(x => (x === t ? m.id === to : m.titles.includes(x))) })) }
  return { year: c.year + 1, members, before: { year: c.year, members: c.members } }
}
