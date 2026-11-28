# Publishing checklist

**Status (2026-11-28):** names final (Klar · klar.run · github.com/klar-run/klar); `klar-charts@0.1.0`
and `klar-mcp@0.1.0` on npm; site live on Vercel (project `klar`), deploying on every push to `main`;
www.klar.run, kler.run and www.kler.run redirect (308) to klar.run. Next: section 4, get listed.

**Releasing a new version:** bump `version` in `brand.config.mjs`, `npm run build:dist && npm test`,
commit and push (the site redeploys), then publish both packages from your own terminal with
`npm publish --access public --auth-type=web` (passkey 2FA needs the browser flow).

Everything is built from `src/` and named from `brand.config.mjs`. Do these in order once the name and
domain are final.

## 1. Name and build

- [x] Final names in `brand.config.mjs` (see README → Renaming). `npm view <npm>` and `npm view <mcpNpm>` both 404.
- [x] `repo` points at the public GitHub repository; `LICENSE` copyright line updated.
- [x] `npm run build:dist && npm test && npm run build` all pass.

## 2. npm

```bash
npm login
cd packages/charts && npm publish --access public      # the charts
cd ../folio-mcp && npm install && npm publish --access public   # the MCP server
```

- [x] Smoke test from a fresh project: `npm i <npm>`, import a chart, build.
- [ ] Bump `version` in `brand.config.mjs` for every later release, then `npm run build:dist` before publishing.

## 3. Site (serves the docs, the registry and llms.txt)

- [x] Deploy `dist/` (`npm run build`) as a static site on the final domain. It is a single-page app:
      route every unknown path to `index.html` (e.g. a Vercel/Netlify rewrite), but **not** `/r/*` and
      `/llms.txt`, which must be served as files.
- [x] `curl <site>/r/registry.json` and `curl <site>/r/theme.json` return JSON.
- [x] From a fresh `npx shadcn init` project: `npx shadcn@latest add <site>/r/fin-candlestick.json` works.

## 4. Get listed (where people and agents discover components)

Each of these has its own submission process; check its current docs.

- [ ] Listings: see [LISTINGS.md](LISTINGS.md) for what is live, submitted and held back.
- [ ] **shadcn registry index**, so `npx shadcn add <namespace>/<item>` works without config.
- [ ] **registry.directory** and other shadcn registry directories.
- [ ] **Official MCP Registry** (needs `mcpName` in the MCP package.json and a `server.json`).
- [ ] **Smithery**, **Glama**, **mcp.so**, the **Cursor** MCP directory.
- [ ] Claude Code **plugin marketplaces** (the skill + MCP can ship together as a plugin).
- [x] GitHub topics on the repo: `react`, `charts`, `svg`, `data-visualization`, `shadcn`, `tailwindcss`, `mcp`.
- [ ] awesome-react-components, awesome-shadcn-ui, awesome-mcp-servers (pull requests).

## 5. Measure

- npm weekly downloads for both packages (npmjs.com, npm-stat.com).
- Registry installs: request logs for `/r/*.json` (each `shadcn add` fetches one item plus `theme`).
- Site visits per chart page (`/charts/c/<id>`) and referrers from AI tools (chatgpt.com, claude.ai, perplexity.ai).
- GitHub stars.
