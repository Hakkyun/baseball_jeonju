/**
 * 내려받아 둔 박스스코어 폴더를 읽어 data/games.json에 더한다.
 *   npm run crawl -- <html 폴더> [--again 번호,번호]
 * 폴더에는 경기마다 <번호>.html 과 <번호>.json(date, time, venue, home, away)을 둔다.
 * 끝난 경기만 넣고, 이미 넣은 경기는 건너뛴다(--again에 적은 번호는 새로 읽어 바꾼다).
 * 숫자가 서로 안 맞거나 모르는 말이 있는 경기는 넣지 않고 번호와 이유를 알려 준다.
 * 사이트에서 바로 받는 부분은 페이지를 한 번 확인한 뒤에 붙인다.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { checkGame } from '../src/core/stats'
import type { Game } from '../src/core/types'
import { parseGame } from './parse'

export function addFolder(dir: string, out: string, again: number[] = [], names?: Record<string, string>) {
  const have = new Map<number, Game>((existsSync(out) ? (JSON.parse(readFileSync(out, 'utf8')) as Game[]) : []).map(g => [g.seq, g]))
  const log = { added: [] as number[], skipped: [] as number[], held: [] as string[] }
  for (const f of readdirSync(dir).filter(f => /^\d+\.html$/.test(f)).sort()) {
    const seq = +f.slice(0, -5)
    if (have.has(seq) && !again.includes(seq)) { log.skipped.push(seq); continue }
    try {
      const { game, unknown } = parseGame(readFileSync(join(dir, f), 'utf8'), { ...JSON.parse(readFileSync(join(dir, `${seq}.json`), 'utf8')), seq }, names)
      if (game.status !== 'done') { log.skipped.push(seq); continue }
      const wrong = [...checkGame(game), ...(unknown.length ? [`모르는 말: ${[...new Set(unknown)].join(', ')}`] : [])]
      if (wrong.length) { log.held.push(`${seq}: ${wrong.join(', ')}`); continue }
      have.set(seq, game); log.added.push(seq)
    } catch (e) { log.held.push(`${seq}: ${(e as Error).message}`) }
  }
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, JSON.stringify([...have.values()]))
  return log
}
if (!process.env.VITEST) {
  const a = process.argv.slice(2).filter(x => !x.endsWith('run.ts') && x !== '--')
  const i = a.indexOf('--again')
  const again = i < 0 ? [] : (a.splice(i, 2)[1] ?? '').split(',').map(Number).filter(Boolean)
  if (!a[0] || !existsSync(a[0])) { console.error('html 폴더를 적어 주세요'); process.exit(1) }
  console.log(addFolder(a[0], 'data/games.json', again))
}
