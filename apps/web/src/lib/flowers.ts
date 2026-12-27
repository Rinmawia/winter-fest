import { type FlowerItem, freshFor } from '@winter-fest/shared'
import { serverNow } from './runtime.ts'
import { useStore } from './store.ts'

/** How long the first of these flowers still lasts, in words. Null when there is none, or an older server does not say. */
export function useFresh(item: FlowerItem): string | null {
  const at = useStore((s) => s.wilts[item]?.[0])
  return at ? freshFor(at - serverNow()) : null
}
