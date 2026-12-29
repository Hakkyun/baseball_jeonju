export const POSITIONS = ['투수', '포수', '1루', '2루', '3루', '유격', '좌익', '중견', '우익', '지명'] as const
export type Position = (typeof POSITIONS)[number]
/** 타순 한 칸. key가 비면 사람을 기다리는 자리, pos가 비면 아직 자리를 못 받은 사람 */
export interface Slot { key: string; pos: Position | '' }
/** dh: 지명타자를 쓰는가. 쓰면 투수는 타순 밖(pitcher)에 있다. */
export interface Lineup { slots: Slot[]; dh: boolean; pitcher: string; memo: string }

export const emptyLineup = (dh = false): Lineup => ({ slots: [], dh, pitcher: '', memo: '' })
/** 채워야 하는 자리 */
export const needed = (dh: boolean): Position[] => POSITIONS.filter(p => dh || p !== '지명')

/** 저장된 것이 비거나 깨져 있어도 한 사람 한 자리, 아홉 칸을 지킨다 */
export function toLineup(raw: unknown): Lineup {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Lineup>
  const read = (Array.isArray(r.slots) ? r.slots : []).filter(s => typeof s?.key === 'string').map((s): Slot => ({ key: s.key, pos: POSITIONS.includes(s.pos as Position) ? s.pos : '' }))
  const dh = typeof r.dh === 'boolean' ? r.dh : read.some(s => s.pos === '지명')
  let pitcher = dh && typeof r.pitcher === 'string' ? r.pitcher : ''
  const keys = new Set<string>(pitcher ? [pitcher] : []), at = new Set<string>(), slots: Slot[] = []
  for (const s of read) {
    if (s.key && keys.has(s.key)) continue
    let pos = s.pos
    if (at.has(pos) || (pos === '지명' && !dh)) pos = ''
    if (pos === '투수' && dh) { if (!pitcher && s.key) { pitcher = s.key; keys.add(s.key); continue } pos = '' }
    if ((!s.key && !pos) || slots.length >= 9) continue
    if (s.key) keys.add(s.key)
    if (pos) at.add(pos)
    slots.push({ key: s.key, pos })
  }
  return { slots, dh, pitcher, memo: typeof r.memo === 'string' ? r.memo : '' }
}

const put = (l: Lineup, i: number, s: Slot): Slot[] => l.slots.map((x, n) => (n === i ? s : x))
export const whoAt = (l: Lineup, pos: Position) => (pos === '투수' && l.dh ? l.pitcher : l.slots.find(s => s.pos === pos)?.key ?? '')
export const posOf = (l: Lineup, key: string): Position | '' => (l.dh && key && l.pitcher === key ? '투수' : l.slots.find(s => s.key === key)?.pos ?? '')

/** 사람을 자리에 놓는다. 새로 놓은 사람은 타순 맨 뒤로, 이미 있던 사람은 타순 그대로 자리만 바뀐다. */
export function place(l: Lineup, key: string, pos: Position): Lineup {
  if (!key || !needed(l.dh).includes(pos) || posOf(l, key) === pos) return l
  const from = l.slots.findIndex(s => s.key === key), was = l.dh && l.pitcher === key
  if (pos === '투수' && l.dh) {
    // 있던 투수는 그 사람이 있던 칸으로 간다
    return from < 0 ? { ...l, pitcher: key } : { ...l, pitcher: key, slots: l.pitcher || l.slots[from].pos ? put(l, from, { key: l.pitcher, pos: l.slots[from].pos }) : l.slots.filter((_, i) => i !== from) }
  }
  const to = l.slots.findIndex(s => s.pos === pos)
  if (from >= 0) {
    const old = l.slots[from].pos
    if (to < 0) return { ...l, slots: put(l, from, { key, pos }) }
    const slots = l.slots.map((s, i) => (i === from ? { key, pos } : i === to ? { key: s.key, pos: old } : s))
    return { ...l, slots: slots.filter(s => s.key || s.pos) }
  }
  const pitcher = was ? (to < 0 ? '' : l.slots[to].key) : l.pitcher
  if (to >= 0) return { ...l, pitcher, slots: put(l, to, { key, pos }) }
  if (l.slots.length < 9) return { ...l, pitcher, slots: [...l.slots, { key, pos }] }
  const free = l.slots.findIndex(s => !s.pos)
  return free < 0 ? l : { ...l, pitcher, slots: put(l, free, { key, pos }) }
}
/** 뺀다. 가운데 칸은 자리만 남겨 뒤 타순이 당겨지지 않게 한다. */
export function remove(l: Lineup, key: string): Lineup {
  if (l.dh && l.pitcher === key) return { ...l, pitcher: '' }
  const i = l.slots.findIndex(s => s.key === key)
  if (!key || i < 0) return l
  const slots = i === l.slots.length - 1 || !l.slots[i].pos ? l.slots.filter((_, n) => n !== i) : put(l, i, { key: '', pos: l.slots[i].pos })
  return { ...l, slots: slots.some(s => s.key) ? slots : [] }
}
/** 지명타자를 켜면 투수가 있던 타순을 지명이 이어받고, 끄면 그 타순에 투수가 돌아온다. */
export function setDh(l: Lineup, dh: boolean): Lineup {
  if (l.dh === dh) return l
  if (dh) {
    const i = l.slots.findIndex(s => s.pos === '투수')
    return { ...l, dh, pitcher: i < 0 ? '' : l.slots[i].key, slots: i < 0 ? l.slots : put(l, i, { key: '', pos: '지명' }) }
  }
  const i = l.slots.findIndex(s => s.pos === '지명'), back: Slot = { key: l.pitcher, pos: '투수' }, base = { ...l, dh, pitcher: '' }
  if (i >= 0) return { ...base, slots: put(l, i, back) }
  return l.pitcher ? place(base, l.pitcher, '투수') : base
}
export function moveOrder(l: Lineup, from: number, to: number): Lineup {
  const s = [...l.slots], j = Math.max(0, Math.min(s.length - 1, to))
  if (from === j || !s[from]) return l
  s.splice(j, 0, ...s.splice(from, 1))
  return { ...l, slots: s }
}
/** 못 오게 된 사람의 자리를 비운다. 타순과 수비 자리는 그대로 둔다. */
export const without = (l: Lineup, gone: (key: string) => boolean): Lineup => ({ ...l, pitcher: l.pitcher && gone(l.pitcher) ? '' : l.pitcher, slots: l.slots.map(s => (s.key && gone(s.key) ? { key: '', pos: s.pos } : s)).filter(s => s.key || s.pos) })
/** 지난 라인업을 가져온다. 이번에 안 오는 사람의 자리는 비우고 메모는 두고 온다. */
export const reuse = (from: Lineup, comes: (key: string) => boolean): Lineup => ({ ...without(from, k => !comes(k)), memo: '' })
export const sameLineup = (a: Lineup, b: Lineup) => { const t = (l: Lineup) => JSON.stringify([l.slots, l.dh, l.pitcher, l.memo.trim()]); return t(a) === t(b) }
export const people = (l: Lineup) => [...l.slots.map(s => s.key), l.pitcher].filter(Boolean)

/** 아직 비어 있는 자리 */
export const openSpots = (l: Lineup): Position[] => needed(l.dh).filter(p => !whoAt(l, p))
export function checkLineup(l: Lineup): string[] {
  const open = openSpots(l)
  return open.length ? [open.length > 3 ? `${open.length}자리 비어 있음` : `${open.join(', ')} 비어 있음`] : []
}
