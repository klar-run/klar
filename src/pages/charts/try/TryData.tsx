/*
 * "Try your data": the chart's own data as JSON or CSV on the left, the chart on the
 * right, redrawn as you type. Works for any chart whose specimen passes data through
 * props (see ./resolve.ts). Shareable through the URL; copies as ready-to-paste JSX.
 */
import { Component, createElement, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { AlertTriangle, Check, Code2, FileUp, Link2, RotateCcw } from 'lucide-react'
import { Card } from '@/components/ui'
import { cn } from '@/lib/cn'
import type { ChartMeta } from '../meta'
import { fromCsv, fromJson, toCsv, toJson, toLiteral, toPlain } from './codec'
import { isEditable, type Demo, type Field } from './resolve'
import { TryValues, liveSpecimen } from './live'

/** The specimen wired to the editor, once built; null until then or if it can't be built. */
function useLive(chart: ChartMeta, demo: Demo): ComponentType | null {
  const [Live, setLive] = useState<{ C: ComponentType } | null>(null)
  useEffect(() => {
    let alive = true
    setLive(null)
    liveSpecimen(chart, demo).then((C) => alive && setLive(C ? { C } : null))
    return () => {
      alive = false
    }
  }, [chart, demo])
  return Live?.C ?? null
}

/* ------------------------------------------------------------------ */
/*  Share: changed values, deflated into ?data=                       */
/* ------------------------------------------------------------------ */

import { PARAM } from './index'

async function encode(values: Record<string, unknown>): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(values))
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))
  const out = new Uint8Array(await new Response(stream).arrayBuffer())
  let bin = ''
  out.forEach((b) => (bin += String.fromCharCode(b)))
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function decode(s: string): Promise<Record<string, unknown> | null> {
  try {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'))
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
    return JSON.parse(await new Response(stream).text())
  } catch {
    return null
  }
}


/* ------------------------------------------------------------------ */
/*  The panel                                                         */
/* ------------------------------------------------------------------ */

type DataField = Extract<Field, { kind: 'data' }>
type Format = 'json' | 'csv'
interface Draft {
  text: string
  format: Format
  error?: string
}

const textOf = (_f: DataField, v: unknown, format: Format) => (format === 'csv' ? toCsv(v) : toJson(v))

export default function TryData({ chart, demo, maxWidth }: { chart: ChartMeta; demo: Demo; maxWidth?: number }) {
  const dataFields = useMemo(() => demo.fields.filter((f): f is DataField => f.kind === 'data'), [demo])
  const controls = useMemo(() => demo.fields.filter((f) => f.kind !== 'data'), [demo])

  const initialDrafts = () =>
    Object.fromEntries(
      dataFields.map((f) => [
        f.name,
        {
          text: textOf(f, f.value, f.flat ? 'csv' : 'json'),
          format: f.flat ? 'csv' : 'json',
        } as Draft,
      ]),
    )
  const [values, setValues] = useState<Record<string, unknown>>({})
  const [drafts, setDrafts] = useState<Record<string, Draft>>(initialDrafts)
  const [active, setActive] = useState(dataFields[0]?.name)
  const [rev, setRev] = useState(0)

  /* Reset when the chart changes; seed from a shared link once. */
  useEffect(() => {
    setValues({})
    setDrafts(initialDrafts())
    setActive(dataFields[0]?.name)
    const shared = new URLSearchParams(window.location.search).get(PARAM)
    if (!shared) return
    decode(shared).then((got) => {
      if (!got) return
      const next: Record<string, unknown> = {}
      const nextDrafts: Record<string, Draft> = {}
      for (const f of demo.fields) {
        if (!(f.name in got)) continue
        if (f.kind === 'data') {
          const parsed = fromJson(JSON.stringify(got[f.name]), f.value)
          if (parsed.error) continue
          next[f.name] = parsed.value
          const format: Format = f.flat ? 'csv' : 'json'
          nextDrafts[f.name] = {
            text: textOf(f, parsed.value, format),
            format,
          }
        } else if (typeof got[f.name] === typeof f.value) next[f.name] = got[f.name]
      }
      setValues(next)
      setDrafts((d) => ({ ...d, ...nextDrafts }))
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo])

  /* Charts drawn from one number (a gauge, a ring) have options but no dataset. */
  const field = (dataFields.find((f) => f.name === active) ?? dataFields[0]) as DataField
  const draft = field ? drafts[field.name] : undefined

  /* Parse as you type, a beat after the last key. */
  const timer = useRef<number>(0)
  const edit = (text: string) => {
    setDrafts((d) => ({ ...d, [field.name]: { ...d[field.name], text } }))
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      const parsed = draft?.format === 'csv' ? fromCsv(text, field.value) : fromJson(text, field.value)
      setDrafts((d) => ({
        ...d,
        [field.name]: { ...d[field.name], text, error: parsed.error },
      }))
      if (!parsed.error) {
        setValues((v) => ({ ...v, [field.name]: parsed.value }))
        setRev((r) => r + 1)
      }
    }, 280)
  }

  const setFormat = (format: Format) => {
    const current = values[field.name] ?? field.value
    setDrafts((d) => ({
      ...d,
      [field.name]: { text: textOf(field, current, format), format },
    }))
  }

  const reset = () => {
    setValues({})
    setDrafts(initialDrafts())
    setRev((r) => r + 1)
    const url = new URL(window.location.href)
    url.searchParams.delete(PARAM)
    window.history.replaceState(window.history.state, '', url)
  }

  const props = useMemo(() => ({ ...demo.props, ...values }), [demo, values])
  const Live = useLive(chart, demo)
  const changed = Object.keys(values).length > 0

  /* File import: CSV, TSV or JSON from disk. */
  const file = useRef<HTMLInputElement>(null)
  const importFile = async (f: File) => {
    const text = await f.text()
    const isJson = /\.json$/i.test(f.name) || /^\s*[[{]/.test(text)
    const format: Format = isJson || !field.flat ? 'json' : 'csv'
    setDrafts((d) => ({ ...d, [field.name]: { ...d[field.name], format } }))
    const parsed = format === 'csv' ? fromCsv(text, field.value) : fromJson(text, field.value)
    setDrafts((d) => ({
      ...d,
      [field.name]: { text, format, error: parsed.error },
    }))
    if (!parsed.error) {
      setValues((v) => ({ ...v, [field.name]: parsed.value }))
      setRev((r) => r + 1)
    }
  }

  const [flash, setFlash] = useState<'link' | 'code' | null>(null)
  const done = (what: 'link' | 'code') => {
    setFlash(what)
    window.setTimeout(() => setFlash(null), 1500)
  }
  const share = async () => {
    const url = new URL(window.location.href)
    if (changed) url.searchParams.set(PARAM, await encode(Object.fromEntries(Object.entries(values).map(([k, v]) => [k, toPlain(v)]))))
    else url.searchParams.delete(PARAM)
    window.history.replaceState(window.history.state, '', url)
    await navigator.clipboard?.writeText(url.toString())
    done('link')
  }
  const copyCode = async () => {
    await navigator.clipboard?.writeText(codeFor(chart, demo, values))
    done('code')
  }

  const current = field ? (values[field.name] ?? field.value) : undefined
  const rows = Array.isArray(current) ? current : null

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(300px,0.82fr)_minmax(0,1.18fr)] lg:gap-4">
      {/* Editor */}
      <div className="flex min-w-0 flex-col overflow-hidden rounded-[18px] bg-surface ring-1 ring-border lg:max-h-[720px]">
        {field && draft ? (
          <>
            <div className="flex items-center gap-2 border-b border-border px-2 py-2">
              {dataFields.length > 1 ? (
                <div role="tablist" aria-label="Data" className="scrollbar-none flex min-w-0 flex-1 gap-0.5 overflow-x-auto">
                  {dataFields.map((f) => (
                    <button
                      key={f.name}
                      type="button"
                      role="tab"
                      aria-selected={f.name === field.name}
                      onClick={() => setActive(f.name)}
                      className={cn(
                        'relative h-7 shrink-0 rounded-md px-2 font-mono text-[12px] transition-colors',
                        f.name === field.name ? 'bg-surface-3 text-fg' : 'text-fg-3 hover:text-fg',
                      )}
                    >
                      {f.name}
                      {drafts[f.name]?.error && <span className="absolute top-1 right-0.5 size-1.5 rounded-full bg-red" />}
                    </button>
                  ))}
                </div>
              ) : (
                <span className="min-w-0 flex-1 truncate px-1.5 font-mono text-[12px] text-fg-2">{field.name}</span>
              )}
              {field.flat && (
                <div role="radiogroup" aria-label="Format" className="flex shrink-0 gap-0.5 rounded-lg bg-surface-3 p-0.5">
                  {(['csv', 'json'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      role="radio"
                      aria-checked={draft.format === f}
                      onClick={() => setFormat(f)}
                      className={cn(
                        'h-6 rounded-md px-2 font-mono text-[11px] uppercase transition-colors',
                        draft.format === f ? 'bg-surface text-fg shadow-btn' : 'text-fg-3 hover:text-fg',
                      )}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <Editor key={field.name} value={draft.text} onChange={edit} invalid={!!draft.error} label={`${field.name} as ${draft.format.toUpperCase()}`} />

            <div className="flex min-h-9 items-center gap-2 border-t border-border px-3 py-1.5 text-[12px]">
              {draft.error ? (
                <span className="flex min-w-0 items-center gap-1.5 text-red">
                  <AlertTriangle size={13} className="shrink-0" />
                  <span className="truncate">{draft.error}</span>
                </span>
              ) : (
                <span className="flex items-center gap-1.5 text-fg-3">
                  <span className="size-1.5 rounded-full bg-green" />
                  {rows ? `${rows.length} ${rows.length === 1 ? 'row' : 'rows'}` : 'Valid'}
                  {values[field.name] !== undefined && <span className="text-fg-4">· yours</span>}
                </span>
              )}
              <span className="ml-auto flex items-center gap-0.5">
                <input
                  ref={file}
                  type="file"
                  accept=".csv,.tsv,.json,.txt,text/csv,application/json"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])}
                />
                <Tool onClick={() => file.current?.click()} label="Import a CSV or JSON file">
                  <FileUp size={13} />
                  <span className="max-sm:hidden">Import</span>
                </Tool>
                <Tool onClick={reset} label="Back to the sample data" disabled={!changed && !Object.values(drafts).some((d) => d.error)}>
                  <RotateCcw size={13} />
                  <span className="max-sm:hidden">Reset</span>
                </Tool>
              </span>
            </div>
          </>
        ) : (
          <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
            <span className="text-[13px] font-medium text-fg">Values</span>
            <Tool onClick={reset} label="Back to the sample values" disabled={!changed}>
              <RotateCcw size={13} />
              <span className="max-sm:hidden">Reset</span>
            </Tool>
          </div>
        )}

        {controls.length > 0 && (
          <Controls
            fields={controls}
            values={values}
            open={!field || controls.length <= 4}
            bare={!field}
            onChange={(k, v) => (setValues((x) => ({ ...x, [k]: v })), setRev((r) => r + 1))}
          />
        )}
      </div>

      {/* Chart: first on phones, so the redraw is in view while you type below it */}
      <div className="flex min-w-0 flex-col gap-3 max-lg:order-first">
        {/* The specimen itself, with your values swapped in; the chart alone until it's ready or if it can't be built. */}
        <div className="mx-auto flex w-full flex-1 flex-col" style={{ maxWidth }}>
          <Boundary resetKey={rev}>
            {Live ? (
              <TryValues value={values}>
                <Live />
              </TryValues>
            ) : (
              <Card className="flex min-h-[320px] flex-1 flex-col justify-center p-5 sm:p-6">{createElement(demo.Component, props)}</Card>
            )}
          </Boundary>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <span className="mr-auto pl-1 text-[12.5px] text-fg-3">
            {changed ? (
              'Showing your data.'
            ) : (
              <>
                Edit the data <span className="lg:hidden">below</span>
                <span className="max-lg:hidden">on the left</span>; the chart redraws as you type.
              </>
            )}
          </span>
          <Action onClick={share}>
            {flash === 'link' ? <Check size={14} className="text-green" /> : <Link2 size={14} />}
            {flash === 'link' ? 'Link copied' : 'Share'}
          </Action>
          <Action onClick={copyCode} primary>
            {flash === 'code' ? <Check size={14} /> : <Code2 size={14} />}
            {flash === 'code' ? 'Copied' : 'Copy code'}
          </Action>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Pieces                                                            */
/* ------------------------------------------------------------------ */

/** A plain textarea with a line gutter. Tab indents; the gutter follows the scroll. */
function Editor({ value, onChange, invalid, label }: { value: string; onChange: (v: string) => void; invalid: boolean; label: string }) {
  const gutter = useRef<HTMLDivElement>(null)
  const lines = value.split('\n').length
  return (
    <div
      className={cn(
        'relative flex h-[340px] overflow-hidden bg-surface-2 transition-shadow focus-within:bg-surface lg:h-auto lg:min-h-[420px] lg:flex-1',
        invalid && 'shadow-[inset_2px_0_0_var(--red)]',
      )}
    >
      {/* Absolute, so a long file scrolls inside the editor instead of stretching it. */}
      <div
        ref={gutter}
        aria-hidden
        className="absolute inset-y-0 left-0 w-10 overflow-hidden border-r border-border py-3 pr-2 text-right font-mono text-[11.5px] leading-[1.7] text-fg-4 select-none"
      >
        {Array.from({ length: lines }, (_, i) => (
          <div key={i}>{i + 1}</div>
        ))}
      </div>
      <textarea
        aria-label={label}
        value={value}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        wrap="off"
        onChange={(e) => onChange(e.target.value)}
        onScroll={(e) => gutter.current && (gutter.current.scrollTop = e.currentTarget.scrollTop)}
        onKeyDown={(e) => {
          if (e.key !== 'Tab' || e.shiftKey) return
          e.preventDefault()
          const el = e.currentTarget
          const { selectionStart: a, selectionEnd: b } = el
          el.setRangeText('  ', a, b, 'end')
          onChange(el.value)
        }}
        className="scroll-thin h-full w-full resize-none bg-transparent py-3 pr-3 pl-[52px] font-mono text-[12px] leading-[1.7] text-fg outline-none focus-visible:outline-none "
      />
    </div>
  )
}

function Controls({
  fields,
  values,
  open,
  bare,
  onChange,
}: {
  fields: Field[]
  values: Record<string, unknown>
  open: boolean
  bare?: boolean
  onChange: (k: string, v: unknown) => void
}) {
  return (
    <details className={cn('group', !bare && 'border-t border-border')} open={open}>
      <summary
        className={cn(
          'flex cursor-pointer list-none items-center justify-between px-3 py-2 text-[12px] font-medium text-fg-2 [&::-webkit-details-marker]:hidden',
          bare && 'sr-only',
        )}
      >
        Options
        <span className="font-mono text-[11px] text-fg-4 group-open:hidden">{fields.length}</span>
      </summary>
      <div className={cn('grid grid-cols-2 gap-x-3 gap-y-2 px-3 pb-3', bare && 'pt-3')}>
        {fields.map((f) => {
          const v = values[f.name] ?? f.value
          const id = `try-${f.name}`
          return (
            <label key={f.name} htmlFor={id} className={cn('flex min-w-0 flex-col gap-1', f.kind === 'string' && 'col-span-2')}>
              <span className="truncate font-mono text-[11px] text-fg-3">{f.name}</span>
              {f.kind === 'boolean' ? (
                <button
                  id={id}
                  type="button"
                  role="switch"
                  aria-checked={!!v}
                  onClick={() => onChange(f.name, !v)}
                  className={cn('relative h-5 w-9 rounded-full transition-colors', v ? 'bg-accent' : 'bg-surface-4')}
                >
                  <span className={cn('absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow transition-transform', !!v && 'translate-x-4')} />
                </button>
              ) : (
                <input
                  id={id}
                  type={f.kind === 'number' ? 'number' : 'text'}
                  value={String(v)}
                  step="any"
                  onChange={(e) => {
                    if (f.kind === 'number') {
                      const n = e.target.valueAsNumber
                      if (!Number.isNaN(n)) onChange(f.name, n)
                    } else onChange(f.name, e.target.value)
                  }}
                  className="h-8 min-w-0 rounded-lg bg-surface-2 px-2.5 font-mono text-[12px] text-fg ring-1 ring-border outline-none focus:ring-2 focus:ring-accent"
                />
              )}
            </label>
          )
        })}
      </div>
    </details>
  )
}

function Tool({ onClick, label, disabled, children }: { onClick: () => void; label: string; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg disabled:pointer-events-none disabled:opacity-40"
    >
      {children}
    </button>
  )
}

function Action({ onClick, primary, children }: { onClick: () => void; primary?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-[10px] px-3.5 text-[13px] font-medium transition-colors',
        primary ? 'bg-invert text-invert-fg hover:opacity-90' : 'bg-surface text-fg ring-1 ring-border hover:bg-surface-2',
      )}
    >
      {children}
    </button>
  )
}

/** Data that doesn't fit the chart shows a note instead of taking the page down. */
class Boundary extends Component<{ children: ReactNode; resetKey: number }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  /* New data gets a fresh try, without remounting the specimen (its toggles keep their state). */
  componentDidUpdate(prev: { resetKey: number }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null })
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div role="alert" className="mx-auto flex max-w-[420px] flex-col items-center gap-2 py-16 text-center">
        <AlertTriangle size={20} className="text-amber" />
        <p className="text-[14px] font-medium text-fg">This data doesn’t fit the chart</p>
        <p className="font-mono text-[12px] text-fg-3">{this.state.error.message}</p>
        <p className="text-[12.5px] text-fg-3">Keep the same shape as the sample: same keys, same kinds of values.</p>
      </div>
    )
  }
}

/* ------------------------------------------------------------------ */
/*  Copy code                                                         */
/* ------------------------------------------------------------------ */

const ident = (name: string) => (/^[a-z]/.test(name) ? name : `_${name}`)

/** Ready-to-paste JSX: the data as consts, then the chart with those consts and the chosen options. */
export function codeFor(chart: ChartMeta, demo: Demo, values: Record<string, unknown>): string {
  const consts: string[] = []
  const attrs: string[] = []
  for (const { name, expr } of demo.usage.attrs) {
    const f = demo.fields.find((x) => x.name === name)
    if (f?.kind === 'data') {
      consts.push(`const ${ident(name)} = ${toLiteral(values[name] ?? f.value)}`)
      attrs.push(`${name}={${ident(name)}}`)
    } else if (f && name in values) {
      const v = values[name]
      attrs.push(typeof v === 'string' ? `${name}=${JSON.stringify(v)}` : v === true ? name : `${name}={${JSON.stringify(v)}}`)
    } else if (name in demo.exprs) {
      /* Write what the demo evaluated to, not its source: `sort={s as …}` means nothing outside the demo. */
      const v = demo.props[name]
      if (v === true) attrs.push(name)
      else if (typeof v === 'string') attrs.push(`${name}=${JSON.stringify(v)}`)
      else if (typeof v === 'number' || typeof v === 'boolean' || v === null) attrs.push(`${name}={${String(v)}}`)
      else if (v instanceof Date || (v && typeof v === 'object' && isEditable(v))) attrs.push(`${name}={${toLiteral(v).replace(/\n/g, '\n  ')}}`)
      else attrs.push(`${name}={${expr}}`)
    }
  }
  const jsx = `<${chart.exportName}\n${attrs.map((a) => '  ' + a).join('\n')}\n/>`
  return `${consts.join('\n\n')}\n\n${jsx}\n`
}
