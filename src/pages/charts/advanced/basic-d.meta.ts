import type { ChartMeta } from '../meta'

/* Metadata only: what the navigation, search and overview need. The specimens
   themselves live in ./basic-d.tsx and load with the basic pages. */

const F = (file: string) => `src/components/charts/basic/${file}.tsx`

export const basicDMeta: ChartMeta[] = [
  {
    id: 'basic-connected-scatter',
    name: 'Connected scatter',
    description: 'Two measures against each other with the points joined in time order, so loops and reversals show: a smooth Catmull–Rom path, arrowheads for the direction of time, older points fading, time labels placed clear of every mark and an optional diagonal guide.',
    tags: ['connected scatter', 'scatter', 'path', 'time', 'trajectory', 'two measures', 'rule of 40', 'phillips curve', 'relationship'],
    kind: 'relationship',
    source: 'basic',
    file: F('ConnectedScatter'),
    exportName: 'ConnectedScatter',
    span: 6,
    minW: 520,
    h: 560,
  },
  {
    id: 'basic-bar-race',
    name: 'Bar chart race',
    description: 'A ranking that plays through time: values interpolated between frames, bars gliding past each other as they overtake, an axis that rescales to the leader and the current frame large behind the bars, with play, scrub and keyboard stepping.',
    tags: ['bar chart race', 'race', 'animated', 'ranking', 'leaderboard', 'over time', 'top n', 'playback', 'storytelling'],
    kind: 'time',
    source: 'basic',
    file: F('BarRace'),
    exportName: 'BarRace',
    span: 6,
    minW: 520,
    h: 560,
  },
  {
    id: 'basic-venn',
    name: 'Venn / Euler diagram',
    description: 'Two or three sets as circles whose areas and overlaps are proportional to the counts, solved numerically, with each region’s exclusive count and share at the point with the most room, or the classic symmetric diagram.',
    tags: ['venn', 'euler', 'sets', 'overlap', 'intersection', 'audience overlap', 'proportional', 'part-to-whole'],
    kind: 'part',
    source: 'basic',
    file: F('Venn'),
    exportName: 'Venn',
    span: 3,
    minW: 420,
    h: 560,
  },
  {
    id: 'basic-circular-bar',
    name: 'Circular bar chart',
    description: 'A long ranked list wrapped round a ring: bars grow out from an inner hole, area-true by default, names run radially from each tip, groups get a colour and a gap, and the centre holds the total or the hovered bar.',
    tags: ['circular bar', 'radial bar', 'circular barplot', 'ranking', 'leaderboard', 'groups', 'radial', 'many categories'],
    kind: 'comparison',
    source: 'basic',
    file: F('CircularBar'),
    exportName: 'CircularBar',
    span: 3,
    minW: 460,
    h: 680,
  },
]
