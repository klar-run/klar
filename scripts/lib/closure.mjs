// Import-graph helpers for the chart manifest: which local files does one chart need?
//
// Parses import / re-export statements with regular expressions (no TypeScript compiler), follows
// `@/…` and relative specifiers, stops at npm packages, and resolves *named* imports through barrel
// files (`export * from`, `export { a } from`) to the module that defines the name. That keeps a
// closure small: importing `Sparkline` from `@/components/charts` pulls in `lines.tsx`, not every
// chart re-exported by the barrel. The barrel itself is listed too; the installer prunes it to the
// files that are present.

import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, posix } from 'node:path'

const EXT = ['', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.css', '.json']
const INDEX = ['index.ts', 'index.tsx', 'index.js', 'index.jsx']

const isFile = (p) => existsSync(p) && statSync(p).isFile()

/** `@scope/name/sub` → `@scope/name`; `name/sub` → `name`. */
export const packageName = (spec) => spec.split('/').slice(0, spec.startsWith('@') ? 2 : 1).join('/')

function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/^\s*\/\/.*$/gm, '')
}

/** `{ a, type b, c as d }` → [{ imported, local }] */
function parseNames(block) {
  return block
    .replace(/^\{|\}$/g, '')
    .split(',')
    .map((s) => s.trim().replace(/^type\s+/, ''))
    .filter(Boolean)
    .map((s) => {
      const [a, b] = s.split(/\s+as\s+/)
      return { imported: a.trim(), local: (b ?? a).trim() }
    })
}

export function parseModule(source) {
  const src = stripComments(source)
  const imports = [] // { spec, names: string[] | '*' }   ('*' = everything, or unknown)
  const reexports = [] // { spec, names: '*' | { imported, local }[] }
  const exports = new Set()

  for (const m of src.matchAll(/^[ \t]*import\s+(?:type\s+)?([^'";]*?)\s*from\s*['"]([^'"]+)['"]/gm)) {
    const clause = m[1].trim()
    const names = []
    let all = false
    const named = clause.match(/\{[^}]*\}/)
    if (named) for (const n of parseNames(named[0])) names.push(n.imported)
    const rest = clause.replace(/\{[^}]*\}/, '').split(',').map((s) => s.trim()).filter(Boolean)
    for (const r of rest) {
      if (r.startsWith('*')) all = true
      else names.push('default')
    }
    imports.push({ spec: m[2], names: all ? '*' : names })
  }
  for (const m of src.matchAll(/^[ \t]*import\s*['"]([^'"]+)['"]/gm)) imports.push({ spec: m[1], names: '*' })
  for (const m of src.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)) imports.push({ spec: m[1], names: '*' })
  for (const m of src.matchAll(/^[ \t]*@import\s+(?:url\()?['"]([^'"]+)['"]/gm)) imports.push({ spec: m[1], names: '*', css: true })

  for (const m of src.matchAll(/^[ \t]*export\s+(?:type\s+)?(\*(?:\s+as\s+[\w$]+)?|\{[^}]*\})\s*from\s*['"]([^'"]+)['"]/gm)) {
    if (m[1].startsWith('*')) {
      const ns = m[1].match(/as\s+([\w$]+)/)
      if (ns) {
        exports.add(ns[1])
        imports.push({ spec: m[2], names: '*' })
      } else reexports.push({ spec: m[2], names: '*' })
    } else reexports.push({ spec: m[2], names: parseNames(m[1]) })
  }
  for (const m of src.matchAll(/^[ \t]*export\s+(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:function\*?|const|let|var|class|interface|type|enum)\s+([A-Za-z0-9_$]+)/gm)) exports.add(m[1])
  if (/^[ \t]*export\s+default\b/m.test(src)) exports.add('default')
  for (const m of src.matchAll(/^[ \t]*export\s+(?:type\s+)?(\{[^}]*\})(?!\s*from)/gm)) for (const n of parseNames(m[1])) exports.add(n.local)

  return { imports, reexports, exports }
}

/**
 * @param root   directory that `@/` points at (the app's `src`, or an installed kit)
 */
export function createGraph(root) {
  const cache = new Map()
  const abs = (rel) => join(root, rel)

  /** Resolve a specifier from a file. Returns a root-relative posix path, or null for packages. */
  function resolve(fromRel, spec) {
    let base
    if (spec.startsWith('@/')) base = spec.slice(2)
    else if (spec.startsWith('.')) base = posix.normalize(posix.join(posix.dirname(fromRel), spec))
    else return null
    for (const e of EXT) if (isFile(abs(base + e))) return base + e
    for (const i of INDEX) if (isFile(abs(posix.join(base, i)))) return posix.join(base, i)
    return undefined // local but missing
  }

  function mod(rel) {
    let m = cache.get(rel)
    if (!m) {
      m = /\.(tsx?|jsx?|mjs|css)$/.test(rel) ? parseModule(readFileSync(abs(rel), 'utf8')) : { imports: [], reexports: [], exports: new Set() }
      cache.set(rel, m)
    }
    return m
  }

  /** Chain of files from `rel` to the module that defines `name` (inclusive), or null. */
  function resolveName(rel, name, seen = new Set()) {
    if (seen.has(rel)) return null
    seen.add(rel)
    const m = mod(rel)
    if (m.exports.has(name)) return [rel]
    for (const r of m.reexports) {
      if (r.names === '*') continue
      const hit = r.names.find((n) => n.local === name)
      if (!hit) continue
      const target = resolve(rel, r.spec)
      if (!target) return null
      const chain = resolveName(target, hit.imported, seen)
      return chain ? [rel, ...chain] : [rel, target]
    }
    if (name !== 'default')
      for (const r of m.reexports) {
        if (r.names !== '*') continue
        const target = resolve(rel, r.spec)
        if (!target) continue
        const chain = resolveName(target, name, seen)
        if (chain) return [rel, ...chain]
      }
    return null
  }

  /** Everything `entry` needs: local files (root-relative), npm packages, unresolved specifiers. */
  function closure(entries) {
    const files = new Set()
    const packages = new Set()
    const missing = new Set()
    const doneLocal = new Set()
    const doneAll = new Set()

    const follow = (rel, imp) => {
      const target = resolve(rel, imp.spec)
      if (target === null) return void packages.add(packageName(imp.spec))
      if (target === undefined) return void missing.add(`${rel} → ${imp.spec}`)
      const tm = mod(target)
      if (imp.names === '*' || !tm.reexports.length) return visitAll(target)
      for (const name of imp.names) {
        const chain = resolveName(target, name)
        if (!chain) return visitAll(target) // can't tell where it comes from: take the lot
        chain.forEach(visitLocal)
      }
    }
    /** The file and what its own code imports (not what it merely re-exports). */
    function visitLocal(rel) {
      if (doneLocal.has(rel)) return
      doneLocal.add(rel)
      files.add(rel)
      for (const imp of mod(rel).imports) follow(rel, imp)
    }
    /** The file, its imports and everything it re-exports. */
    function visitAll(rel) {
      if (doneAll.has(rel)) return
      doneAll.add(rel)
      visitLocal(rel)
      for (const r of mod(rel).reexports) follow(rel, { spec: r.spec, names: r.names === '*' ? '*' : r.names.map((n) => n.imported) })
    }
    for (const e of [].concat(entries)) visitAll(e)
    return { files: [...files].sort(), packages: [...packages].sort(), missing: [...missing].sort() }
  }

  return {
    resolve,
    parse: mod,
    resolveName,
    closure,
    /** Files that re-export from other local files (barrels, pure or mixed). */
    isBarrel: (rel) => mod(rel).reexports.length > 0,
  }
}
