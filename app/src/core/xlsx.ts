// 시트 하나짜리 엑셀 파일을 만든다. 라이브러리 없이 압축하지 않은 zip으로 묶는다.
export type Style = 'plain' | 'title' | 'text' | 'head' | 'cell' | 'name'
export interface Cell { v: string | number; s?: Style }
export interface Sheet { name: string; widths: number[]; rows: { h?: number; cells: (Cell | null)[] }[]; merges?: string[] }

const STYLES: Style[] = ['plain', 'title', 'text', 'head', 'cell', 'name']
const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const col = (i: number) => String.fromCharCode(65 + i)
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
const NS = 'http://schemas.openxmlformats.org/'

const STYLE_XML = `${XML}<styleSheet xmlns="${NS}spreadsheetml/2006/main"><fonts count="4"><font><sz val="12"/><name val="맑은 고딕"/><family val="3"/><charset val="129"/></font><font><b/><sz val="18"/><name val="맑은 고딕"/><family val="3"/><charset val="129"/></font><font><b/><sz val="12"/><name val="맑은 고딕"/><family val="3"/><charset val="129"/></font><font><sz val="12"/><name val="맑은 고딕"/><family val="3"/><charset val="129"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF1F3F2"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left', 'right', 'top', 'bottom'].map(s => `<${s} style="thin"><color rgb="FFBFC6C2"/></${s}>`).join('')}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6">${[[0, 0, 0, ''], [1, 0, 0, '<alignment vertical="center"/>'], [0, 0, 0, '<alignment vertical="top" wrapText="1"/>'], [2, 2, 1, '<alignment horizontal="center" vertical="center"/>'], [0, 0, 1, '<alignment horizontal="center" vertical="center"/>'], [2, 0, 1, '<alignment horizontal="center" vertical="center" shrinkToFit="1"/>']].map(([f, l, b, a]) => `<xf numFmtId="0" fontId="${f}" fillId="${l}" borderId="${b}" xfId="0" applyFont="1" applyFill="1" applyBorder="1"${a ? ` applyAlignment="1">${a}</xf>` : '/>'}`).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`

function sheetXml(sh: Sheet, strings: string[]) {
  const str = (s: string) => { const i = strings.indexOf(s); return i < 0 ? strings.push(s) - 1 : i }
  const rows = sh.rows.map((r, y) => `<row r="${y + 1}"${r.h ? ` ht="${r.h}" customHeight="1"` : ''}>${r.cells.map((c, x) => {
    if (!c) return ''
    const at = `r="${col(x)}${y + 1}" s="${STYLES.indexOf(c.s ?? 'plain')}"`
    return typeof c.v === 'number' ? `<c ${at}><v>${c.v}</v></c>` : c.v === '' ? `<c ${at}/>` : `<c ${at} t="s"><v>${str(c.v)}</v></c>`
  }).join('')}</row>`).join('')
  return `${XML}<worksheet xmlns="${NS}spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>${sh.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows}</sheetData>${sh.merges?.length ? `<mergeCells count="${sh.merges.length}">${sh.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}<printOptions horizontalCentered="1"/><pageMargins left="0.6" right="0.6" top="0.8" bottom="0.8" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="1"/></worksheet>`
}

const TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }

function zip(files: [string, string][]): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder(), body: Uint8Array[] = [], dir: Uint8Array[] = []
  let at = 0
  const head = (sig: number, n: number, set: (d: DataView) => void) => { const b = new Uint8Array(n), d = new DataView(b.buffer); d.setUint32(0, sig, true); set(d); return b }
  for (const [path, text] of files) {
    const name = enc.encode(path), data = enc.encode(text), sum = crc(data), start = at
    // 날짜는 1980-01-01로 고정한다
    const common = (d: DataView, o: number) => { d.setUint16(o, 20, true); d.setUint16(o + 8, 0x21, true); d.setUint32(o + 10, sum, true); d.setUint32(o + 14, data.length, true); d.setUint32(o + 18, data.length, true); d.setUint16(o + 22, name.length, true) }
    const local = head(0x04034b50, 30, d => common(d, 4))
    body.push(local, name, data); at += 30 + name.length + data.length
    dir.push(head(0x02014b50, 46, d => { d.setUint16(4, 20, true); common(d, 6); d.setUint32(42, start, true) }), name)
  }
  const size = dir.reduce((a, b) => a + b.length, 0)
  const end = head(0x06054b50, 22, d => { d.setUint16(8, files.length, true); d.setUint16(10, files.length, true); d.setUint32(12, size, true); d.setUint32(16, at, true) })
  const all = [...body, ...dir, end], out = new Uint8Array(all.reduce((a, b) => a + b.length, 0))
  let p = 0
  for (const b of all) { out.set(b, p); p += b.length }
  return out
}

export function xlsx(sh: Sheet): Uint8Array<ArrayBuffer> {
  const strings: string[] = [], sheet = sheetXml(sh, strings)
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.', rel = `${NS}officeDocument/2006/relationships`
  return zip([
    ['[Content_Types].xml', `${XML}<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="${type}sharedStrings+xml"/></Types>`],
    ['_rels/.rels', `${XML}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${XML}<workbook xmlns="${NS}spreadsheetml/2006/main" xmlns:r="${rel}"><sheets><sheet name="${esc(sh.name)}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${XML}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/><Relationship Id="rId3" Type="${rel}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`],
    ['xl/worksheets/sheet1.xml', sheet],
    ['xl/styles.xml', STYLE_XML],
    ['xl/sharedStrings.xml', `${XML}<sst xmlns="${NS}spreadsheetml/2006/main" uniqueCount="${strings.length}">${strings.map(s => `<si><t xml:space="preserve">${esc(s)}</t></si>`).join('')}</sst>`],
  ])
}
