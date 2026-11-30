/*
 * Text in and out of the "Try your data" editor. Data goes out as JSON (or CSV for
 * flat tables) without the functions and Dates JSON can't hold, and comes back with
 * them restored from the original, shaped by position: row i borrows from the
 * original's row i, and new rows from its first.
 */

/** A deep copy without functions; Dates become ISO strings (date-only when at midnight UTC). */
export function toPlain(v: unknown): unknown {
  if (v instanceof Date) return isoOf(v)
  if (Array.isArray(v)) return v.map(toPlain)
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(v)) if (typeof x !== 'function' && x !== undefined) out[k] = toPlain(x)
    return out
  }
  return v
}

const isoOf = (d: Date) => (Number.isNaN(+d) ? null : d.toISOString().endsWith('T00:00:00.000Z') ? d.toISOString().slice(0, 10) : d.toISOString())

/** Puts Dates and functions back, using the original as the template. */
export function restore(edited: unknown, original: unknown): unknown {
  if (original instanceof Date && typeof edited === 'string') {
    const d = new Date(edited)
    return Number.isNaN(+d) ? edited : d
  }
  if (Array.isArray(edited)) {
    const tpl = Array.isArray(original) ? original : []
    return edited.map((x, i) => restore(x, tpl[i] ?? tpl[0]))
  }
  if (edited && typeof edited === 'object') {
    const tpl = original && typeof original === 'object' && !Array.isArray(original) ? (original as Record<string, unknown>) : {}
    const out: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(edited)) out[k] = restore(x, tpl[k])
    for (const [k, x] of Object.entries(tpl)) if (typeof x === 'function' && !(k in out)) out[k] = x
    return out
  }
  return edited
}

/* ------------------------------------------------------------------ */
/*  JSON                                                              */
/* ------------------------------------------------------------------ */

/** Pretty JSON with arrays of scalars packed onto lines of ~76 characters, so long series stay readable. */
export function toJson(v: unknown): string {
  return pretty(toPlain(v), '')
}

function pretty(v: unknown, pad: string): string {
  const inner = pad + '  '
  if (Array.isArray(v)) {
    if (!v.length) return '[]'
    if (v.every((x) => x === null || typeof x !== 'object')) {
      const items = v.map((x) => JSON.stringify(x))
      const one = `[${items.join(', ')}]`
      if (one.length + pad.length <= 80) return one
      const lines: string[] = []
      let line = ''
      for (const it of items) {
        if (line && inner.length + line.length + it.length + 2 > 80) lines.push(line), (line = '')
        line += (line ? ' ' : '') + it + ','
      }
      lines.push(line.replace(/,$/, ''))
      return `[\n${lines.map((l) => inner + l).join('\n')}\n${pad}]`
    }
    return `[\n${v.map((x) => inner + pretty(x, inner)).join(',\n')}\n${pad}]`
  }
  if (v && typeof v === 'object') {
    const entries = Object.entries(v)
    if (!entries.length) return '{}'
    const one = `{ ${entries.map(([k, x]) => `${JSON.stringify(k)}: ${JSON.stringify(x)}`).join(', ')} }`
    if (entries.every(([, x]) => x === null || typeof x !== 'object' || (Array.isArray(x) && x.length <= 4)) && one.length + pad.length <= 80) return one
    return `{\n${entries.map(([k, x]) => `${inner}${JSON.stringify(k)}: ${pretty(x, inner)}`).join(',\n')}\n${pad}}`
  }
  return JSON.stringify(v)
}

export function fromJson(text: string, original: unknown): { value?: unknown; error?: string } {
  try {
    return { value: restore(JSON.parse(text), original) }
  } catch (e) {
    return { error: (e as Error).message.replace(/^JSON\.parse: /, '') }
  }
}

/* ------------------------------------------------------------------ */
/*  CSV (flat tables only)                                            */
/* ------------------------------------------------------------------ */

const cell = (v: unknown) => {
  const s = v == null ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(rows: unknown): string {
  const plain = toPlain(rows) as Record<string, unknown>[]
  const keys = [...new Set(plain.flatMap((r) => Object.keys(r)))]
  return [keys.join(','), ...plain.map((r) => keys.map((k) => cell(r[k])).join(','))].join('\n')
}

/** RFC 4180-ish: quoted fields, doubled quotes, commas, tabs or semicolons as separators. */
function parseCsv(text: string): string[][] {
  const first = text.split('\n', 1)[0]
  const sep = first.includes('\t') ? '\t' : !first.includes(',') && first.includes(';') ? ';' : ','
  const rows: string[][] = []
  let row: string[] = []
  let cur = ''
  let q = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (q) {
      if (ch === '"' && text[i + 1] === '"') (cur += '"'), i++
      else if (ch === '"') q = false
      else cur += ch
    } else if (ch === '"') q = true
    else if (ch === sep) row.push(cur), (cur = '')
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cur)
      rows.push(row)
      row = []
      cur = ''
    } else cur += ch
  }
  if (cur || row.length) row.push(cur), rows.push(row)
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

/** Types each cell after the original column: numbers, booleans, null, Dates, else text. */
export function fromCsv(text: string, original: unknown): { value?: unknown; error?: string } {
  const rows = parseCsv(text.trim())
  if (rows.length < 2) return { error: 'Needs a header row and at least one data row' }
  const [head, ...body] = rows
  const keys = head.map((h) => h.trim())
  const tpl = (Array.isArray(original) ? original[0] : {}) as Record<string, unknown>
  const typed = body.map((r, n) => {
    const out: Record<string, unknown> = {}
    keys.forEach((k, i) => {
      const raw = (r[i] ?? '').trim()
      const was = tpl?.[k]
      if (raw === '') out[k] = was === null ? null : undefined
      else if (typeof was === 'string') out[k] = raw
      else if (raw === 'true' || raw === 'false') out[k] = raw === 'true'
      else if (raw !== '' && !Number.isNaN(Number(raw.replace(/_/g, '')))) out[k] = Number(raw.replace(/_/g, ''))
      else out[k] = raw
      if (out[k] === undefined) delete out[k]
    })
    if (r.length > keys.length && r.slice(keys.length).some((c) => c.trim())) throw new Error(`Row ${n + 2} has more cells than the header`)
    return out
  })
  return { value: restore(typed, original) }
}

/* ------------------------------------------------------------------ */
/*  Copy as code                                                      */
/* ------------------------------------------------------------------ */

/** A JS literal: packed like the editor's JSON, identifier keys unquoted, Dates as `new Date('…')`. */
export function toLiteral(v: unknown): string {
  const mark = (x: unknown): unknown =>
    x instanceof Date ? `__date__${isoOf(x)}` : Array.isArray(x) ? x.map(mark) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).filter(([, y]) => typeof y !== 'function' && y !== undefined).map(([k, y]) => [k, mark(y)])) : x
  return pretty(mark(v), '')
    .replace(/"__date__([^"]*)"/g, "new Date('$1')")
    .replace(/"([A-Za-z_$][\w$]*)":/g, '$1:')
}
