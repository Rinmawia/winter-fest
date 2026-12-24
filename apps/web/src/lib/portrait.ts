import { loadLocal } from './cookies.ts'

/** Portrait mode of the phone camera: what is not in focus goes soft. The picture itself is made in scene/portraitLens.ts. */
export const portrait = {
  on: false,
  /** How soft the rest gets, 0 to 100. Half way is the usual, all the way twice that. */
  depth: loadLocal('depth', 50),
  /** The camera's window on screen, as shares of the page, from the bottom left. Nothing outside it is worked on. */
  frame: { x0: 0, y0: 0, x1: 1, y1: 1 },
  /** A tap that waits for the next picture, to find out what is there. Same measure as the frame. */
  tap: null as { x: number; y: number } | null,
  /** Filled in by the camera on screen: somebody tapped the picture here (page pixels). */
  tapped: null as ((x: number, y: number) => void) | null,
  /** Back to choosing by itself: your face in a selfie, else whoever or whatever is in the middle. */
  auto: true,
  /** Where the focus is now, same measure as the frame. Null when it is not on screen. */
  spot: null as { x: number; y: number } | null,
}
export function autoFocus() {
  portrait.auto = true
  portrait.tap = null
}
