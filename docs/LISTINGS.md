# Where Klar is listed

Every directory, registry and awesome-list Klar is (or will be) in, with its status. When a listing
goes live, also set `live: true` for it in [`src/listings.ts`](../src/listings.ts) so the site's
"Get Klar" section shows it.

Last updated: 2026-11-28.

## Live

| Where | Link | Notes |
|---|---|---|
| npm: charts | [klar-charts](https://www.npmjs.com/package/klar-charts) | 0.1.1 |
| npm: MCP server | [klar-mcp](https://www.npmjs.com/package/klar-mcp) | 0.1.1, with `mcpName` for the MCP Registry |
| GitHub | [klar-run/klar](https://github.com/klar-run/klar) | Public, MIT, 12 topics |
| shadcn registry | `https://klar.run/r/{name}.json` | Works with the full URL today |
| Claude Code plugin | `/plugin install klar --marketplace klar-run/klar` | Marketplace lives in this repo (`.claude-plugin/`) |
| Site | [klar.run](https://klar.run) | Sitemap, robots.txt, `llms.txt` |
| Official MCP Registry | [`io.github.klar-run/klar`](https://registry.modelcontextprotocol.io/v0/servers?search=io.github.klar-run/klar) | Published 2026-11-28 by `.github/workflows/publish-mcp-registry.yml` (GitHub OIDC); re-publishes on every GitHub release |
| Glama | [glama.ai/mcp/servers/klar-run/klar](https://glama.ai/mcp/servers/klar-run/klar) | Approved, claimed and released 2026-11-28 (build: `npm install -g klar-mcp@latest`, CMD `klar-mcp` via mcp-proxy; server, 11 tools and 2 prompts verified). Badge in README |

## Submitted, waiting for review

All pull requests are from the `msalehy` account with signed commits. Nothing to do unless a
maintainer asks for changes.

| Where | Pull request | When merged |
|---|---|---|
| shadcn directory (makes `npx shadcn add @klar/<item>` work with no config) | [shadcn-ui/ui#12884](https://github.com/shadcn-ui/ui/pull/12884) | Flip `shadcn-index` to live in `src/listings.ts` |
| awesome-shadcn-ui, Registries | [birobirobiro/awesome-shadcn-ui#801](https://github.com/birobirobiro/awesome-shadcn-ui/pull/801) | |
| TensorBlock awesome-mcp-servers, Developer Productivity | [TensorBlock/awesome-mcp-servers#7229](https://github.com/TensorBlock/awesome-mcp-servers/pull/7229) | |
| awesome-claude-skills, Development & Code Tools | [BehiSecc/awesome-claude-skills#1639](https://github.com/BehiSecc/awesome-claude-skills/pull/1639) | Merges in batches; expect a wait |
| awesome-dashboard, General | [obazoud/awesome-dashboard#62](https://github.com/obazoud/awesome-dashboard/pull/62) | |
| awesome-mcp-servers (99k★), Data Visualization | [punkpeye/awesome-mcp-servers#21035](https://github.com/punkpeye/awesome-mcp-servers/pull/21035) | Backlink: Glama badge in README |
| awesome-quant (31k★), Visualization | [wilsonfreitas/awesome-quant#1104](https://github.com/wilsonfreitas/awesome-quant/pull/1104) | Slow review (~4 per week) |
| awesome-ai-coding-tools, MCP Servers and Directories | [ai-for-developers/awesome-ai-coding-tools#1397](https://github.com/ai-for-developers/awesome-ai-coding-tools/pull/1397) | Merges daily |
| awesome-ui-component-library, React › Special use case | [anubhavsrivastava/awesome-ui-component-library#87](https://github.com/anubhavsrivastava/awesome-ui-component-library/pull/87) | |
| awesome-uikit, UI Components › Tailwind | [jaywcjlove/awesome-uikit#63](https://github.com/jaywcjlove/awesome-uikit/pull/63) | Merges almost daily |
| awesome-mcp-list, Developer Tools | [MobinX/awesome-mcp-list#1564](https://github.com/MobinX/awesome-mcp-list/pull/1564) | |
| bytefer/awesome-shadcn-ui, UI Libs | [bytefer/awesome-shadcn-ui#66](https://github.com/bytefer/awesome-shadcn-ui/pull/66) | Merges in batches |
| Glama MCP directory | Submitted 2026-11-28 through glama.ai ("Runs from source", name `klar-mcp`) | Glama emails Dockerfile instructions after approval; the repo's root `Dockerfile` is ready and tested (starts `klar-mcp`, lists 11 tools) |

## Next, with what each one needs

### Official MCP Registry (done)

- Published via GitHub Actions; interactive `mcp-publisher login github` cannot publish under an organisation namespace (403).

- **Needs:** `klar-mcp@0.1.1` on npm (it carries `"mcpName": "io.github.klar-run/klar"`), then a
  GitHub device login and `mcp-publisher publish` from `packages/folio-mcp` (`server.json` is generated
  by `npm run build:packages` and already validates).
- **Then:** flip `mcp-registry` to live in `src/listings.ts`.

### Glama (submitted, waiting for approval)

- **Needs:** approval, then the Dockerfile step from Glama's email (`Dockerfile` at the repo root is ready).
- **Was:** someone signed in to Glama to add the repo (see below). The repo already has `glama.json`
  naming `msalehy` as maintainer, which is how Glama verifies ownership of a repo owned by an
  organisation.
- **How:**
  1. Open **https://glama.ai/mcp/servers**. This is the server directory, not glama.ai's chat
     home page.
  2. Click **Add Server** in the toolbar above the list, and sign in with GitHub.
  3. Submit `https://github.com/klar-run/klar`.
  4. When the page exists at https://glama.ai/mcp/servers/klar-run/klar, use **Claim** on it. Glama
     reads `glama.json`.
- **Then:** add the Glama badge to the README, flip `glama` to live, and submit to
  punkpeye/awesome-mcp-servers (below).

### punkpeye/awesome-mcp-servers (99k★): submitted as #21035

- **Was blocked on:** Glama. Their rules require a backlink to the Glama listing, in the PR description
  and as a badge in our README.
- **Section:** `### 📊 Data Visualization`, alphabetical, between `ganapativs/microcharts` and
  `kleinicke/ply-visualizer`, with a blank line around it.
- **Entry:** check the Glama URL first.

  ```markdown
  - [klar-run/klar](https://github.com/klar-run/klar/tree/main/packages/folio-mcp) [![klar-run/klar MCP server](https://glama.ai/mcp/servers/klar-run/klar/badges/score.svg)](https://glama.ai/mcp/servers/klar-run/klar) 📇 🏠 🍎 🪟 🐧 - Search a catalogue of 110 React charts drawn in plain SVG and 12 example dashboards, pick one for a dataset and install its source into the local project.
  ```
- **PR title:** `Add klar-run/klar to Data Visualization`

## Need your OK (they require starring their repo from your account)

| List | What |
|---|---|
| [toolsdk-ai/toolsdk-mcp-registry](https://github.com/toolsdk-ai/toolsdk-mcp-registry) | Add `packages/developer-tools/klar-mcp.json`; their template asks agents to get the account owner's OK before starring |
| [acvnace/awesome-vibe-coding-resources](https://github.com/acvnace/awesome-vibe-coding-resources) | Plugins and Extensions; the PR account must star the repo |

## Held back on purpose

| List | Why not yet | Earliest | Who submits |
|---|---|---|---|
| [hesreallyhim/awesome-claude-code](https://github.com/hesreallyhim/awesome-claude-code) (59k★) | Issue form only: no PRs, no `gh` CLI (risks a ban). Needs 14 days since first commit plus ongoing commits, or 100+ stars | **2026-12-12** | **You, by hand.** The form must be written by a person |
| [aniftyco/awesome-tailwindcss](https://github.com/aniftyco/awesome-tailwindcss) (15k★) | Bans AI-written or AI-assisted PRs (authors can be banned) | Any time, better with some traction | **You, by hand** |
| [hal9ai/awesome-dataviz](https://github.com/hal9ai/awesome-dataviz) (4.5k★) | Needs 50+ stars (or 20+ stars and a repo 3 months old) | 50 stars | Me |
| [enaqx/awesome-react](https://github.com/enaqx/awesome-react) (75k★) | Lists only major chart libraries; "not an advertisement board" | With real traction | Me |
| [brillout/awesome-react-components](https://github.com/brillout/awesome-react-components) (49k★) | No merges since 2026-01; each addition must also remove a weak entry | If it becomes active | Me |
| [VoltAgent/awesome-agent-skills](https://github.com/VoltAgent/awesome-agent-skills) (38k★) | "Brand new skills are not accepted" | A few weeks, some stars | Me |
| [sorrycc/awesome-javascript](https://github.com/sorrycc/awesome-javascript) (35k★) | Wants "a few hundred stars" | ~200–300 stars | Me |
| [yzfly/Awesome-MCP-ZH](https://github.com/yzfly/Awesome-MCP-ZH) (7.9k★) | Rejects very new projects | 2–4 weeks | Me |
| [heilcheng/awesome-agent-skills](https://github.com/heilcheng/awesome-agent-skills) (6.4k★) | 20+ stars and repo older than 14 days; disclose AI authorship | 2026-12-13 and 20 stars | Me |
| [officialrajdeepsingh/awesome-nextjs](https://github.com/officialrajdeepsingh/awesome-nextjs) (700★) | 100+ stars | 100 stars | Me |
| [composio-community/awesome-claude-plugins](https://github.com/composio-community/awesome-claude-plugins) (2k★) | Merges a few times a year; ~300 PRs waiting | Optional | Me |

### Notes for the hand-written ones

- **awesome-claude-code:** use the "Recommend a resource" issue form on GitHub's website.
  - Category: **Design & UI/UX**. Display name `Klar`, link `https://github.com/klar-run/klar`.
  - Write the 1–3 sentence description yourself, about the Claude Code plugin.
  - Leave the form's **last checkbox unchecked** (it's a test).
- **awesome-tailwindcss:** section `## UI libraries, components & templates`. Add at the bottom of
  the 🧩 group (after `Radian UI`), in the format `- 🧩 [Klar](https://klar.run) - Description.`
  - The description must not start with "The" or "A", must end with a period, and must write
    `Tailwind CSS` exactly.
  - Fill in the PR template with all 8 boxes checked; the first one says it was written by a human.

## Automatic

- [quemsah/awesome-claude-plugins](https://github.com/quemsah/awesome-claude-plugins) indexes
  `.claude-plugin/marketplace.json` from GitHub by itself and shows the top 100 by stars. Nothing to
  submit.
