/*
 * The chart atlas.
 *
 *   /charts                  overview: the three groups and the kinds
 *   /charts/:set             essentials, a collection, or a product
 *   /charts/kind/:kind       every chart that answers one question
 *   /charts/c/:id            one chart: live, with how to use and install it
 *   /charts/search?q=        search results
 *
 * This chunk holds the frame, the pages and the metadata. Chart code is loaded
 * per source by ./loaders.ts, only by the pages that draw it.
 */
import { Navigate, Route, Routes, useSearchParams } from 'react-router'
import { ROOT, isKind, kindPath, searchPath, useModel } from './atlas'
import { Shell } from './Shell'
import { Overview } from './Overview'
import { KindPage, NotFound, SetPage } from './SetPage'
import { DetailPage } from './Detail'
import { SearchPage } from './Search'

export default function ChartAtlas() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Index />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="kind/:kind" element={<KindPage />} />
        <Route path="c/:id" element={<DetailPage />} />
        <Route path=":set" element={<SetPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}

/** The overview, or a redirect for links from before the atlas had pages. */
function Index() {
  const [params] = useSearchParams()
  const model = useModel()
  const from = params.get('from')
  const kind = params.get('kind')
  const q = params.get('q')
  const theme = params.get('theme')
  const keep = theme ? `?theme=${theme}` : ''
  if (from && model.setById.has(from)) {
    const set = model.setById.get(from)!
    return <Navigate replace to={`${set.path}${keep}${kind && isKind(kind) && set.id === 'essentials' ? `#k-${kind}` : ''}`} />
  }
  if (kind && isKind(kind)) return <Navigate replace to={`${kindPath(kind)}${keep}`} />
  if (q) return <Navigate replace to={`${searchPath(q)}${theme ? `&theme=${theme}` : ''}`} />
  if (from || kind) return <Navigate replace to={ROOT} />
  return <Overview />
}
