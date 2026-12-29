import type { Lineup, Position } from '../core/lineup'

type Spot = [Position, number, number]
const WIDE: Spot[] = [['좌익', 84, 62], ['중견', 220, 36], ['우익', 356, 62], ['유격', 158, 112], ['2루', 282, 112], ['3루', 106, 172], ['1루', 334, 172], ['투수', 220, 172], ['포수', 220, 254]]
/** 홈의 좁은 칸. 지명은 수비 자리가 없어 그라운드 밖 오른쪽 아래에 둔다. */
const SMALL: Spot[] = [['좌익', 48, 50], ['중견', 146, 26], ['우익', 244, 50], ['유격', 98, 96], ['2루', 194, 96], ['3루', 48, 150], ['투수', 146, 150], ['1루', 244, 150], ['포수', 146, 222]]

/** 칸은 늘 같은 크기. 긴 이름은 글자를 조금 줄이고, 그래도 넘치면 줄임표 */
export function fit(name: string, room: number, size: number) {
  const em = (s: string) => [...s].reduce((a, c) => a + (c > '\u1100' ? 0.9 : c === ' ' ? 0.3 : 0.62), 0)
  if (em(name) * size <= room) return { text: name, size }
  const small = Math.max(size - 2, Math.floor(room / em(name) * 10) / 10)
  if (em(name) * small <= room) return { text: name, size: small }
  let t = [...name]
  while (t.length > 1 && (em(t.join('')) + 0.8) * small > room) t = t.slice(0, -1)
  return { text: t.join('').trim() + '…', size: small }
}

export function FieldMap({ lu, name, small }: { lu: Lineup; name: (key: string) => string; small?: boolean }) {
  const dh = lu.slots.find(s => s.pos === '지명')
  const at = (pos: Position) => name(lu.slots.find(s => s.key && s.pos === pos)?.key ?? (pos === '투수' ? lu.pitcher : ''))
  const [w, h, size] = small ? [66, 40, 13] : [68, 40, 13]
  const spots: Spot[] = [...(small ? SMALL : WIDE), ...(dh ? [(small ? ['지명', 244, 222] : ['지명', 372, 254]) as Spot] : [])]
  return (
    <svg viewBox={small ? '0 0 292 246' : '0 0 440 292'} role="img" aria-label={'수비 배치. ' + spots.map(([p]) => `${p} ${at(p) || '비어 있음'}`).join(', ')}>
      {small ? <>
        <path fill="#7FDDBC" d="M146 240 6 98C64 -14 228 -14 286 98z" />
        <path fill="#EDC48F" d="M146 240 70 163C86 82 206 82 222 163z" />
        <path fill="#7FDDBC" stroke="#fff" strokeWidth="2" d="M146 212 98 166 146 122 194 166z" />
      </> : <>
        <path fill="#7FDDBC" d="M220 288 10 104C96 -20 344 -20 430 104z" />
        <path fill="#EDC48F" d="M220 288 108 180C132 92 308 92 332 180z" />
        <path fill="#7FDDBC" stroke="#fff" strokeWidth="2" d="M220 250 152 188 220 132 288 188z" />
      </>}
      {spots.map(([pos, x, y]) => {
        const who = at(pos), f = fit(who, w - 8, size)
        return (
          <g key={pos} transform={`translate(${x} ${y})`} textAnchor="middle">
            <title>{`${pos} ${who || '비어 있음'}`}</title>
            <rect x={-w / 2} y={-h / 2} width={w} height={h} rx="10" fill="#fff" stroke={who ? '#C3CAC6' : '#AEB6B1'} strokeDasharray={who ? undefined : '3 3'} />
            <text y="-3.5" fontSize="12" fill="#646B67">{pos}</text>
            <text y={11.5} fontSize={f.size} fontWeight={who ? 700 : 400} fill={who ? '#1F2421' : '#646B67'}>{f.text || '-'}</text>
          </g>
        )
      })}
    </svg>
  )
}
/** 어느 자리가 비었는지 한눈에 보는 수비 배치. 라인업 화면에서는 PC에서만 보인다. */
export const Field = (p: { lu: Lineup; name: (key: string) => string }) => <section className="card field"><FieldMap {...p} /></section>
