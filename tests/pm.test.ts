import { describe, expect, it } from 'vitest'
import { forPm } from '../src/lib/pm'

describe('forPm', () => {
  const add = 'npx shadcn@latest add @klar/basic-line'
  it('rewrites one-off runs', () => {
    expect(forPm(add, 'npm')).toBe(add)
    expect(forPm(add, 'pnpm')).toBe('pnpm dlx shadcn@latest add @klar/basic-line')
    expect(forPm(add, 'yarn')).toBe('yarn dlx shadcn@latest add @klar/basic-line')
    expect(forPm(add, 'bun')).toBe('bunx shadcn@latest add @klar/basic-line')
    expect(forPm('npx -y klar-mcp', 'bun')).toBe('bunx klar-mcp')
  })
  it('rewrites installs line by line and leaves other lines alone', () => {
    expect(forPm('npm i klar-charts\n# note', 'pnpm')).toBe('pnpm add klar-charts\n# note')
    expect(forPm('npm install klar-charts', 'yarn')).toBe('yarn add klar-charts')
    expect(forPm("import 'npm i x'", 'bun')).toBe("import 'npm i x'")
  })
})
