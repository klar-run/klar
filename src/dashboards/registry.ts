import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import type { Theme } from '@/lib/theme'

export type Category = 'Product' | 'Finance' | 'Operations' | 'Growth' | 'Health' | 'People' | 'AI'

export interface DashboardMeta {
  slug: string
  /** Fictional product the dashboard belongs to. */
  product: string
  /** What the screen is. */
  title: string
  summary: string
  category: Category
  theme: Theme
  /** Brand accent, any CSS colour. */
  accent: string
  /** Signature visuals, shown on the landing card. */
  highlights: string[]
  Component: LazyExoticComponent<ComponentType>
}

const d = (
  meta: Omit<DashboardMeta, 'Component'>,
  load: () => Promise<{ default: ComponentType }>,
): DashboardMeta => ({ ...meta, Component: lazy(load) })

export const dashboards: DashboardMeta[] = [
  d(
    {
      slug: 'orbit',
      product: 'Orbit',
      title: 'Team workspace',
      summary: 'Sprint capacity, workload and team throughput for a product squad.',
      category: 'Product',
      theme: 'dark',
      accent: '#3366ff',
      highlights: ['Capacity meter', 'Hatched throughput columns', 'Burndown'],
    },
    () => import('./orbit'),
  ),
  d(
    {
      slug: 'lumen',
      product: 'Lumen Clinic',
      title: 'Consult conversion',
      summary: 'Where a surgical practice wins and loses patients, by procedure and counselor.',
      category: 'Health',
      theme: 'light',
      accent: '#22a33a',
      highlights: ['Hex outcome funnel', 'Lead-source radar', 'Conversion columns'],
    },
    () => import('./lumen'),
  ),
  d(
    {
      slug: 'hearth',
      product: 'Hearth',
      title: 'Household budget',
      summary: 'A shared family budget board with bills, goals and cash-flow rhythm.',
      category: 'Finance',
      theme: 'light',
      accent: '#2b5cff',
      highlights: ['Cash-flow calendar', 'Budget board', 'Spending rings'],
    },
    () => import('./hearth'),
  ),
  d(
    {
      slug: 'beacon',
      product: 'Beacon',
      title: 'Activation goals',
      summary: 'Product-led onboarding: flows, nudges and the revenue they influence, with an agent.',
      category: 'Growth',
      theme: 'dark',
      accent: '#2f80ff',
      highlights: ['Dot-matrix progress', 'Journey flow', 'Agent panel'],
    },
    () => import('./beacon'),
  ),
  d(
    {
      slug: 'meridian',
      product: 'Meridian Freight',
      title: 'Control tower',
      summary: 'Live ocean and road freight: lanes, dwell time, carriers and exceptions.',
      category: 'Operations',
      theme: 'light',
      accent: '#f4740f',
      highlights: ['Dotted lane map', 'Dwell timeline', 'Carrier scorecards'],
    },
    () => import('./meridian'),
  ),
  d(
    {
      slug: 'recur',
      product: 'Recur',
      title: 'Revenue metrics',
      summary: 'Subscription revenue for a B2B SaaS: MRR movement, cohorts and plan flow.',
      category: 'Finance',
      theme: 'light',
      accent: '#6e56cf',
      highlights: ['MRR bridge', 'Cohort triangle', 'Plan flow ribbons'],
    },
    () => import('./recur'),
  ),
  d(
    {
      slug: 'sentinel',
      product: 'Sentinel',
      title: 'Service health',
      summary: 'Observability for a payments platform: latency, error budgets and incidents.',
      category: 'Operations',
      theme: 'dark',
      accent: '#12c29a',
      highlights: ['Latency heat strip', 'Service topology', 'Error-budget gauge'],
    },
    () => import('./sentinel'),
  ),
  d(
    {
      slug: 'cadence',
      product: 'Cadence',
      title: 'Sales pipeline',
      summary: 'Quarter pipeline for a sales org: stage flow, quota pacing and deal velocity.',
      category: 'Growth',
      theme: 'light',
      accent: '#e93d82',
      highlights: ['Stage flow', 'Deal beeswarm', 'Quota pacing rings'],
    },
    () => import('./cadence'),
  ),
  d(
    {
      slug: 'atrium',
      product: 'Atrium',
      title: 'People overview',
      summary: 'Headcount, hiring and engagement for a 400-person company.',
      category: 'People',
      theme: 'light',
      accent: '#f39c12',
      highlights: ['Org sunburst', 'Hiring pipeline', 'Tenure ridgeline'],
    },
    () => import('./atrium'),
  ),
  d(
    {
      slug: 'fieldstone',
      product: 'Fieldstone',
      title: 'Store performance',
      summary: 'A homeware brand’s storefront: orders by hour, products and regions.',
      category: 'Growth',
      theme: 'light',
      accent: '#0d9488',
      highlights: ['24-hour radial clock', 'Drawn product grid', 'US hex-tile map'],
    },
    () => import('./fieldstone'),
  ),
  d(
    {
      slug: 'halo',
      product: 'Halo',
      title: 'Campaign performance',
      summary: 'Paid and owned marketing: spend to revenue by channel, ROAS and creative.',
      category: 'Growth',
      theme: 'light',
      accent: '#0ea5e9',
      highlights: ['Spend → revenue Sankey', 'ROAS bubbles', 'Campaign timeline'],
    },
    () => import('./halo'),
  ),
  d(
    {
      slug: 'synapse',
      product: 'Synapse',
      title: 'Model operations',
      summary: 'LLM usage across products: tokens, cost, latency percentiles and evals.',
      category: 'AI',
      theme: 'dark',
      accent: '#8b5cf6',
      highlights: ['Token streamgraph', 'Latency percentile fan', 'Eval radar'],
    },
    () => import('./synapse'),
  ),
]

export const bySlug = Object.fromEntries(dashboards.map((x) => [x.slug, x]))
