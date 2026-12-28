import type * as THREE from 'three'

/** The film page (src/film): plays moments the server kept and films them, one frame at a time. Off in the game itself. */
export const filming = {
  on: new URLSearchParams(location.search).has('film'),
  /** Pixels for each CSS pixel. The view is 360 by 640, so this makes 1080 by 1920. */
  dpr: 3,
  /** Puts the camera where the shot wants it. */
  camera: null as ((c: THREE.PerspectiveCamera) => void) | null,
  /** In the game: an admin watches a moment on top of it, so the world behind takes a rest. */
  over: false,
  /** Everything moves but nothing is drawn: getting ready for the first picture would take as long as the film. */
  blind: false,
  /** From up high the fest is seen as far as with the drone, see farSight.ts. */
  far: false,
  /** Metres in front of the camera where tall grass lies low, so that it covers nobody. 0 leaves it standing. */
  mown: 0,
  /** Who is sharp in portrait shots. */
  focus: null as string | null,
}
