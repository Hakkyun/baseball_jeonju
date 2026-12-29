/** 참석 투표. O 참석, X 불참, 없으면 아직 안 함 */
export type Vote = 'O' | 'X'
export type Votes = Record<string, Vote>
/** 예전에는 참석한 사람의 열쇠만 배열로 적었다 */
export const toVotes = (raw: unknown): Votes => Array.isArray(raw) ? Object.fromEntries(raw.map(k => [String(k), 'O' as Vote])) : raw && typeof raw === 'object' ? (Object.fromEntries(Object.entries(raw).filter(([, v]) => v === 'O' || v === 'X')) as Votes) : {}
/** 누를 때마다 참석, 불참, 안 함 */
export function nextVote(v: Votes, key: string): Votes {
  const { [key]: now, ...rest } = v
  return now === 'O' ? { ...rest, [key]: 'X' } : now === 'X' ? rest : { ...rest, [key]: 'O' }
}
