import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { addFolder } from '../crawler/run'
import { findSeqs, outs, parseGame, player, readPlays, statusOf } from '../crawler/parse'
import { checkGame } from '../src/core/stats'
import { sampleLeague } from '../src/core/sample'
import { boxHtml } from './fixture'

const games = sampleLeague().games.filter(g => g.status === 'done')
describe('박스스코어 읽기 (지어낸 HTML)', () => {
  it('60경기를 넣었다 읽으면 같은 경기가 나온다', () => {
    for (const g of games) {
      const { game, unknown } = parseGame(boxHtml(g), g)
      const strip = (x: typeof g) => JSON.parse(JSON.stringify(x, (k, v) => (k === 'plays' ? undefined : v)))
      expect(strip(game)).toEqual(strip({ ...g, innings: { home: g.innings.home.filter(x => x !== null), away: g.innings.away } }))
      expect(unknown).toEqual([])
    }
  })
  const swap = (h: string) => { const [a, b, c, d, e] = h.match(/<table>.*?<\/table>/gs)!; const inn = a.replace(/(<\/tr>)(<tr>.*?<\/tr>)(<tr>.*?<\/tr>)/s, '$1$3$2'); return '경기완료' + [inn, c, b, e, d].join('') }
  it('홈이 먼저 나와도 팀 이름으로 맞춘다', () => {
    for (const g of games.slice(0, 12)) { const x = parseGame(swap(boxHtml(g)), g).game; expect(x.score).toEqual(g.score); expect(x.bat.home.map(b => b.name)).toEqual(g.bat.home.map(b => b.name)); expect(checkGame(x)).toEqual([]) }
  })
  it('팀 이름이 다르면 멈춘다', () => expect(() => parseGame(boxHtml(games[0]), { ...games[0], home: '모르는팀' })).toThrow('다름'))
  it('표 순서가 이닝 표와 다르면 합계에서 걸린다', () => {
    const g = games.find(x => x.score.home !== x.score.away)!
    const [a, b, c, d, e] = boxHtml(g).match(/<table>.*?<\/table>/gs)!
    expect(checkGame(parseGame('경기완료' + [a, c, b, e, d].join(''), g).game).length).toBeGreaterThan(0)
  })
  it('진행 중이면 다른 글자에 상관없이 넣지 않는다', () => expect(parseGame(boxHtml(games[0], '경기중(작성중) 접수종료 경기완료'), games[0]).game.status).toBe('playing'))
  it('한 칸에 두 타석이 br로 나뉘어도 센다', () => { const h = boxHtml(games[0]); const f = (x: string) => JSON.stringify(parseGame(x, games[0]).game, (k, v) => (k === 'plays' ? undefined : v)); const br = h.replace(/([가-힣0-9]+),([가-힣0-9]+)<\/td>/g, '$1<br>$2</td>'); expect(br).toContain('<br>'); expect(f(br)).toBe(f(h)) })
  it('머리글이 빠지면 0으로 채우지 않고 멈춘다', () => expect(() => parseGame(boxHtml(games[0]).replaceAll('<th>투구수</th>', '<th>공</th>'), games[0])).toThrow('투구수'))
  it('날짜가 없으면 멈춘다', () => expect(() => parseGame(boxHtml(games[0]), { ...games[0], date: '' })).toThrow('날짜'))
  it('표가 없으면 빈 기록 대신 오류', () => expect(() => parseGame('<p>경기완료</p>', games[0])).toThrow('표를 찾지 못함'))
  it('이름과 이닝 표기', () => {
    expect(player('홍길동(41)')).toEqual({ name: '홍길동', no: '41' }); expect(player('홍길동')).toEqual({ name: '홍길동', no: '' })
    expect([outs('3.1'), outs('3 2/3'), outs('2⅓'), outs('1/3'), outs('4')]).toEqual([10, 11, 7, 1, 12])
    for (const x of ['3.5', '3 1', '3과 1/3', '3⅓이닝']) expect(() => outs(x), x).toThrow()
    for (const x of ['홍길동 (대타)', '41 홍길동']) expect(() => player(x), x).toThrow()
  })
  it('상태와 번호', () => {
    expect([statusOf('경기완료'), statusOf('경기중(작성중)'), statusOf('경기전')]).toEqual(['done', 'playing', 'before'])
    expect(findSeqs('<a href="?gameScheduleSeq=12&x"></a><a href="?gameScheduleSeq=12"></a><a href="?gameScheduleSeq=7"></a>')).toEqual([12, 7])
  })
  it('모르는 낱말은 모아 둔다', () => {
    expect(readPlays(['좌안', '???', '땅볼 홈']).unknown).toEqual(['???', '땅볼 홈'])
    expect(readPlays(['희플', '중희비', '희생플라이', '희생번트'])).toMatchObject({ sf: 3, unknown: [] })
  })
})
it('폴더로 더하기: 끝난 경기만, 두 번 넣지 않고, 안 맞으면 뺀다', () => {
  const d = mkdtempSync(join(tmpdir(), 'jb-')), out = join(d, 'out', 'games.json')
  const put = (g: (typeof games)[number], html: string) => { writeFileSync(join(d, g.seq + '.html'), html); writeFileSync(join(d, g.seq + '.json'), JSON.stringify({ date: g.date, time: g.time, venue: g.venue, home: g.home, away: g.away })) }
  put(games[0], boxHtml(games[0])); put(games[1], boxHtml(games[1], '경기중(작성중)')); put(games[2], boxHtml({ ...games[2], score: { home: 99, away: 0 } }))
  const a = addFolder(d, out)
  expect(a.added).toEqual([games[0].seq]); expect(a.skipped).toEqual([games[1].seq]); expect(a.held).toHaveLength(1)
  put(games[1], boxHtml(games[1]))
  const b = addFolder(d, out)
  expect(b.added).toEqual([games[1].seq]); expect(b.skipped).toEqual([games[0].seq])
  expect(JSON.parse(readFileSync(out, 'utf8'))).toHaveLength(2)
  expect(addFolder(d, out, [games[0].seq]).added).toEqual([games[0].seq])
  expect(JSON.parse(readFileSync(out, 'utf8'))).toHaveLength(2)
  put(games[3], boxHtml(games[3]).replace('좌안', '모름'))
  expect(addFolder(d, out).held.some(x => x.includes('모르는 말: 모름') || !boxHtml(games[3]).includes('좌안'))).toBe(true)
})
