import type { ChartMeta } from '../meta'

/* Metadata only: what the navigation, search and overview need. The specimens
   themselves live in ./science-e.tsx and load with the science pages. */

const F = (file: string) => `src/components/charts/science/${file}.tsx`

export const scienceEMeta: ChartMeta[] = [
  {
    id: 'sci-roc-pr',
    name: 'ROC and precision–recall curves',
    description: 'ROC or precision–recall curves for up to four classifiers from raw scores and labels, with AUC and average precision, and a draggable threshold that shows TPR, FPR, precision and F1 on every curve.',
    tags: ['roc', 'auc', 'precision-recall', 'average-precision', 'classifier', 'threshold', 'f1', 'model-evaluation', 'machine-learning'],
    kind: 'stats',
    source: 'science',
    file: F('RocPrCurve'),
    exportName: 'RocPrCurve',
    span: 6,
    minW: 560,
    h: 600,
  },
  {
    id: 'sci-confusion-matrix',
    name: 'Confusion matrix',
    description: 'Annotated K×K confusion matrix with counts or row / column shares, an emphasised diagonal, per-class precision, recall and F1 margins, accuracy, macro and weighted F1 and Cohen’s kappa.',
    tags: ['confusion-matrix', 'classification', 'precision', 'recall', 'f1', 'kappa', 'accuracy', 'model-evaluation', 'machine-learning'],
    kind: 'stats',
    source: 'science',
    file: F('ConfusionMatrix'),
    exportName: 'ConfusionMatrix',
    span: 3,
    minW: 420,
    h: 620,
  },
  {
    id: 'sci-contour-density',
    name: 'Contour density',
    description: 'Two-dimensional kernel density as filled contour bands, with per-group highest-density outlines, marginal density strips and a probe that reads density, HDR level and the most likely group.',
    tags: ['contour', 'kde', 'density', '2d-density', 'embeddings', 'clusters', 'hdr', 'marching-squares', 'scatter'],
    kind: 'relationship',
    source: 'science',
    file: F('ContourDensity'),
    exportName: 'ContourDensity',
    span: 3,
    minW: 420,
    h: 580,
  },
  {
    id: 'sci-upset',
    name: 'UpSet plot',
    description: 'Set intersections that scale past a Venn diagram: exclusive intersection sizes as bars over a dot matrix of the sets involved, with set sizes alongside, sorted by size or degree.',
    tags: ['upset', 'set-intersection', 'venn-alternative', 'overlap', 'membership', 'eval', 'combinations'],
    kind: 'part',
    source: 'science',
    file: F('UpSetPlot'),
    exportName: 'UpSetPlot',
    span: 6,
    minW: 520,
    h: 560,
  },
]
