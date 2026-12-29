export const POSITIONS = ['투수', '포수', '1루', '2루', '3루', '유격', '좌익', '중견', '우익', '지명'] as const
export type Position = (typeof POSITIONS)[number]
export interface Slot { key: string; pos: Position | '' }
export interface Lineup { gameSeq: number; slots: Slot[]; pitcher: string; bench: string[]; memo: string }

export const emptyLineup = (gameSeq: number): Lineup => ({ gameSeq, slots: [], pitcher: '', bench: [], memo: '' })
/** 저장된 것이 비거나 깨져 있어도 화면이 멈추지 않게 */
export function toLineup(raw: unknown, gameSeq: number): Lineup {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Lineup>
  return { ...emptyLineup(gameSeq), slots: Array.isArray(r.slots) ? r.slots.filter(s => typeof s?.key === 'string').map(s => ({ key: s.key, pos: POSITIONS.includes(s.pos as Position) ? s.pos : '' })) : [], pitcher: typeof r.pitcher === 'string' ? r.pitcher : '', memo: typeof r.memo === 'string' ? r.memo : '' }
}

/** 지명타자가 있으면 투수는 타순 밖에 따로 적는다 */
export function checkLineup(l: Lineup): string[] {
  const out: string[] = []
  const used = l.slots.map(s => s.pos).filter(Boolean)
  const dh = used.includes('지명')
  if (l.slots.length < 9) out.push(`타순 ${9 - l.slots.length}자리 비어 있음`)
  const dup = [...new Set(used.filter((p, i) => used.indexOf(p) !== i))]
  if (dup.length) out.push(`${dup.join(', ')} 겹침`)
  const need = POSITIONS.filter(p => p !== '지명' && !(dh && p === '투수'))
  const missing = need.filter(p => !used.includes(p))
  if (l.slots.length >= 9 && missing.length) out.push(`${missing.join(', ')} 없음`)
  if (dh && used.includes('투수')) out.push('지명타자를 쓰면 투수는 타순에서 빼야 함')
  if (dh && !l.pitcher) out.push('투수 없음')
  if (dh && l.pitcher && l.slots.some(s => s.key === l.pitcher)) out.push('투수가 타순에도 있음')
  return out
}
