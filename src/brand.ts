// Public names (package, registry, site) for the docs and install snippets. Edit brand.config.mjs.
import { brand } from '../brand.config.mjs'

export { brand }

/** shadcn CLI command that installs one registry item from the site. */
export const shadcnAdd = (item: string) => `npx shadcn@latest add ${brand.site}/r/${item}.json`
/** Same, through the namespace once it is in components.json (or the public shadcn index). */
export const shadcnAddNs = (item: string) => `npx shadcn@latest add ${brand.namespace}/${item}`
