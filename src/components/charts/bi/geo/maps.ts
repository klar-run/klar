/*
 * The built-in maps ('world', 'us-states') and custom FeatureCollections, resolved to regions
 * and a default projection, plus the layout hook both map charts share. The geometry modules
 * (./world.ts ≈ 110 KB, ./us-states.ts ≈ 27 KB) are only pulled in by the map charts.
 */
import { useMemo } from 'react'
import {
  albersUsa,
  decodeRegions,
  equalEarth,
  extentBounds,
  fitExtent,
  polygonsCentroid,
  polygonsPath,
  projectedBounds,
  projectionForExtent,
  projectRegions,
  regionResolver,
  regionsFromFeatures,
  applyFit,
  type Bounds,
  type GeoFeatureCollection,
  type GeoProjection,
  type GeoRegion,
  type Position,
  type ProjectedRegion,
} from './geo'
import { WORLD } from './world'
import { US_STATES } from './us-states'

/** A built-in map or your own regions (Polygon / MultiPolygon features in lon/lat). */
export type MapSource = 'world' | 'us-states' | GeoFeatureCollection

/** A lon/lat box [[west, south], [east, north]]; west > east crosses the antimeridian. */
export type GeoExtent = [Position, Position]

let world: GeoRegion[] | null = null
let states: GeoRegion[] | null = null
const custom = new WeakMap<GeoFeatureCollection, GeoRegion[]>()

/** Regions of a map source (decoded once and cached). Antarctica is left out unless asked for. */
export function mapRegions(map: MapSource, { antarctica = false }: { antarctica?: boolean } = {}): GeoRegion[] {
  if (map === 'world') {
    world ??= decodeRegions(WORLD)
    return antarctica ? world : world.filter((r) => r.code !== 'ATA')
  }
  if (map === 'us-states') return (states ??= decodeRegions(US_STATES))
  let hit = custom.get(map)
  if (!hit) custom.set(map, (hit = regionsFromFeatures(map)))
  return hit
}

/** Lon/lat bounds of regions, from their exterior rings (no antimeridian handling). */
function lonLatBox(regions: GeoRegion[]): GeoExtent {
  let w = Infinity
  let s = Infinity
  let e = -Infinity
  let n = -Infinity
  for (const r of regions)
    for (const p of r.polygons)
      for (const [x, y] of p[0] ?? []) {
        if (x < w) w = x
        if (x > e) e = x
        if (y < s) s = y
        if (y > n) n = y
      }
  return isFinite(w) ? [[w, s], [e, n]] : [[-180, -60], [180, 85]]
}

/**
 * Default projection: Equal Earth for the world, the Albers USA composite for US states,
 * and for custom regions or a zoomed extent an equal-area conic fitted to the box (Equal
 * Earth when the box is wider than 120° or taller than 80°).
 */
export function mapProjection(map: MapSource, extent?: GeoExtent): GeoProjection {
  if (map === 'us-states') return albersUsa
  if (map === 'world' && !extent) return equalEarth(0)
  return projectionForExtent(extent ?? lonLatBox(mapRegions(map)))
}

export interface GeoMapLayout {
  proj: GeoProjection
  regions: ProjectedRegion[]
  bounds: Bounds | null
  /** Width / height of what is shown, for automatic heights. */
  aspect: number
  resolve: (key: string | number) => GeoRegion | undefined
  /** Index of a region by id. */
  index: Map<string, number>
}

/** Regions projected (and cut at the antimeridian) once per map, extent and projection. */
export function useGeoMap(map: MapSource, { extent, projection, antarctica }: { extent?: GeoExtent; projection?: GeoProjection; antarctica?: boolean }): GeoMapLayout {
  const ext = extent ? extent.flat().join(',') : ''
  return useMemo(() => {
    const regions = mapRegions(map, { antarctica })
    const proj = projection ?? mapProjection(map, extent)
    const projected = projectRegions(regions, proj)
    const bounds = extent ? extentBounds(proj, extent) : projectedBounds(projected)
    const bw = bounds ? bounds[1][0] - bounds[0][0] : 0
    const bh = bounds ? bounds[1][1] - bounds[0][1] : 0
    return {
      proj,
      regions: projected,
      bounds,
      aspect: bw > 0 && bh > 0 ? bw / bh : 2,
      resolve: regionResolver(regions),
      index: new Map(regions.map((r, i) => [r.id, i])),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the extent is compared by value
  }, [map, ext, projection, antarctica])
}

export interface FittedRegion {
  i: number
  region: GeoRegion
  d: string
  /** Screen centroid (area-weighted, main parts only). */
  c: Position
  /** Screen bounding box. */
  box: [number, number, number, number]
  /** Whether any of it is inside the drawing box. */
  visible: boolean
}

/** Paths, centroids and boxes of every region fitted into a `w` × `h` box. */
export function useFittedRegions(layout: GeoMapLayout, w: number, h: number, pad = 4): { fit: ReturnType<typeof fitExtent>; shapes: FittedRegion[] } {
  return useMemo(() => {
    const fit = fitExtent(layout.bounds, w, h, pad)
    const shapes = layout.regions.map((r, i): FittedRegion => {
      let x0 = Infinity
      let y0 = Infinity
      let x1 = -Infinity
      let y1 = -Infinity
      for (const poly of r.polygons)
        for (const p of poly[0] ?? []) {
          const [x, y] = applyFit(fit, p)
          if (x < x0) x0 = x
          if (x > x1) x1 = x
          if (y < y0) y0 = y
          if (y > y1) y1 = y
        }
      const c0 = polygonsCentroid(r.polygons)
      const c = c0 ? applyFit(fit, c0) : ([(x0 + x1) / 2, (y0 + y1) / 2] as Position)
      const ok = isFinite(x0)
      return {
        i,
        region: r.region,
        d: polygonsPath(r.polygons, fit),
        c: ok || c0 ? c : [w / 2, h / 2],
        box: ok ? [x0, y0, x1, y1] : [0, 0, 0, 0],
        visible: ok && x1 > 0 && x0 < w && y1 > 0 && y0 < h,
      }
    })
    return { fit, shapes }
  }, [layout, w, h, pad])
}
