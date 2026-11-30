/*
 * "Try your data": turns a chart's specimen into props the page can edit.
 *
 * Every specimen is ordinary source: imports from a data module, maybe a few
 * consts and a useState, then one `<Chart … />`. We read that call, evaluate each
 * prop against the real imported values (only our own source is evaluated, never
 * anything a visitor types), and hand back plain props. Data props (arrays and
 * objects) become editable JSON or CSV; numbers, strings and booleans become
 * controls. One mechanism covers every chart whose data comes in through props.
 */
import type { ComponentType } from 'react'
import { isCollection, type ChartMeta } from '../meta'

/* ------------------------------------------------------------------ */
/*  Sources and the modules a specimen may import                     */
/* ------------------------------------------------------------------ */

const specimenSources = import.meta.glob<string>(['../specimens/*.tsx', '../advanced/*.tsx'], { query: '?raw', import: 'default' })

/** Modules a specimen's props may draw on: chart components, data, and the format helpers. */
const modules = import.meta.glob<Record<string, unknown>>([
  '/src/components/charts/*.tsx',
  '/src/components/charts/*/index.ts',
  '/src/components/charts/*/*.tsx',
  '/src/components/charts/*/*.ts',
  '/src/pages/charts/advanced/*-data.ts',
  '/src/dashboards/*/data.ts',
  '/src/lib/format.ts',
])

/** Specimen files for a chart, as keys of `specimenSources`. */
export function specimenFiles(chart: Pick<ChartMeta, 'source'>): string[] {
  if (!isCollection(chart.source)) return [`../specimens/${chart.source}.tsx`]
  /* A collection's specimens are split across science.tsx, science-b.tsx, … */
  const re = new RegExp(`^\\.\\./advanced/${chart.source}(-[a-z])?\\.tsx$`)
  return Object.keys(specimenSources).filter((f) => re.test(f) && !f.includes('.glyphs.'))
}

/** Repo path (`/src/…`) of a module a specimen imports. */
function modulePath(spec: string, file: string): string | null {
  let base: string
  if (spec.startsWith('@/')) base = '/src/' + spec.slice(2)
  else if (spec.startsWith('./') || spec.startsWith('../')) {
    const dir = file.replace(/^\.\.\//, '/src/pages/charts/').replace(/\/[^/]+$/, '')
    const parts = dir.split('/')
    for (const seg of spec.split('/')) {
      if (seg === '..') parts.pop()
      else if (seg !== '.') parts.push(seg)
    }
    base = parts.join('/')
  } else return null
  for (const p of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`]) if (p in modules) return p
  return null
}

/* ------------------------------------------------------------------ */
/*  Reading the source                                                */
/* ------------------------------------------------------------------ */

/** Index just past the bracket that closes the one at `open`, skipping strings and template literals. */
function closeOf(src: string, open: number): number {
  const pairs: Record<string, string> = { '{': '}', '(': ')', '[': ']' }
  const stack: string[] = []
  let quote: string | null = null
  for (let i = open; i < src.length; i++) {
    const ch = src[i]
    if (quote) {
      if (ch === '\\') i++
      else if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'" || ch === '`') quote = ch
    else if (pairs[ch]) stack.push(pairs[ch])
    else if (ch === stack[stack.length - 1]) {
      stack.pop()
      if (!stack.length) return i + 1
    }
  }
  return -1
}

export interface Usage {
  /** The `<Chart … />` text, with any import alias put back to the export name. */
  text: string
  /** Where the tag starts in the source. */
  start: number
  /** Raw attributes, in order: name, the expression text (strings quoted, bare flags `true`), and where it sits in the source. */
  attrs: { name: string; expr: string; at: [number, number] }[]
  /** The call has children between an open and a close tag. */
  children: boolean
}

/** The first `<Name … />` (or `<Name>…</Name>`) for an export in a specimen source. */
export function findUsage(src: string, name: string): Usage | null {
  const alias = src.match(new RegExp(`\\b${name} as (\\w+)`))?.[1]
  const tag = alias ?? name
  const m = new RegExp(`<${tag}(?=[\\s/>])`).exec(src)
  if (!m) return null

  const attrs: Usage['attrs'] = []
  let i = m.index + tag.length + 1
  let selfClosed = false
  for (;;) {
    while (/\s/.test(src[i] ?? '')) i++
    if (src.startsWith('/>', i)) {
      selfClosed = true
      i += 2
      break
    }
    if (src[i] === '>') {
      i++
      break
    }
    if (src[i] === '{') {
      /* {...spread}: keep as an attribute the evaluator will reject. */
      const end = closeOf(src, i)
      if (end < 0) return null
      attrs.push({ name: '...', expr: src.slice(i + 1, end - 1), at: [i, end] })
      i = end
      continue
    }
    const nm = /^[\w-]+/.exec(src.slice(i))
    if (!nm) return null
    const from = i
    i += nm[0].length
    if (src[i] !== '=') {
      attrs.push({ name: nm[0], expr: 'true', at: [from, i] })
      continue
    }
    i++
    if (src[i] === '"' || src[i] === "'") {
      const q = src[i]
      const end = src.indexOf(q, i + 1)
      attrs.push({ name: nm[0], expr: JSON.stringify(src.slice(i + 1, end)), at: [from, end + 1] })
      i = end + 1
    } else if (src[i] === '{') {
      const end = closeOf(src, i)
      if (end < 0) return null
      attrs.push({ name: nm[0], expr: src.slice(i + 1, end - 1).trim(), at: [from, end] })
      i = end
    } else return null
  }

  let end = i
  if (!selfClosed) {
    const close = src.indexOf(`</${tag}>`, end)
    if (close < 0) return null
    end = close + tag.length + 3
  }
  const lineStart = src.lastIndexOf('\n', m.index) + 1
  const indent = src.slice(lineStart, m.index).match(/^\s*/)![0].length
  let text = src
    .slice(m.index, end)
    .split('\n')
    .map((l, k) => (k === 0 ? l : l.slice(Math.min(indent, l.match(/^\s*/)![0].length))))
    .join('\n')
  if (alias) text = text.replace(new RegExp(`(</?)${alias}\\b`, 'g'), `$1${name}`)
  /* Layout classes belong to the specimen's frame, not to the chart. */
  text = text.replace(/\s+className="mt-\d+"/, '')
  return { text, start: m.index, attrs: attrs.filter((a) => !(a.name === 'className' && /^"mt-\d+"$/.test(a.expr))), children: !selfClosed }
}

/** Named imports: local name → [module path, exported name]. Type-only imports are skipped. */
function importsOf(src: string, file: string): Map<string, [string, string]> {
  const out = new Map<string, [string, string]>()
  for (const m of src.matchAll(/import\s+(type\s+)?\{([^}]*)\}\s*from\s*'([^']+)'/g)) {
    if (m[1]) continue
    const path = modulePath(m[3], file)
    if (!path) continue
    for (const raw of m[2].split(',')) {
      const part = raw.trim()
      if (!part || part.startsWith('type ')) continue
      const [exported, local = exported] = part.split(/\s+as\s+/).map((s) => s.trim())
      out.set(local, [path, exported])
    }
  }
  return out
}

/** TypeScript that `new Function` can't read, removed: casts, generics on hooks, annotations, `!`. */
function stripTs(code: string): string {
  return code
    /* Arrow parameters: (v: number, i: number): string => … */
    .replace(/\(([^()]*)\)\s*(?::\s*[\w[\]<>|' ]+?\s*)?=>/g, (_, params: string) => `(${params.replace(/\s*:\s*[^,]+/g, '')}) =>`)
    .replace(/\s+as\s+const\b/g, '')
    .replace(/\s+as\s+\[[^\]]*\]/g, '')
    .replace(/\s+as\s+(?:'[^']*'|"[^"]*"|[\w.]+(?:<[^<>]*>)?(?:\[\])?)(?:\s*\|\s*(?:'[^']*'|"[^"]*"|[\w.]+(?:\[\])?))*/g, '')
    .replace(/\b(useState|useMemo|useRef|useCallback)<[^()]*?>\(/g, '$1(')
    .replace(/^(\s*(?:const|let)\s+\w+)\s*:\s*[^=]+=/gm, '$1 =')
    .replace(/(\w|\)|\])!(?=[.\s,)\]};[])/g, '$1')
}

/** `const` statements at one indentation depth (0 for module level; the first one's depth when omitted). */
function constStatements(code: string, depth?: number): string[] {
  const out: string[] = []
  const re = /^([ \t]*)(?:export\s+)?(?:const|let)\s/gm
  let m: RegExpExecArray | null
  const want = depth ?? /^([ \t]*)(?:const|let)\s/m.exec(code)?.[1].length
  if (want === undefined) return out
  while ((m = re.exec(code))) {
    if (m[1].length !== want) continue
    const eq = code.indexOf('=', m.index)
    if (eq < 0) break
    /* The statement runs until its value's brackets close and the line ends. */
    let i = eq + 1
    for (; i < code.length; i++) {
      const ch = code[i]
      if (ch === '{' || ch === '(' || ch === '[') {
        const end = closeOf(code, i)
        if (end < 0) break
        i = end - 1
      } else if (ch === '\n') {
        const rest = code.slice(i + 1)
        if (!/^\s*[.?:|&+\-*/]/.test(rest)) break
      } else if (ch === "'" || ch === '"' || ch === '`') {
        const end = code.indexOf(ch, i + 1)
        if (end < 0) break
        i = end
      }
    }
    out.push(code.slice(m.index, i).trim().replace(/^export\s+/, ''))
    re.lastIndex = i
  }
  return out
}

/** Names a `const` statement declares: `a`, `[a, b]`, `{ a, b: c }`. */
function declared(stmt: string): string[] {
  const m = /^(?:const|let)\s+(\w+|\[[^\]]*\]|\{[^}]*\})\s*=/.exec(stmt)
  if (!m) return []
  if (/^\w+$/.test(m[1])) return [m[1]]
  return m[1]
    .slice(1, -1)
    .split(',')
    .map((p) => p.split(':').pop()!.split('=')[0].trim())
    .filter((n) => /^\w+$/.test(n))
}

/* Hooks run once, outside React: the specimen's first state is what we show. */
const hookShims: Record<string, unknown> = {
  useState: (v: unknown) => [typeof v === 'function' ? (v as () => unknown)() : v, () => {}],
  useMemo: (f: () => unknown) => f(),
  useCallback: (f: unknown) => f,
  useRef: (v: unknown) => ({ current: v }),
  useId: () => 'try',
  useEffect: () => {},
  useLayoutEffect: () => {},
}

function run(scope: Record<string, unknown>, body: string): unknown {
  const names = Object.keys(scope).filter((n) => /^[A-Za-z_$][\w$]*$/.test(n))
  return new Function(...names, body)(...names.map((n) => scope[n]))
}

/* ------------------------------------------------------------------ */
/*  Fields                                                            */
/* ------------------------------------------------------------------ */

export type Field =
  | { name: string; kind: 'data'; value: unknown; flat: boolean; size: number }
  | { name: string; kind: 'number'; value: number }
  | { name: string; kind: 'string'; value: string }
  | { name: string; kind: 'boolean'; value: boolean }

export interface Demo {
  Component: ComponentType<Record<string, unknown>>
  props: Record<string, unknown>
  fields: Field[]
  usage: Usage
  /** Attribute expressions by prop name, for "copy code". */
  exprs: Record<string, string>
  /** The specimen's source file and its key, so the whole specimen can be rendered with these props swapped in. */
  source: { file: string; text: string }
}

export type Resolved = { ok: true; demo: Demo } | { ok: false; reason: 'built-in' | 'unsupported'; why?: string }

const SKIP_CONTROLS = new Set(['ariaLabel', 'className', 'id', 'locale', 'currency'])

/**
 * Data a visitor can edit: arrays, plain objects, scalars and Dates. Functions inside
 * (a row's own formatter, say) are allowed: the editor hides them and puts them back.
 * React elements and class instances are not.
 */
export function isEditable(v: unknown, depth = 0): boolean {
  if (depth > 12) return false
  if (v === null || v === undefined || typeof v === 'function' || ['string', 'number', 'boolean'].includes(typeof v)) return true
  if (v instanceof Date) return true
  if (Array.isArray(v)) return v.every((x) => isEditable(x, depth + 1))
  if (typeof v === 'object') {
    const proto = Object.getPrototypeOf(v)
    if (proto !== Object.prototype && proto !== null) return false
    if ('$$typeof' in (v as object)) return false
    return Object.values(v as object).every((x) => isEditable(x, depth + 1))
  }
  return false
}

/** An array of objects whose values are all scalars: shown as a CSV table too. */
export const isFlat = (v: unknown): boolean =>
  Array.isArray(v) &&
  v.length > 0 &&
  v.every(
    (r) =>
      r && typeof r === 'object' && !Array.isArray(r) && !(r instanceof Date) && Object.values(r).every((x) => x == null || x instanceof Date || typeof x === 'function' || typeof x !== 'object'),
  )

/** Evaluates a chart's specimen into props, or says why it can't. */
export async function resolveDemo(chart: Pick<ChartMeta, 'source' | 'exportName'>): Promise<Resolved> {
  for (const file of specimenFiles(chart)) {
    const src = await specimenSources[file]?.()
    if (!src) continue
    const usage = findUsage(src, chart.exportName)
    if (!usage) continue
    return evaluate(src, file, usage, chart.exportName)
  }
  return { ok: false, reason: isCollection(chart.source) || chart.source === 'kit' ? 'unsupported' : 'built-in', why: 'no usage' }
}

async function evaluate(src: string, file: string, usage: Usage, exportName: string): Promise<Resolved> {
  /* Dashboard charts are drawn for their dashboard: their data lives inside the component. */
  const fromDashboard = file.startsWith('../specimens/') && !file.endsWith('/kit.tsx')
  /* Children are a centre label or similar decoration: left out, the chart draws without them. */
  const imports = importsOf(src, file)

  /* Load only the modules the specimen imports from. */
  const paths = [...new Set([...imports.values()].map(([p]) => p))]
  const loaded = new Map(await Promise.all(paths.map(async (p) => [p, await modules[p]().catch(() => ({}))] as const)))
  const scope: Record<string, unknown> = { ...hookShims }
  for (const [local, [p, exported]] of imports) {
    const mod = loaded.get(p) as Record<string, unknown> | undefined
    if (mod && exported in mod) scope[local] = mod[exported]
  }

  const imp = [...imports.entries()].find(([local, [, exported]]) => exported === exportName || local === exportName)
  const Component = imp ? (scope[imp[0]] as Demo['Component']) : undefined
  if (typeof Component !== 'function' && typeof Component !== 'object') return { ok: false, reason: fromDashboard ? 'built-in' : 'unsupported', why: 'component' }

  /* Module-level consts, then the specimen function's own, in order. Ones that fail are left out. */
  const fnStart = Math.max(src.lastIndexOf('\nfunction ', usage.start), src.lastIndexOf('\nexport function ', usage.start))
  const header = src.slice(0, fnStart < 0 ? usage.start : fnStart)
  let body = ''
  if (fnStart >= 0) {
    const paren = src.indexOf('(', fnStart)
    const brace = src.indexOf('{', closeOf(src, paren))
    body = src.slice(brace + 1, src.lastIndexOf('return', usage.start))
  }
  const statements = [...constStatements(header, 0), ...constStatements(body)]
  for (const raw of statements) {
    const stmt = stripTs(raw)
    const names = declared(stmt)
    if (!names.length) continue
    try {
      Object.assign(scope, run(scope, `${stmt}\nreturn { ${names.join(', ')} }`) as object)
    } catch {
      /* depends on something we don't load; fine unless a prop needs it */
    }
  }

  /* Drawn inside `items.map((c) => …)`: show the first item. */
  const before = src.slice(Math.max(0, fnStart), usage.start)
  for (const m of before.matchAll(/([\w.()'"]+)\.map\(\(?\s*(\w+)(?:\s*,\s*(\w+))?\s*\)?\s*=>/g)) {
    try {
      const list = run(scope, `return (${stripTs(m[1])})`)
      if (Array.isArray(list) && list.length) {
        scope[m[2]] = list[0]
        if (m[3]) scope[m[3]] = 0
      }
    } catch {
      /* not something we can evaluate */
    }
  }

  const props: Record<string, unknown> = {}
  const exprs: Record<string, string> = {}
  /* A prop we can't evaluate (an icon, say) is left out and the chart falls back to its default. */
  const missing: string[] = []
  for (const { name, expr } of usage.attrs) {
    if (name === '...') return { ok: false, reason: 'unsupported', why: 'spread' }
    try {
      props[name] = run(scope, `return (${stripTs(expr)})`)
      exprs[name] = expr
    } catch {
      missing.push(name)
    }
  }
  if (fromDashboard && missing.length) return { ok: false, reason: 'built-in', why: `prop ${missing[0]}` }

  const fields: Field[] = []
  for (const [name, value] of Object.entries(props)) {
    if (typeof value === 'object' && value !== null && !(value instanceof Date)) {
      if (!isEditable(value) || typeof value === 'function') continue
      fields.push({ name, kind: 'data', value, flat: isFlat(value), size: JSON.stringify(value)?.length ?? 0 })
    } else if (!SKIP_CONTROLS.has(name)) {
      if (typeof value === 'number') fields.push({ name, kind: 'number', value })
      else if (typeof value === 'string') fields.push({ name, kind: 'string', value })
      else if (typeof value === 'boolean') fields.push({ name, kind: 'boolean', value })
    }
  }
  /* Data first, biggest first: the main dataset leads. */
  fields.sort((a, b) => (a.kind === 'data' ? 0 : 1) - (b.kind === 'data' ? 0 : 1) || (b.kind === 'data' && a.kind === 'data' ? b.size - a.size : 0))
  if (!fields.length) return { ok: false, reason: missing.length ? 'unsupported' : 'built-in', why: missing.length ? `prop ${missing[0]}` : undefined }
  /* A chart drawn from one number (a gauge, a ring) still has something to try: its value. */
  if (!fields.some((f) => f.kind === 'data') && !usage.attrs.some((a) => /^(value|values|percent|progress)$/.test(a.name))) return { ok: false, reason: 'built-in' }
  return { ok: true, demo: { Component, props, fields, usage, exprs, source: { file, text: src } } }
}
