import * as THREE from 'three'

/**
 * One lamp for everything that lights up for a moment. A lamp that comes or goes has every material in the
 * fest made again, which stops the picture for a moment, so the number of them never changes while you play.
 * The stage fire owns it (FireLamp in Effects.tsx) and lends it out: a firework first, then its own blasts,
 * then the glow of the nearest special pet.
 */
export const spare = {
  /** Fireworks: how bright, 0 when there is none. */
  flash: 0, flashAt: new THREE.Vector3(), flashColor: new THREE.Color(),
  /** The nearest glowing pet this frame, and how far it is from you. */
  petFar: Infinity, pet: 0, petAt: new THREE.Vector3(), petColor: new THREE.Color(),
}
