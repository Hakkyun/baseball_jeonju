interface Host { use(name: 'downloads'): Promise<{ save(r: { filename: string; data: Blob }): Promise<unknown> } | null> }
const host = () => (typeof window === 'undefined' ? undefined : (window as unknown as { claude?: Host }).claude)
const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/** 저장 길을 미리 열어 둔다 */
export const warmSave = () => void host()?.use?.('downloads')?.catch(() => null)

/** 파일로 저장한다. 눌러 보기 페이지 안에서는 그 페이지가 주는 저장 길을 쓴다. 돌려주는 글은 화면에 보일 말 */
export async function saveFile(filename: string, bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const data = new Blob([bytes], { type: TYPE }), h = host()
  if (h?.use) {
    try {
      const d = await h.use('downloads')
      if (!d) return '여기서는 파일을 저장할 수 없음'
      await d.save({ filename, data })
      return '저장됨'
    } catch (e) { return ['declined', 'rate_limited'].includes((e as { code?: string } | null)?.code ?? '') ? '' : '여기서는 파일을 저장할 수 없음' }
  }
  const url = URL.createObjectURL(data), a = document.createElement('a')
  a.href = url; a.download = filename
  document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
  return '저장됨'
}
