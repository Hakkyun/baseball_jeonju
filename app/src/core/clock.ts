import type { League } from './types'
const two = (n: number) => String(n).padStart(2, '0')
/** 지금 때를 YYYY-MM-DDTHH:MM으로. 예시 기록은 적어 둔 때에 멈춰 있다. */
export const nowOf = (l: League, d = new Date()) => l.now ?? `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`
