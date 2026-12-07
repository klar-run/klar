/* Demo datasets for the tech-c charts (adjacency matrix, arc diagram).
   Deterministic: hand-written tables and closed forms only. Services and packages are fictional. */
import type { MatrixGroup, MatrixLink, MatrixNode } from '@/components/charts/tech/AdjacencyMatrix'
import type { ArcGroup, ArcKind, ArcLink, ArcNode } from '@/components/charts/tech/ArcDiagram'

/* ------------------------------------------------------------------ */
/*  Adjacency matrix: Fjordvik Commerce microservices, requests/min   */
/* ------------------------------------------------------------------ */

export const svcGroups: MatrixGroup[] = [
  { id: 'edge', label: 'Edge', color: 'var(--accent)' },
  { id: 'commerce', label: 'Commerce', color: 'var(--violet)' },
  { id: 'fulfil', label: 'Fulfilment', color: 'var(--amber)' },
  { id: 'data', label: 'Search & data', color: 'var(--teal)' },
  { id: 'platform', label: 'Platform', color: 'var(--pink)' },
]

const SVC: [string, string][] = [
  ['gateway', 'edge'],
  ['web-bff', 'edge'],
  ['mobile-bff', 'edge'],
  ['auth', 'platform'],
  ['users', 'platform'],
  ['flags', 'platform'],
  ['config', 'platform'],
  ['catalog', 'commerce'],
  ['pricing', 'commerce'],
  ['cart', 'commerce'],
  ['checkout', 'commerce'],
  ['payments', 'commerce'],
  ['orders', 'fulfil'],
  ['inventory', 'fulfil'],
  ['shipping', 'fulfil'],
  ['notify', 'fulfil'],
  ['search', 'data'],
  ['recs', 'data'],
  ['events', 'data'],
  ['warehouse', 'data'],
]

/** Twenty services; listed in an arbitrary deploy order so the orderings have work to do. */
export const svcNodes: MatrixNode[] = [7, 15, 0, 18, 11, 4, 9, 13, 2, 16, 5, 12, 1, 19, 8, 3, 14, 10, 6, 17].map((i) => ({ id: SVC[i][0], group: SVC[i][1] }))

/** Caller → callee, requests per minute at the evening peak. */
export const svcLinks: MatrixLink[] = (
  [
    ['gateway', 'web-bff', 18400],
    ['gateway', 'mobile-bff', 12600],
    ['gateway', 'auth', 9200],
    ['web-bff', 'catalog', 8800],
    ['web-bff', 'search', 6100],
    ['web-bff', 'cart', 4300],
    ['web-bff', 'recs', 3900],
    ['web-bff', 'users', 2100],
    ['web-bff', 'checkout', 900],
    ['mobile-bff', 'catalog', 6200],
    ['mobile-bff', 'search', 4800],
    ['mobile-bff', 'cart', 3100],
    ['mobile-bff', 'recs', 2600],
    ['mobile-bff', 'users', 1700],
    ['mobile-bff', 'checkout', 640],
    ['auth', 'users', 7400],
    ['auth', 'config', 380],
    ['web-bff', 'flags', 2400],
    ['mobile-bff', 'flags', 1900],
    ['catalog', 'pricing', 11200],
    ['catalog', 'inventory', 5600],
    ['catalog', 'events', 1400],
    ['search', 'catalog', 3100],
    ['search', 'events', 900],
    ['recs', 'catalog', 2300],
    ['recs', 'events', 2600],
    ['recs', 'warehouse', 140],
    ['cart', 'pricing', 5200],
    ['cart', 'inventory', 2900],
    ['cart', 'events', 700],
    ['checkout', 'cart', 1500],
    ['checkout', 'pricing', 1500],
    ['checkout', 'payments', 1460],
    ['checkout', 'orders', 1380],
    ['checkout', 'inventory', 1420],
    ['checkout', 'users', 1200],
    ['payments', 'events', 1450],
    ['payments', 'users', 480],
    ['payments', 'notify', 310],
    ['orders', 'inventory', 1300],
    ['orders', 'shipping', 1260],
    ['orders', 'notify', 1340],
    ['orders', 'events', 1380],
    ['orders', 'payments', 260],
    ['shipping', 'notify', 1100],
    ['shipping', 'events', 1120],
    ['inventory', 'events', 2200],
    ['notify', 'users', 1500],
    ['events', 'warehouse', 12800],
    ['pricing', 'flags', 820],
    ['checkout', 'flags', 610],
    ['catalog', 'config', 240],
    ['pricing', 'config', 220],
    ['inventory', 'warehouse', 90],
  ] as [string, string, number][]
).map(([source, target, weight]) => ({ source, target, weight }))

/* ------------------------------------------------------------------ */
/*  Arc diagram: Fjordvik monorepo packages                           */
/* ------------------------------------------------------------------ */

export const pkgGroups: ArcGroup[] = [
  { id: 'apps', label: 'Apps', color: 'var(--accent)' },
  { id: 'features', label: 'Features', color: 'var(--violet)' },
  { id: 'core', label: 'Core libraries', color: 'var(--teal)' },
  { id: 'tooling', label: 'Tooling', color: 'var(--amber)' },
]

export const pkgKinds: ArcKind[] = [
  { id: 'import', label: 'Imports' },
  { id: 'cochange', label: 'Changed together' },
]

export const pkgNodes: ArcNode[] = [
  ['web', 'apps'],
  ['admin', 'apps'],
  ['mobile', 'apps'],
  ['docs', 'apps'],
  ['checkout-ui', 'features'],
  ['search-ui', 'features'],
  ['account-ui', 'features'],
  ['billing-ui', 'features'],
  ['ui-kit', 'core'],
  ['tokens', 'core'],
  ['api-client', 'core'],
  ['auth', 'core'],
  ['i18n', 'core'],
  ['forms', 'core'],
  ['router', 'core'],
  ['analytics', 'core'],
  ['eslint-config', 'tooling'],
  ['tsconfig', 'tooling'],
  ['test-utils', 'tooling'],
  ['build', 'tooling'],
].map(([id, group]) => ({ id, group }))

/** Importer → imported package, with the number of import statements. */
const IMPORTS: [string, string, number][] = [
  ['web', 'checkout-ui', 14],
  ['web', 'search-ui', 18],
  ['web', 'account-ui', 11],
  ['web', 'ui-kit', 64],
  ['web', 'router', 22],
  ['web', 'i18n', 31],
  ['web', 'analytics', 16],
  ['web', 'auth', 9],
  ['admin', 'billing-ui', 12],
  ['admin', 'account-ui', 8],
  ['admin', 'ui-kit', 48],
  ['admin', 'forms', 26],
  ['admin', 'api-client', 19],
  ['admin', 'router', 12],
  ['mobile', 'checkout-ui', 9],
  ['mobile', 'search-ui', 7],
  ['mobile', 'tokens', 21],
  ['mobile', 'api-client', 15],
  ['mobile', 'i18n', 18],
  ['docs', 'ui-kit', 30],
  ['docs', 'tokens', 9],
  ['checkout-ui', 'ui-kit', 27],
  ['checkout-ui', 'forms', 16],
  ['checkout-ui', 'api-client', 12],
  ['checkout-ui', 'analytics', 6],
  ['search-ui', 'ui-kit', 21],
  ['search-ui', 'api-client', 10],
  ['search-ui', 'i18n', 8],
  ['account-ui', 'forms', 14],
  ['account-ui', 'auth', 11],
  ['account-ui', 'ui-kit', 19],
  ['billing-ui', 'forms', 12],
  ['billing-ui', 'api-client', 9],
  ['billing-ui', 'ui-kit', 15],
  ['ui-kit', 'tokens', 42],
  ['ui-kit', 'i18n', 7],
  ['forms', 'ui-kit', 13],
  ['forms', 'i18n', 5],
  ['api-client', 'auth', 6],
  ['router', 'auth', 4],
  ['analytics', 'api-client', 3],
]

/** Pairs changed in the same pull request, last 90 days (count of PRs). */
const COCHANGE: [string, string, number][] = [
  ['ui-kit', 'tokens', 23],
  ['checkout-ui', 'api-client', 11],
  ['billing-ui', 'api-client', 9],
  ['web', 'checkout-ui', 8],
  ['admin', 'billing-ui', 10],
  ['forms', 'account-ui', 6],
  ['eslint-config', 'tsconfig', 7],
  ['build', 'tsconfig', 5],
  ['test-utils', 'forms', 4],
  ['test-utils', 'ui-kit', 6],
  ['i18n', 'docs', 3],
  ['mobile', 'tokens', 5],
  ['auth', 'account-ui', 4],
  ['build', 'web', 3],
]

export const pkgLinks: ArcLink[] = [
  ...IMPORTS.map(([source, target, weight]) => ({ source, target, weight, kind: 'import' })),
  ...COCHANGE.map(([source, target, weight]) => ({ source, target, weight, kind: 'cochange' })),
]

export const pkgImports: ArcLink[] = pkgLinks.filter((l) => l.kind === 'import')
