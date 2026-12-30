/**
 * Exports the shared world data (layout, collisions, constants, looks) for the Unity client.
 *
 * Imports the shared barrel rather than single modules so module side effects run exactly as they do
 * in the browser and server: biz.ts, sponsor.ts, ruai.ts and thleng.ts push extra boxes and discs into
 * BOXES/DISCS at import time, and world.ts has already applied the hill lift to them.
 *
 * Usage: npm run unity:data (node --experimental-strip-types --no-warnings tools/unity/export-data.ts)
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as S from '../../packages/shared/src/index.ts'

const outDir = fileURLToPath(new URL('../../Tlangmi/Assets/WinterFest/Resources/wf/', import.meta.url))
mkdirSync(outDir, { recursive: true })

const world = {
  constants: {
    PROTOCOL: S.PROTOCOL,
    MOVE_MS: S.MOVE_MS,
    CHAT_MAX: S.CHAT_MAX,
    NAME_MAX: S.NAME_MAX,
    PLAYER_R: S.PLAYER_R,
    PLAYER_H: S.PLAYER_H,
    STEP: S.STEP,
    HILL: S.HILL,
  },
  rects: {
    FEST: S.FEST,
    GROUND: S.GROUND,
    BACKYARD: S.BACKYARD,
    DRIVE_IN: S.DRIVE_IN,
    ARENA: S.ARENA,
    RN: S.RN,
    RN_WEST: S.RN_WEST,
    PARK: S.PARK,
    CARNIVAL: S.CARNIVAL,
    PIT: S.PIT,
    PHOTO: S.PHOTO,
    ARCADE: S.ARCADE,
  },
  numbers: {
    RN_LAP: S.RN_LAP,
    RN_RISE: S.RN_RISE,
    TLANG_Z0: S.TLANG.z0,
  },
  tree: { x: S.TREE.x, z: S.TREE.z, ring: S.TREE.ring, r: S.TREE.r },
  rnRoad: S.RN_ROAD,
  stage: S.STAGE,
  ramp: S.RAMP,
  catwalk: S.CATWALK,
  spawn: S.SPAWN,
  zoneNames: S.ZONE_NAMES,
  anim: S.Anim,
  boxes: S.BOXES.map((b: any) => [b.x0, b.x1, b.z0, b.z1, b.top, b.bottom ?? null]),
  discs: S.DISCS.map((d: any) => [d.x, d.z, d.r, d.top, d.boulder ?? null]),
}

writeFileSync(outDir + 'world.json', JSON.stringify(world, null, 1) + '\n')

const looks = { female: S.DEFAULT_LOOK, male: S.MALE_LOOK }
writeFileSync(outDir + 'look.json', JSON.stringify(looks, null, 1) + '\n')

console.log(`world.json: ${S.BOXES.length} boxes, ${S.DISCS.length} discs, ${S.BOXES.length && ''}${Object.keys(S.ZONE_NAMES).length} zones`)
console.log(`look.json: default and male looks written to ${outDir}`)
