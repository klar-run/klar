// Public names (package, registry, site) for the docs and install snippets. Edit brand.config.mjs.
import { brand } from '../brand.config.mjs'

export { brand }

/** shadcn CLI command that installs one registry item by name (resolved through the public shadcn index). */
export const shadcnAdd = (item: string) => `npx shadcn@latest add ${brand.namespace}/${item}`
/** Same item by full URL, for older CLIs or a self-hosted copy of the registry. */
export const shadcnAddUrl = (item: string) => `npx shadcn@latest add ${brand.site}/r/${item}.json`
