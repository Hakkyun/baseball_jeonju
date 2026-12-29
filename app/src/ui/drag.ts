import { useEffect, useRef, useState, type PointerEvent as Down } from 'react'

export interface Drag { id: string; x: number; y: number; dy: number; over: string }
interface Grab { id: string; sx: number; sy: number; pid: number; touch: boolean; on: boolean; timer?: ReturnType<typeof setTimeout>; off: () => void }
/** 손가락은 잠깐 누르고 있어야 집힌다. 그 전에 움직이면 화면을 미는 것이다. */
const HOLD = 170, SLOP = 9

/** 끌어 놓기. target은 그 점에 있는 놓을 곳의 이름, drop은 놓았을 때 */
export function useDrag(target: (x: number, y: number, d: { id: string; dy: number }) => string, drop: (id: string, over: string) => void) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const g = useRef<Grab | null>(null), at = useRef({ x: 0, y: 0 }), fns = useRef({ target, drop }), eat = useRef(false), top = useRef(0)
  fns.current = { target, drop }
  useEffect(() => {
    // 집은 뒤에는 화면이 같이 밀리지 않게 한다. 미리 걸어 두어야 폰이 따른다.
    const stay = (e: TouchEvent) => { if (g.current?.on && e.cancelable) e.preventDefault() }
    // 끌고 나서 따라오는 누름은 먹는다
    const click = (e: MouseEvent) => { if (eat.current) { eat.current = false; e.preventDefault(); e.stopPropagation() } }
    document.addEventListener('touchmove', stay, { passive: false }); document.addEventListener('click', click, true)
    return () => { document.removeEventListener('touchmove', stay); document.removeEventListener('click', click, true); const c = g.current; if (c) { clearTimeout(c.timer); c.off() } g.current = null }
  }, [])
  // 화면 끝에 가면 천천히 밀어 준다
  useEffect(() => {
    if (!drag) return
    const t = setInterval(() => {
      const y = at.current.y, by = y < 84 ? -9 : y > innerHeight - 96 ? 9 : 0
      if (by) { scrollBy(0, by); see() }
    }, 16)
    return () => clearInterval(t)
  }, [!!drag]) // eslint-disable-line react-hooks/exhaustive-deps
  const see = () => {
    const c = g.current
    if (!c?.on) return
    const { x, y } = at.current, dy = y - c.sy + (scrollY - top.current)
    setDrag({ id: c.id, x, y, dy, over: fns.current.target(x, y, { id: c.id, dy }) })
  }
  const start = () => { const c = g.current; if (!c || c.on) return; c.on = true; top.current = scrollY; try { if (c.touch) navigator.vibrate?.(12) } catch { /* 없으면 그만 */ } see() }
  /** hold가 거짓이면 손가락도 바로 집는다 (손잡이) */
  const bind = (id: string, hold = true) => ({
    onPointerDown: (e: Down) => {
      if (e.button > 0 || g.current) return
      const touch = e.pointerType !== 'mouse', pid = e.pointerId
      at.current = { x: e.clientX, y: e.clientY }
      const move = (m: PointerEvent) => {
        const c = g.current
        if (!c || m.pointerId !== pid) return
        at.current = { x: m.clientX, y: m.clientY }
        if (c.on) return see()
        const far = Math.hypot(m.clientX - c.sx, m.clientY - c.sy)
        if (touch && hold) { if (far > SLOP) end(false) } else if (far > 4) start()
      }
      const end = (ok: boolean) => {
        const c = g.current
        if (!c) return
        clearTimeout(c.timer); c.off(); g.current = null
        if (!c.on) return
        const { x, y } = at.current, over = fns.current.target(x, y, { id: c.id, dy: y - c.sy + (scrollY - top.current) })
        setDrag(null)
        if (ok) { eat.current = true; setTimeout(() => { eat.current = false }, 60); fns.current.drop(c.id, over) }
      }
      const up = (m: PointerEvent) => { if (m.pointerId === pid) end(true) }, stop = (m: PointerEvent) => { if (m.pointerId === pid) end(false) }, esc = (k: KeyboardEvent) => { if (k.key === 'Escape') end(false) }, menu = (m: Event) => { if (touch) m.preventDefault() }
      const on = [['pointermove', move], ['pointerup', up], ['pointercancel', stop], ['keydown', esc], ['contextmenu', menu]] as [string, EventListener][]
      on.forEach(([k, f]) => addEventListener(k, f))
      g.current = { id, sx: e.clientX, sy: e.clientY, pid, touch, on: false, off: () => on.forEach(([k, f]) => removeEventListener(k, f)) }
      if (touch && hold) g.current.timer = setTimeout(start, HOLD)
    },
  })
  return { drag, bind }
}
