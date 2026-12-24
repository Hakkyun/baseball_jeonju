import { useCallback, useState } from 'react'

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
/** 이 기기에 저장. Firestore를 붙일 때 이 파일만 바꾼다. */
export function useStored<T>(key: string, init: T): [T, (f: T | ((p: T) => T)) => void] {
  const [box, setBox] = useState(() => ({ key, v: read(key, init) }))
  const cur = box.key === key ? box.v : read(key, init)
  const set = useCallback((f: T | ((p: T) => T)) => {
    setBox(b => {
      const prev = b.key === key ? b.v : read(key, init)
      const v = typeof f === 'function' ? (f as (p: T) => T)(prev) : f
      write(key, v)
      return { key, v }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return [cur, set]
}
