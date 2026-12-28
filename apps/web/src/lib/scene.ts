import { loadLocal, saveLocal } from './cookies.ts'
import { get, set } from './store.ts'

/** How this player likes the fest to look: Settings, Scene. In percent of how it is made, kept in this browser. */
export interface SceneLook {
  light: number
  snow: number
  beams: boolean
  lasers: boolean
  smoke: boolean
  /** Only in Realistic, see Real.tsx. */
  shadows: number
  rays: number
  corners: number
  glow: number
  film: number
  reflect: number
  bumps: number
  /** Light through skin and leaves. */
  creep: number
}
export const SCENE: SceneLook = { light: 100, snow: 100, beams: true, lasers: true, smoke: true, shadows: 100, rays: 100, corners: 100, glow: 100, film: 100, reflect: 100, bumps: 100, creep: 100 }
export const savedScene = (): SceneLook => ({ ...SCENE, ...loadLocal<Partial<SceneLook>>('scene', {}) })
export function setScene(change: Partial<SceneLook>) {
  const scene = { ...get().scene, ...change }
  set({ scene })
  saveLocal('scene', scene)
}
