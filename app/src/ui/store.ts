import { useCallback, useEffect, useReducer, useState } from 'react'

const mem = new Map<string, string>()
export function read<T>(key: string, init: T): T {
  let v: string | null | undefined = mem.get(key)
  if (v === undefined) try { v = localStorage.getItem(key) } catch { /* 저장이 막힌 창 */ }
  try { return v ? (JSON.parse(v) as T) : init } catch { return init }
}
export function write(key: string, v: unknown) {
  const s = JSON.stringify(v)
  // 저장이 막힌 창에서는 켜 둔 동안만 남는다
  try { localStorage.setItem(key, s); mem.delete(key) } catch { mem.set(key, s) }
}
/** 다른 화면에 다녀와도 보던 탭으로 돌아온다 */
const tabs = new Map<string, unknown>()
export function useTab<T>(key: string, init: T): [T, (v: T) => void] {
  const [v, set] = useState<T>(() => (tabs.has(key) ? (tabs.get(key) as T) : init))
  return [v, x => { tabs.set(key, x); set(x) }]
}
/** 이 기기에 저장. 서버를 붙일 때 이 파일만 바꾼다. 같은 것을 보는 화면은 함께 새로 그린다. */
const watch = new Map<string, Set<() => void>>()
const tell = (key: string) => watch.get(key)?.forEach(f => f())
export function change<T>(key: string, init: T, f: T | ((p: T) => T)) { write(key, typeof f === 'function' ? (f as (p: T) => T)(read(key, init)) : f); tell(key) }
export function useStored<T>(key: string, init: T): [T, (f: T | ((p: T) => T)) => void] {
  const [, draw] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    const set = watch.get(key) ?? new Set<() => void>()
    watch.set(key, set); set.add(draw)
    const other = (e: StorageEvent) => { if (e.key === key || e.key === null) draw() }
    addEventListener('storage', other)
    return () => { set.delete(draw); removeEventListener('storage', other) }
  }, [key])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return [read(key, init), useCallback((f: T | ((p: T) => T)) => change(key, init, f), [key])]
}
