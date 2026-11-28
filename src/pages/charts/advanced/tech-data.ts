/*
 * Demo datasets for the tech collection. Everything is deterministic and
 * internally consistent (flows conserve, totals add up).
 */
import type {
  ChordGroup,
  DendroNode,
  FlameNode,
  GanttBlackout,
  GanttStream,
  GanttTask,
  NetGroup,
  NetLink,
  NetNode,
  SankeyLinkInput,
  SankeyNodeInput,
  WindBand,
  WindSector,
} from '@/components/charts/tech'
import { COMPASS_16 } from '@/components/charts/tech'

/* ------------------------------------------------------------------ */
/*  Flame graph: 60 s CPU profile of a Go orders API at 100 Hz        */
/* ------------------------------------------------------------------ */

const f = (name: string, module: string, self: number, ...children: FlameNode[]): FlameNode => ({ name, module, self, children })
const sysRead = (n: number) => f('net.(*conn).Read', 'syscall', 18, f('internal/poll.(*FD).Read', 'syscall', 22, f('syscall.read', 'syscall', n)))
const sysWrite = (n: number) => f('net.(*conn).Write', 'syscall', 14, f('internal/poll.(*FD).Write', 'syscall', 16, f('syscall.write', 'syscall', n)))
const pgQuery = (read: number, scan: number) =>
  f(
    'pgx.(*Conn).Query',
    'pgx',
    48,
    f('pgconn.(*PgConn).ExecParams', 'pgx', 36, sysWrite(Math.round(read * 0.22)), f('pgconn.(*PgConn).receiveMessage', 'pgx', 41, f('pgproto3.(*Frontend).Receive', 'pgx', 64), sysRead(read))),
    ...(scan ? [f('pgx.(*Rows).Scan', 'pgx', Math.round(scan * 0.55), f('pgtype.scanPlanTextAnyToString.Scan', 'pgx', Math.round(scan * 0.3)), f('runtime.mallocgc', 'runtime', Math.round(scan * 0.25)))] : []),
  )

export const flameProfile: FlameNode = f(
  'orders-api',
  'app',
  0,
  f(
    'net/http.(*conn).serve',
    'net/http',
    46,
    f(
      'net/http.serverHandler.ServeHTTP',
      'net/http',
      12,
      f(
        'chi.(*Mux).ServeHTTP',
        'net/http',
        34,
        f(
          'middleware.RequestID',
          'app',
          9,
          f(
            'middleware.Logger',
            'app',
            21,
            f('zap.(*Logger).Info', 'zap', 64, f('zapcore.(*jsonEncoder).EncodeEntry', 'zap', 118), f('zapcore.(*ioCore).Write', 'zap', 38, f('os.(*File).Write', 'syscall', 12, f('syscall.write', 'syscall', 154)))),
            f(
              'middleware.Auth',
              'app',
              26,
              f(
                'auth.(*Verifier).Verify',
                'app',
                31,
                f('jwt.Parse', 'crypto', 44, f('rsa.VerifyPKCS1v15', 'crypto', 28, f('big.nat.expNN', 'crypto', 214, f('big.nat.montgomery', 'crypto', 362)))),
                f('cache.(*LRU).Get', 'app', 46),
              ),
              f(
                'handlers.(*Orders).List',
                'app',
                38,
                f('orders.(*Repo).ListByCustomer', 'app', 29, pgQuery(842, 410)),
                f(
                  'json.Marshal',
                  'encoding/json',
                  41,
                  f(
                    'json.(*encodeState).reflectValue',
                    'encoding/json',
                    176,
                    f('json.structEncoder.encode', 'encoding/json', 228, f('json.stringEncoder', 'encoding/json', 312), f('time.Time.MarshalJSON', 'encoding/json', 186), f('runtime.mallocgc', 'runtime', 244, f('runtime.(*mcache).nextFree', 'runtime', 88))),
                  ),
                ),
                f('gzip.(*Writer).Write', 'compress', 31, f('flate.(*compressor).deflate', 'compress', 642, f('flate.(*compressor).findMatch', 'compress', 384), f('flate.(*huffmanBitWriter).writeTokens', 'compress', 156))),
              ),
              f(
                'handlers.(*Orders).Create',
                'app',
                29,
                f('validator.(*Validate).Struct', 'app', 92, f('reflect.Value.Field', 'runtime', 71)),
                f('orders.(*Repo).Insert', 'app', 22, f('pgx.(*Tx).Exec', 'pgx', 38, f('pgconn.(*PgConn).ExecParams', 'pgx', 31, sysWrite(118), sysRead(524)))),
                f('events.(*Publisher).Publish', 'app', 24, f('kafka.(*Writer).WriteMessages', 'kafka', 72, f('proto.Marshal', 'kafka', 214), sysWrite(96))),
              ),
              f(
                'handlers.(*Orders).Get',
                'app',
                21,
                f('redis.(*Client).Get', 'redis', 42, f('redis.(*baseClient).process', 'redis', 36, sysRead(162))),
                f('orders.(*Repo).Find', 'app', 16, pgQuery(304, 96)),
              ),
            ),
          ),
        ),
      ),
    ),
    f('tls.(*Conn).Read', 'crypto', 32, f('tls.(*halfConn).decrypt', 'crypto', 41, f('aes.gcmAsm.Open', 'crypto', 518)), sysRead(338)),
    f('tls.(*Conn).Write', 'crypto', 27, f('tls.(*halfConn).encrypt', 'crypto', 36, f('aes.gcmAsm.Seal', 'crypto', 384)), sysWrite(212)),
  ),
  f(
    'runtime.gcBgMarkWorker',
    'runtime',
    22,
    f('runtime.gcDrain', 'runtime', 138, f('runtime.scanobject', 'runtime', 1104, f('runtime.findObject', 'runtime', 262), f('runtime.greyobject', 'runtime', 174)), f('runtime.markroot', 'runtime', 182, f('runtime.scanstack', 'runtime', 96))),
  ),
  f('runtime.mcall', 'runtime', 11, f('runtime.schedule', 'runtime', 62, f('runtime.findRunnable', 'runtime', 184, f('runtime.netpoll', 'runtime', 88, f('syscall.epollwait', 'syscall', 204)), f('runtime.stealWork', 'runtime', 112)))),
  f(
    'kafka.(*Reader).run',
    'kafka',
    19,
    f('kafka.(*Conn).ReadBatch', 'kafka', 48, sysRead(182)),
    f('handlers.(*Consumer).Handle', 'app', 31, f('proto.Unmarshal', 'kafka', 262), f('orders.(*Repo).UpdateStatus', 'app', 18, pgQuery(212, 0))),
  ),
  f('prometheus.(*Registry).Gather', 'metrics', 82, f('expfmt.MetricFamilyToText', 'metrics', 124), f('sort.Slice', 'runtime', 46)),
)

/* ------------------------------------------------------------------ */
/*  Chord: inter-region transfer, TB in November                      */
/* ------------------------------------------------------------------ */

export const regions: ChordGroup[] = [
  { id: 'use', label: 'US East', short: 'use1', color: 'var(--accent)' },
  { id: 'usw', label: 'US West', short: 'usw2', color: 'var(--blue)' },
  { id: 'euw', label: 'EU West', short: 'euw1', color: 'var(--violet)' },
  { id: 'euc', label: 'EU Central', short: 'euc1', color: 'var(--pink)' },
  { id: 'tyo', label: 'Tokyo', short: 'apne1', color: 'var(--orange)' },
  { id: 'sin', label: 'Singapore', short: 'apse1', color: 'var(--amber)' },
  { id: 'sao', label: 'São Paulo', short: 'sae1', color: 'var(--green)' },
  { id: 'bom', label: 'Mumbai', short: 'aps1', color: 'var(--lime)' },
]

/** transfer[i][j] = TB sent from region i to region j. */
export const transfer: number[][] = [
  [0, 142, 96, 58, 34, 28, 22, 18],
  [118, 0, 22, 12, 46, 31, 6, 9],
  [84, 18, 0, 71, 9, 12, 5, 14],
  [49, 10, 63, 0, 6, 8, 3, 11],
  [27, 39, 7, 5, 0, 44, 2, 8],
  [22, 26, 10, 7, 51, 0, 2, 29],
  [31, 5, 6, 2, 1, 2, 0, 1],
  [15, 7, 12, 9, 6, 24, 1, 0],
]
export const transferTotal = transfer.flat().reduce((a, b) => a + b, 0)

/* ------------------------------------------------------------------ */
/*  Network: service call graph, 40 services in 5 domains             */
/* ------------------------------------------------------------------ */

export const netGroups: NetGroup[] = [
  { id: 'edge', label: 'Edge', color: 'var(--accent)' },
  { id: 'identity', label: 'Identity', color: 'var(--violet)' },
  { id: 'commerce', label: 'Commerce', color: 'var(--amber)' },
  { id: 'discovery', label: 'Discovery', color: 'var(--pink)' },
  { id: 'platform', label: 'Platform', color: 'var(--green)' },
]

const G: Record<string, string[]> = {
  edge: ['web-bff', 'mobile-bff', 'api-gateway', 'edge-cache', 'rate-limiter', 'graphql'],
  identity: ['auth', 'sessions', 'users', 'permissions', 'sso', 'mfa'],
  commerce: ['checkout', 'cart', 'orders', 'payments', 'pricing', 'promotions', 'inventory', 'tax', 'invoicing', 'fraud', 'shipping'],
  discovery: ['search', 'catalog', 'recs', 'reviews', 'media', 'feature-store'],
  platform: ['event-bus', 'postgres', 'redis', 'object-store', 'notifier', 'email', 'ingest', 'etl', 'audit-log', 'flags', 'config'],
}
export const netNodes: NetNode[] = Object.entries(G).flatMap(([group, ids]) => ids.map((id) => ({ id, group })))

const E = `web-bff api-gateway 9|mobile-bff api-gateway 8|api-gateway rate-limiter 9|api-gateway edge-cache 7|api-gateway graphql 6|web-bff edge-cache 4|api-gateway auth 8|graphql catalog 5|graphql search 6|graphql cart 4|graphql recs 3|api-gateway checkout 4|api-gateway orders 3|api-gateway users 3|rate-limiter redis 7|edge-cache object-store 3|auth sessions 7|auth users 5|auth permissions 6|auth mfa 2|auth sso 2|sessions redis 6|users postgres 4|permissions postgres 3|permissions redis 3|sso users 1|users audit-log 2|auth audit-log 2|mfa notifier 1|checkout cart 5|checkout pricing 5|checkout payments 4|checkout orders 4|checkout tax 3|checkout fraud 3|checkout shipping 2|pricing promotions 4|cart pricing 4|cart inventory 3|orders inventory 3|orders invoicing 2|orders event-bus 4|payments fraud 3|payments postgres 3|payments event-bus 2|payments audit-log 2|invoicing email 1|orders postgres 4|inventory postgres 3|cart redis 4|fraud feature-store 2|checkout permissions 2|promotions flags 1|shipping config 1|search catalog 4|search recs 2|search feature-store 2|catalog media 3|catalog reviews 2|catalog postgres 3|catalog redis 3|recs feature-store 4|recs catalog 3|reviews postgres 1|media object-store 3|search ingest 1|catalog event-bus 1|search flags 1|event-bus ingest 5|ingest etl 4|etl object-store 3|notifier email 2|event-bus notifier 3|etl postgres 1|flags config 2|recs flags 1|checkout flags 2|audit-log object-store 2|feature-store object-store 2|ingest object-store 2`
/** Weight = thousands of requests per second at peak. */
export const netLinks: NetLink[] = E.split('|').map((s) => {
  const [source, target, w] = s.split(' ')
  return { source, target, weight: Number(w) * 1.2 }
})

/* ------------------------------------------------------------------ */
/*  Gantt: ledger v3 migration, Nov 2026 – Jan 2027                   */
/* ------------------------------------------------------------------ */

export const ganttStreams: GanttStream[] = [
  { id: 'data', label: 'Data migration', color: 'var(--violet)' },
  { id: 'platform', label: 'Platform', color: 'var(--accent)' },
  { id: 'client', label: 'Client apps', color: 'var(--pink)' },
  { id: 'launch', label: 'Launch', color: 'var(--amber)' },
]

export const ganttTasks: GanttTask[] = [
  { id: 'd1', stream: 'data', name: 'Ledger schema v3', start: '2026-11-02', end: '2026-11-11', progress: 1, owner: 'R. Okafor' },
  { id: 'd2', stream: 'data', name: 'Dual-write shadow tables', start: '2026-11-12', end: '2026-11-25', progress: 0.94, deps: ['d1'], owner: 'R. Okafor' },
  { id: 'm1', stream: 'data', name: 'Dual-write live', start: '2026-11-26', milestone: true, deps: ['d2'] },
  { id: 'd3', stream: 'data', name: 'Backfill 4.2B entries', start: '2026-11-26', end: '2026-12-23', progress: 0.08, deps: ['m1'], owner: 'L. Haddad' },
  { id: 'd4', stream: 'data', name: 'Reconciliation job', start: '2026-12-07', end: '2026-12-18', progress: 0, deps: ['d2'], owner: 'L. Haddad' },
  { id: 'd5', stream: 'data', name: 'Cutover rehearsal', start: '2027-01-04', end: '2027-01-08', progress: 0, deps: ['d3', 'd4', 'p5'], owner: 'R. Okafor' },

  { id: 'p1', stream: 'platform', name: 'API contract & RFC', start: '2026-11-02', end: '2026-11-06', progress: 1, owner: 'M. Lindqvist' },
  { id: 'p2', stream: 'platform', name: 'Ledger service v3', start: '2026-11-09', end: '2026-11-27', progress: 0.82, deps: ['p1'], owner: 'M. Lindqvist' },
  { id: 'p4', stream: 'platform', name: 'Webhook fan-out', start: '2026-11-23', end: '2026-12-04', progress: 0.3, deps: ['p1'], owner: 'S. Arora' },
  { id: 'p3', stream: 'platform', name: 'Idempotency & retries', start: '2026-11-30', end: '2026-12-11', progress: 0, deps: ['p2'], owner: 'S. Arora' },
  { id: 'p5', stream: 'platform', name: 'Load test at 3× peak', start: '2026-12-14', end: '2026-12-18', progress: 0, deps: ['p3', 'p4'], owner: 'M. Lindqvist' },

  { id: 'c1', stream: 'client', name: 'Checkout UI states', start: '2026-11-16', end: '2026-12-04', progress: 0.55, deps: ['p1'], owner: 'A. Moreau' },
  { id: 'c2', stream: 'client', name: 'Mobile SDK 5.0', start: '2026-11-30', end: '2026-12-18', progress: 0.12, deps: ['p1'], owner: 'K. Tanaka' },
  { id: 'c3', stream: 'client', name: 'Merchant dashboard', start: '2026-12-07', end: '2026-12-22', progress: 0, deps: ['c1'], owner: 'A. Moreau' },

  { id: 'l1', stream: 'launch', name: 'Security review', start: '2026-12-21', end: '2026-12-23', progress: 0, deps: ['p5'], owner: 'J. Brandt' },
  { id: 'l3', stream: 'launch', name: 'Canary 1% → 10%', start: '2027-01-11', end: '2027-01-15', progress: 0, deps: ['d5', 'l1', 'c2'], owner: 'J. Brandt' },
  { id: 'l4', stream: 'launch', name: 'Ramp to 100%', start: '2027-01-18', end: '2027-01-22', progress: 0, deps: ['l3', 'c3'], owner: 'J. Brandt' },
  { id: 'm2', stream: 'launch', name: 'General availability', start: '2027-01-25', milestone: true, deps: ['l4'] },
  { id: 'l5', stream: 'launch', name: 'Decommission ledger v2', start: '2027-01-25', end: '2027-01-29', progress: 0, deps: ['m2'], owner: 'R. Okafor' },
]

export const ganttBlackouts: GanttBlackout[] = [{ start: '2026-12-24', end: '2027-01-01', label: 'Change freeze' }]
export const ganttToday = '2026-11-26'

/* ------------------------------------------------------------------ */
/*  Sankey: November cloud bill, account → service → team → product  */
/* ------------------------------------------------------------------ */

const svc = 'var(--fg-3)'
const prod = 'var(--fg-2)'
export const costNodes: SankeyNodeInput[] = [
  { id: 'prod-core', label: 'prod-core', color: 'var(--accent)' },
  { id: 'prod-data', label: 'prod-data', color: 'var(--violet)' },
  { id: 'shared', label: 'shared-services', color: 'var(--blue)' },
  { id: 'staging', label: 'staging', color: 'var(--teal)' },
  { id: 'k8s', label: 'Kubernetes', color: svc },
  { id: 'compute', label: 'Compute', color: svc },
  { id: 'warehouse', label: 'Data warehouse', color: svc },
  { id: 'postgres', label: 'Managed Postgres', color: svc },
  { id: 'gpu', label: 'GPU / ML', color: svc },
  { id: 'storage', label: 'Object storage', color: svc },
  { id: 'egress', label: 'Network egress', color: svc },
  { id: 'obs', label: 'Observability', color: svc },
  { id: 'search', label: 'Search', color: 'var(--pink)' },
  { id: 'platform', label: 'Platform', color: 'var(--accent)' },
  { id: 'checkout', label: 'Checkout', color: 'var(--amber)' },
  { id: 'ds', label: 'Data science', color: 'var(--violet)' },
  { id: 'growth', label: 'Growth', color: 'var(--green)' },
  { id: 'untagged', label: 'Untagged', color: 'var(--red)', column: 2 },
  { id: 'marketplace', label: 'Marketplace', color: prod },
  { id: 'ads', label: 'Ads', color: prod },
  { id: 'payments', label: 'Payments', color: prod },
  { id: 'internal', label: 'Internal tools', color: prod },
]
const C = `prod-core compute 96|prod-core k8s 142|prod-core postgres 78|prod-core storage 22|prod-core egress 52|prod-core obs 22|prod-data warehouse 98|prod-data gpu 84|prod-data storage 38|prod-data compute 16|staging k8s 38|staging compute 18|staging postgres 12|staging obs 6|shared obs 34|shared egress 18|shared storage 14|shared compute 30|compute checkout 38|compute search 52|compute platform 44|compute growth 14|compute untagged 12|k8s checkout 54|k8s search 46|k8s platform 48|k8s growth 22|k8s untagged 10|postgres checkout 46|postgres search 12|postgres platform 14|postgres growth 18|storage ds 30|storage search 14|storage platform 16|storage untagged 14|warehouse ds 62|warehouse growth 24|warehouse platform 12|gpu ds 58|gpu search 26|egress checkout 18|egress search 22|egress platform 12|egress untagged 18|obs platform 34|obs checkout 10|obs search 10|obs growth 8|checkout marketplace 120|checkout payments 46|search marketplace 140|search ads 42|platform marketplace 70|platform payments 40|platform ads 30|platform internal 40|ds ads 90|ds marketplace 60|growth ads 50|growth marketplace 36`
/** Values in USD. */
export const costLinks: SankeyLinkInput[] = C.split('|').map((s) => {
  const [source, target, v] = s.split(' ')
  return { source, target, value: Number(v) * 1000 }
})

/* ------------------------------------------------------------------ */
/*  Radial dendrogram: service taxonomy, peak requests per second     */
/* ------------------------------------------------------------------ */

const grp = (name: string, leaves: [string, number][]): DendroNode => ({ name, children: leaves.map(([n, v]) => ({ name: n, value: v })) })
export const serviceTree: DendroNode = {
  name: 'platform',
  children: [
    {
      name: 'Edge & infra',
      color: 'var(--accent)',
      children: [
        grp('edge', [['api-gateway', 9800], ['rate-limiter', 9600], ['edge-cache', 7400]]),
        grp('messaging', [['event-bus', 6100], ['notifier', 820], ['email-relay', 310], ['webhooks', 690]]),
        grp('runtime', [['config-svc', 1400], ['feature-flags', 2600], ['secrets', 180]]),
      ],
    },
    {
      name: 'Identity',
      color: 'var(--violet)',
      children: [
        grp('auth', [['auth-gateway', 5200], ['token-svc', 4800], ['mfa', 260]]),
        grp('accounts', [['users-svc', 2100], ['orgs-svc', 540], ['permissions', 3300]]),
      ],
    },
    {
      name: 'Commerce',
      color: 'var(--amber)',
      children: [
        grp('checkout', [['checkout-api', 1840], ['cart-svc', 2210], ['promo-engine', 640], ['tax-calc', 380]]),
        grp('payments', [['payments-api', 920], ['ledger', 760], ['fraud-score', 1100], ['payouts', 140]]),
        grp('fulfilment', [['orders-svc', 1520], ['inventory', 1960], ['shipping-rates', 450]]),
      ],
    },
    {
      name: 'Discovery',
      color: 'var(--pink)',
      children: [
        grp('search', [['search-api', 4200], ['query-parser', 4100], ['ranker', 3900], ['indexer', 310]]),
        grp('catalog', [['catalog-api', 2900], ['media-resizer', 1250], ['reviews', 820]]),
        grp('recs', [['recs-api', 1700], ['feature-store', 2300], ['embeddings', 600]]),
      ],
    },
    {
      name: 'Data',
      color: 'var(--green)',
      children: [
        grp('ingest', [['collector', 5600], ['stream-etl', 2400]]),
        grp('warehouse', [['batch-etl', 90], ['query-svc', 220], ['exporter', 60]]),
        grp('ml', [['model-serve', 1450], ['trainer', 30], ['labeler', 45]]),
      ],
    },
  ],
}

/* ------------------------------------------------------------------ */
/*  Wind rose: hourly observations at a coastal data-centre site, 2025 */
/* ------------------------------------------------------------------ */

export const windBands: WindBand[] = [
  { label: '0.5–2' },
  { label: '2–4' },
  { label: '4–6' },
  { label: '6–8' },
  { label: '8–11' },
  { label: '≥ 11' },
]
const EDGES = [0.5, 2, 4, 6, 8, 11, Infinity]
const HOURS = 8760
export const windSectors: WindSector[] = (() => {
  const th = (i: number) => (i * Math.PI * 2) / 16
  const vm = (i: number, mu: number, k: number) => Math.exp(k * (Math.cos(th(i) - mu) - 1))
  const WSW = th(11)
  const NE = th(2)
  const W = th(12)
  const weights = COMPASS_16.map((_, i) => 0.32 + 1.55 * vm(i, WSW, 2.2) + 0.6 * vm(i, NE, 3.2))
  const sum = weights.reduce((a, b) => a + b, 0)
  const directional = HOURS * 0.962
  return COMPASS_16.map((label, i) => {
    const n = (weights[i] / sum) * directional
    const mean = 3.1 + 3.0 * vm(i, W, 2) + 0.6 * vm(i, NE, 4)
    const c = mean / 0.886 // Rayleigh scale from mean speed
    const cdf = (v: number) => (v === Infinity ? 1 : 1 - Math.exp(-((v / c) ** 2)))
    const p = EDGES.slice(0, -1).map((a, b) => cdf(EDGES[b + 1]) - cdf(a))
    const ps = p.reduce((x, y) => x + y, 0)
    return { label, values: p.map((q) => Math.round((q / ps) * n)) }
  })
})()
export const windCalm = HOURS - windSectors.reduce((a, s) => a + s.values.reduce((x, y) => x + y, 0), 0)
