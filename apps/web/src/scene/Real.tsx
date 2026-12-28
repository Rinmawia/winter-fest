import { useFrame, useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { RIVER, WATER, hill } from '@winter-fest/shared'
import { farSight } from '../lib/farSight.ts'
import { filming } from '../lib/filming.ts'
import { asOthers } from '../lib/firstPerson.ts'
import { GFX } from '../lib/gfx.ts'
import { sky } from '../lib/sky.ts'
import type { MirrorLook } from '../lib/scene.ts'
import { get } from '../lib/store.ts'
import { WAVES_GLSL, waves } from '../lib/waves.ts'
import { bodyMat, bodyDepth } from './Crowd.tsx'
import { inMirror } from './crisp.ts'
import { closeLens, openLens, portraitOn, throughLens, lensWanted } from './portraitLens.ts'
import { jointDepth, jointMat } from './prims.tsx'
import { ROUGH, bumps } from './groundLook.ts'
import { MAP_WIDE, MIRROR_ALPHA, creep } from './realShade.ts'
import { SHAFTS, shafts } from './shafts.ts'
import { noiseTex } from './Sky.tsx'

/**
 * The Realistic level. The world is drawn as always, but into a picture of its own, and then finished on the
 * graphics card: corners get darker, light shows in the air, lamps glow, and the colors follow a film curve. Only your own view and photos go through this, the stage cam and OTB's screen do not.
 */
export const real = () => GFX[get().quality].real

const VERT = 'varying vec2 at; void main(){ at = uv; gl_Position = vec4(position.xy, 0., 1.); }'
const quadMat = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string, more: THREE.ShaderMaterialParameters = {}) =>
  new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: `varying vec2 at;\n${fragmentShader}`, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, ...more })
const LINEAR = 'vec3 linear(vec3 c) { return pow(max(c, 0.), vec3(2.2)); }\n'
const DISTANCE = 'float away(float d) { return near * far / (far - d * (far - near)); }\n'

const half = (type: THREE.TextureDataType = THREE.HalfFloatType) => new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: false })
const GLOWS = 5
/** Where something in the picture is, seen from the camera, and which way it faces. For the half size passes. */
const PLACE = `
    vec3 place(vec2 uv, float d) { vec4 p = unproj * vec4(vec3(uv, d) * 2. - 1., 1.); return p.xyz / p.w; }
    // The middle of a full size pixel. This picture's own lie on the corners of four, and which one is read there is down to luck
    vec2 mid(vec2 uv) { return (floor(uv / px + .25) + .5) * px; }
    vec3 place(vec2 uv) { uv = mid(uv); return place(uv, texture2D(tDepth, uv).r); }
    // From the nearer neighbour on each side, so edges do not get a slanted one
    vec3 facing(vec3 p) {
      vec3 r = place(at + vec2(px.x, 0.)) - p, l = p - place(at - vec2(px.x, 0.));
      vec3 u = place(at + vec2(0., px.y)) - p, b = p - place(at - vec2(0., px.y));
      return normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b));
    }`
/** Whether a point `w` of the world lies on the river. */
const ON_RIVER = `
    bool onRiver(vec3 w, float gone) { return abs(w.y - ${WATER.toFixed(2)}) < .03 + gone * .0015 && w.x > ${RIVER.x0.toFixed(1)} && w.x < ${RIVER.x1.toFixed(1)} && w.z > ${RIVER.z0.toFixed(1)} && w.z < ${RIVER.z1.toFixed(1)}; }`
/**
 * Reflections (Settings, Scene). `full`: worked out for every pixel and not for every fourth. `steps`: how closely each
 * ray looks. `upside`: the world is drawn a second time as the water sees it, so that also what is above the picture is
 * in the mirror; this is its size against the picture's, and 0 is without.
 */
const MIRRORS: Record<MirrorLook, { full: boolean; steps: number; grow: number; upside: number }> = {
  low: { full: false, steps: 30, grow: 1.21, upside: 0 },
  medium: { full: true, steps: 56, grow: 1.09, upside: 0 },
  high: { full: true, steps: 56, grow: 1.09, upside: 0.5 },
  best: { full: true, steps: 80, grow: 1.055, upside: 1 },
}
const MOST_STEPS = Math.max(...Object.values(MIRRORS).map((m) => m.steps))
/** How far the moon's light in the air is followed, in metres. Its shadows end a little further on. */
const MOONLIT = 46

/** Room for a picture of the world. */
function canvas(more: THREE.RenderTargetOptions = {}) {
  const t = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, ...more })
  // With this three.js writes the same encoded colors as on the canvas, so see-through things mix just as they do at the other levels
  t.texture.colorSpace = THREE.SRGBColorSpace
  ;(t as THREE.WebGLRenderTarget & { isXRRenderTarget?: boolean }).isXRRenderTarget = true
  return t
}

function build() {
  const world = canvas({ depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) })
  const upside = canvas()
  const light = half()
  const rays = half()
  const mirror = half()
  const glows = Array.from({ length: GLOWS }, () => half())
  const seen = { tWorld: { value: world.texture }, tDepth: { value: world.depthTexture }, near: { value: 0.1 }, far: { value: 1000 } }

  /**
   * Half size: how much light gets into the corners. In a few directions it looks for the horizon on both sides and
   * adds up the sky between them, so a corner gets as dark as it is closed in and an open surface stays clean.
   */
  const [CUTS, STEPS] = filming.on ? [2, 3] : [3, 6]
  const lightMat = quadMat({
    ...seen,
    proj: { value: new THREE.Matrix4() }, unproj: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() },
  }, `
    uniform sampler2D tDepth; uniform mat4 proj, unproj; uniform vec2 px;
    ${PLACE}
    float corner(float x) { float r = -.156583 * abs(x) + 1.570796; r *= sqrt(max(0., 1. - abs(x))); return x >= 0. ? r : 3.141593 - r; }
    void main() {
      float d = texture2D(tDepth, mid(at)).r;
      gl_FragColor = vec4(1.);
      if (d >= 1.) return;
      vec3 p = place(mid(at), d);
      float gone = -p.z;
      if (gone > 90.) return;
      vec3 n = facing(p), eye = normalize(-p);
      float dice = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
      float dice2 = fract(dot(gl_FragCoord.xy, vec2(.7548777, .5698403)));
      const float reach = 1.5;
      float size = clamp(reach * proj[1][1] * .5 / gone, px.y * 4., .3), open = 0.;
      for (int i = 0; i < ${CUTS}; i++) {
        float a = (float(i) + dice) * 3.141593 / ${CUTS}.;
        vec2 way = vec2(cos(a), sin(a));
        vec3 dir = vec3(way, 0.), side = normalize(cross(dir, eye)), along = dir - eye * dot(dir, eye);
        vec3 flat_ = n - side * dot(n, side);
        float len = max(length(flat_), 1e-4);
        float lean = sign(dot(along, flat_)) * corner(clamp(dot(flat_, eye) / len, -1., 1.));
        // The first few degrees don't count, or the flat faces of round things would show their seams
        vec2 high = vec2(cos(lean + 1.4), cos(lean - 1.4));
        vec2 low = high;
        for (int j = 0; j < ${STEPS}; j++) {
          float k = (float(j) + dice2 * .9 + .1) / ${STEPS}.;
          vec2 o = vec2(way.x * px.x / px.y, way.y) * max(k * k * size, px.y * 1.5 * float(j + 1));
          vec3 v = place(at + o) - p, w = place(at - o) - p;
          float lv = length(v) + 1e-4, lw = length(w) + 1e-4;
          high.x = max(high.x, mix(dot(v / lv, eye), low.x, smoothstep(reach * .4, reach, lv)));
          high.y = max(high.y, mix(dot(w / lw, eye), low.y, smoothstep(reach * .4, reach, lw)));
        }
        float h0 = -corner(high.y), h1 = corner(high.x);
        h0 = lean + max(h0 - lean, -1.570796); h1 = lean + min(h1 - lean, 1.570796);
        open += len * .25 * (cos(lean) * 2. + 2. * h0 * sin(lean) - cos(2. * h0 - lean) + 2. * h1 * sin(lean) - cos(2. * h1 - lean));
      }
      open = clamp(open / ${CUTS}. + .03, 0., 1.);
      // Right in front of the camera, as an arm in a selfie, a seam would be a thick dark line
      gl_FragColor = vec4(mix(1., open, smoothstep(.4, 1.6, gone) * smoothstep(80., 35., gone)));
    }`)

  /**
   * Half size: reflections. Each point that mirrors sends a ray back into the picture and takes the color of what it
   * meets there. What is not in the picture cannot be found, so the sky's color stands in for it.
   */
  const mirrorMat = quadMat({
    ...seen, proj: lightMat.uniforms.proj, unproj: lightMat.uniforms.unproj, px: { value: new THREE.Vector2() }, world: { value: new THREE.Matrix4() }, tNoise: { value: noiseTex() }, tWaves: waves.map, wavesAt: waves.at, sky: { value: new THREE.Color() }, t: { value: 0 }, dry: { value: false },
    full: { value: false }, steps: { value: 30 }, grow: { value: 1.21 }, tUpside: { value: upside.texture }, upside: { value: new THREE.Matrix4() }, level: { value: 0 }, has: { value: false },
  }, `
    uniform sampler2D tWorld, tDepth, tNoise; uniform mat4 proj, unproj, world; uniform vec2 px; uniform vec3 sky; uniform float t, near, far, grow, level; uniform bool dry, full, has; uniform int steps;
    uniform sampler2D tUpside; uniform mat4 upside;
    ${LINEAR}${DISTANCE}${PLACE}${ROUGH}${ON_RIVER}${WAVES_GLSL}
    void main() {
      vec2 uv = mid(at);
      float d = texture2D(tDepth, uv).r;
      gl_FragColor = vec4(0.);
      if (d >= 1.) return;
      vec3 p = place(uv, d);
      float gone = -p.z;
      if (gone > 110.) return;
      vec3 w = (world * vec4(p, 1.)).xyz;
      bool river = !dry && onRiver(w, gone);
      float k = (texture2D(tWorld, uv).a - 1.) / ${MIRROR_ALPHA}.;
      if (!river && k < .07) return;
      vec3 n = facing(p), up = normalize(mat3(world) * n);
      if (river && up.y > .9) {
        k = 1.;
        // Ripples, long ones and short ones that drift over each other
        vec2 q = w.xz;
        vec2 a = vec2(texture2D(tNoise, q * .05 + vec2(t * .011, t * .007)).r, texture2D(tNoise, q * .053 + .5 - vec2(t * .009, -t * .008)).r) - .5;
        vec2 b = vec2(texture2D(tNoise, q * .23 + vec2(-t * .03, t * .024)).r, texture2D(tNoise, q * .21 + .3 + vec2(t * .027, t * .02)).r) - .5;
        vec3 rip = ripples(q);
        up = normalize(vec3(a.x * .045 + b.x * .07 - rip.x * .6, 1., a.y * .045 + b.y * .07 - rip.y * .6));
      } else if (river) return;
      else if (up.y > .8) up = normalize(vec3((texture2D(tNoise, w.xz * .4).r - .5) * .03, 1., (texture2D(tNoise, w.xz * .4 + .5).r - .5) * .03));
      n = normalize(up * mat3(world));
      vec3 eye = normalize(p), ray = reflect(eye, n);
      float graze = pow(1. - max(dot(-eye, n), 0.), 4.);
      float much = min(1., k) * smoothstep(110., 60., gone) * (k > .5 ? .1 + .72 * graze : .25 + .5 * graze);
      if (much < .01) return;

      // What the second drawing saw. It is right to the hair for all that lies on its level, and near enough for the rest
      vec4 seen = vec4(0.);
      if (has && up.y > .8) {
        vec3 far_ = w + mat3(world) * ray * 14.;
        vec4 c = upside * vec4(far_, 1.);
        vec2 to = c.xy / c.w * .5 + .5;
        if (c.w > 0.) {
          // The smallest ripples draw what stands at the water out into long streaks, more so further off
          float blur = river ? .004 + .014 * smoothstep(2., 30., gone) : 0.;
          for (int i = 0; i < 6; i++) {
            seen.rgb += min(linear(texture2D(tUpside, clamp(to + vec2(0., (float(i) - 2.5) * blur), .001, .999)).rgb), vec3(1.6)) / 6.;
            if (!river) { seen.rgb *= 6.; break; }
          }
          seen.a = 1.;
        }
        if (seen.a > 0. && abs(w.y - level) < .035 + gone * .0015) { gl_FragColor = vec4(seen.rgb * much, much); return; }
      }

      // Small pictures get their rays in uneven steps, which are smoothed over later
      float dice = full ? .5 : fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
      vec3 from = p + n * (.02 + gone * .002);
      float step_ = .035 + gone * .006, s = step_ * (.4 + .6 * dice), was = 0.;
      vec2 hit = vec2(-1.);
      for (int i = 0; i < ${MOST_STEPS}; i++) {
        if (i >= steps) break;
        vec3 q = from + ray * s;
        if (q.z > -near) break;
        vec4 c = proj * vec4(q, 1.);
        vec2 to = c.xy / c.w * .5 + .5;
        if (to.x < 0. || to.x > 1. || to.y < 0. || to.y > 1.) break;
        float there = away(texture2D(tDepth, to).r), over = -q.z - there;
        if (over > 0.) {
          if (over < (s - was) * 1.3 + .25) {
            float lo = was, hi = s;
            for (int j = 0; j < 5; j++) {
              float m = (lo + hi) * .5;
              q = from + ray * m; c = proj * vec4(q, 1.); to = c.xy / c.w * .5 + .5;
              if (-q.z > away(texture2D(tDepth, to).r)) hi = m; else lo = m;
            }
            hit = to;
            break;
          }
        }
        was = s;
        step_ *= grow; s += step_;
      }
      // What the picture doesn't know: the woods stand dark round the river, and only straight up there is sky
      float high = dot(ray, vec3(world[0].y, world[1].y, world[2].y));
      vec3 got = river ? sky * mix(vec3(.13, .22, .15), vec3(.62, .74, .72), smoothstep(.3, .8, high)) : sky;
      if (seen.a > 0.) got = seen.rgb;
      vec3 else_ = got;
      if (hit.x >= 0.) {
        // Towards the edge of the picture less and less is known
        vec2 e = smoothstep(0., .09, hit) * smoothstep(1., .91, hit);
        got = mix(else_, min(linear(texture2D(tWorld, hit).rgb), vec3(1.6)), e.x * e.y);
      }
      gl_FragColor = vec4(got * much, much);
    }`)

  /** Draws nothing, but only where something level mirrors, so that the graphics card can tell whether there is any. */
  const askMat = quadMat({ ...seen, unproj: lightMat.uniforms.unproj, px: mirrorMat.uniforms.px, world: mirrorMat.uniforms.world, dry: mirrorMat.uniforms.dry }, `
    uniform sampler2D tWorld, tDepth; uniform mat4 unproj, world; uniform vec2 px; uniform bool dry;
    ${PLACE}${ON_RIVER}
    void main() {
      vec2 uv = mid(at);
      float d = texture2D(tDepth, uv).r;
      if (d >= 1.) discard;
      vec3 p = place(uv, d);
      if (-p.z > 110. || texture2D(tWorld, uv).a < 1. + ${MIRROR_ALPHA}. * .45 && (dry || !onRiver((world * vec4(p, 1.)).xyz, -p.z))) discard;
      gl_FragColor = vec4(1.);
    }`)

  /**
   * Half size: the light in the air between you and what you see. For each lamp the piece of the line of sight that is
   * inside its cone is cut out and sampled, so people and roofs cut into the light. The moon's is looked up in its shadows.
   */
  const list = () => ({ value: Array.from({ length: SHAFTS }, () => new THREE.Vector4()) })
  const raysMat = quadMat({
    ...seen, unproj: { value: new THREE.Matrix4() }, world: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() }, px: { value: new THREE.Vector2() }, t: { value: 0 },
    // Where each lamp's light would meet in a point, the way it shines, and its color. In w: how much it widens, its reach, and how far the lamp is from that point
    tipOf: list(), wayOf: list(), colorOf: list(), lamps: { value: 0 },
    tMoon: { value: null as THREE.Texture | null }, toMoonMap: { value: new THREE.Matrix4() }, toMoon: { value: new THREE.Vector3() }, moonlight: { value: new THREE.Color() }, moonlit: { value: false },
  }, `
    #define LAMPS ${SHAFTS}
    uniform sampler2D tDepth; uniform highp sampler2DShadow tMoon; uniform mat4 unproj, world, toMoonMap; uniform vec3 eye, toMoon, moonlight; uniform vec2 px; uniform float t; uniform bool moonlit;
    uniform vec4 tipOf[LAMPS], wayOf[LAMPS], colorOf[LAMPS]; uniform int lamps;
    // Thin haze that drifts by
    float haze(vec3 p) {
      p += .7 * sin(p.yzx * .8 + vec3(t * .3, t * .1, -t * .2));
      vec3 a = sin(p * .55 + vec3(t * .22, 0., t * .13)), b = sin(p.zxy * 1.7 - t * .25);
      return max(.15, .8 + .5 * a.x * a.y * a.z + .28 * a.y + .22 * b.x * b.y);
    }
    // Haze throws most light onwards, so a lamp that shines at you is brighter in the air
    float onwards(float c) { const float g = .38; return (1. - g * g) / pow(1. + g * g - 2. * g * c, 1.5); }
    void main() {
      vec2 uv = (floor(at / px + .25) + .5) * px;
      float d = texture2D(tDepth, uv).r;
      vec4 v = unproj * vec4(vec3(uv, d) * 2. - 1., 1.);
      vec3 to = (world * vec4(v.xyz / v.w, 1.)).xyz - eye;
      float end = length(to);
      vec3 ray = to / end;
      if (d >= 1.) end = 400.;
      float dice = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
      vec3 sum = vec3(0.);
      for (int i = 0; i < LAMPS; i++) {
        if (i >= lamps) break;
        vec3 way = wayOf[i].xyz, o = eye - tipOf[i].xyz;
        float wide = tipOf[i].w, first = colorOf[i].w, reach = first + wayOf[i].w;
        float dv = dot(ray, way), ov = dot(o, way), cc = 1. / (1. + wide * wide);
        // Between the lamp and its reach
        float s = abs(dv) < 1e-4 ? 1e-4 : dv, x = (first - ov) / s, y = (reach - ov) / s;
        float a = max(0., min(x, y)), b = min(end, max(x, y));
        // And inside the cone
        float A = dv * dv - cc, B = dv * ov - cc * dot(ray, o), C = ov * ov - cc * dot(o, o), D = B * B - A * C;
        if (D <= 0.) continue;
        D = sqrt(D);
        float r0 = (-B - D) / A, r1 = (-B + D) / A, lo = min(r0, r1), hi = max(r0, r1);
        if (A < 0.) { a = max(a, lo); b = min(b, hi); }
        else if (dv > 0.) a = max(a, hi);
        else b = min(b, lo);
        if (b <= a) continue;
        float part = (b - a) / 7., got = 0.;
        for (int j = 0; j < 7; j++) {
          vec3 p = eye + ray * (a + (float(j) + dice) * part), q = p - tipOf[i].xyz;
          float along = dot(q, way), r = along * wide;
          vec3 off = q - way * along;
          float in2 = max(0., 1. - dot(off, off) / (r * r)), left = 1. - (along - first) / wayOf[i].w;
          got += in2 * in2 / (r * r + .5) * left * left * haze(p);
        }
        sum += colorOf[i].rgb * got * part * onwards(-dv);
      }
      if (moonlit) {
        float far = min(end, ${MOONLIT}.), part = far / 18., got = 0.;
        for (int j = 0; j < 18; j++) {
          float k = (float(j) + dice) * part;
          vec3 p = eye + ray * k, m = (toMoonMap * vec4(p, 1.)).xyz;
          vec2 e = smoothstep(.5, .42, abs(m.xy - .5));
          got += texture(tMoon, m) * e.x * e.y * exp(-max(0., p.y) * .13) * (1. - k / ${MOONLIT}.) * haze(p * .6);
        }
        sum += moonlight * got * part * onwards(dot(ray, toMoon));
      }
      gl_FragColor = vec4(sum, 1.);
    }`)

  const brightMat = quadMat({ tWorld: seen.tWorld }, `${LINEAR}
    uniform sampler2D tWorld;
    void main() { vec4 s = texture2D(tWorld, at); vec3 c = min(linear(s.rgb), vec3(3.)); float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(.7, 1.15, l), 1.); }`)
  const tap = { tex: { value: null as THREE.Texture | null }, px: { value: new THREE.Vector2() } }
  const downMat = quadMat(tap, `uniform sampler2D tex; uniform vec2 px;
    void main() { gl_FragColor = (texture2D(tex, at) * 4. + texture2D(tex, at + px) + texture2D(tex, at - px) + texture2D(tex, at + vec2(px.x, -px.y)) + texture2D(tex, at + vec2(-px.x, px.y))) / 8.; }`)
  const upMat = quadMat(tap, `uniform sampler2D tex; uniform vec2 px;
    void main() { vec2 h = px * .5; gl_FragColor = (texture2D(tex, at + vec2(px.x, 0.)) + texture2D(tex, at - vec2(px.x, 0.)) + texture2D(tex, at + vec2(0., px.y)) + texture2D(tex, at - vec2(0., px.y))
      + 2. * (texture2D(tex, at + h) + texture2D(tex, at - h) + texture2D(tex, at + vec2(h.x, -h.y)) + texture2D(tex, at + vec2(-h.x, h.y)))) / 12.; }`, { blending: THREE.AdditiveBlending, transparent: true })

  const lastMat = quadMat({ ...seen, tLight: { value: light.texture }, tRays: { value: rays.texture }, tMirror: { value: mirror.texture }, tGlow: { value: glows[0].texture }, px: { value: new THREE.Vector2() }, corners: { value: 1 }, air: { value: 1 }, glow: { value: 1 }, film: { value: 1 }, reflects: { value: 0 }, full: { value: false } }, `${LINEAR}
    uniform sampler2D tWorld, tDepth, tLight, tRays, tMirror, tGlow; uniform vec2 px; uniform float near, far, corners, air, glow, film, reflects; uniform bool full;
    ${DISTANCE}
    void main() {
      vec4 s = texture2D(tWorld, at);
      vec3 c = linear(s.rgb);
      // The half size pictures are grainy (films, made without a graphics card, look at them less closely): averaged here, over what lies at the same distance
      float d = away(texture2D(tDepth, at).r), sum = 0., l = 0.;
      vec3 rays = vec3(0.);
      vec4 back = vec4(0.);
      for (int i = 0; i < ${filming.on ? 4 : 16}; i++) {
        vec2 uv = at + ${filming.on ? '(vec2(float(i % 2), float(i / 2)) * 2. - 1.)' : '(vec2(float(i % 4), float(i / 4)) - 1.5) * 2.'} * px;
        float k = 1e-3 + max(0., 1. - abs(away(texture2D(tDepth, uv).r) - d) / (.03 * d + .05));
        l += texture2D(tLight, uv).r * k; rays += texture2D(tRays, uv).rgb * k; if (reflects > 0. && !full) back += texture2D(tMirror, mix(at, uv, .8)) * k; sum += k;
      }
      l = mix(1., l / sum, corners);
      // Light goes on from one wall to the next, so pale and colored corners stay lighter. What shines by itself stays bright
      vec3 own = min(c, 1.), shade = max(vec3(l), ((l * (2.0404 * own - .3324) + (.6417 - 4.7951 * own)) * l + (2.7552 * own + .6903)) * l);
      c = c * mix(shade, vec3(1.), smoothstep(.45, .95, max(c.r, max(c.g, c.b))));
      back = full && reflects > 0. ? texture2D(tMirror, at) * reflects : back * reflects / sum;
      c = c * (1. - back.a) + back.rgb;
      c += rays / sum * air + texture2D(tGlow, at).rgb * .014 * glow;
      vec3 f = c * 1.02;
      f = clamp(f * (2.51 * f + .03) / (f * (2.43 * f + .59) + .14), 0., 1.);
      c = mix(min(c, 1.), f, .7 * film);
      vec2 q = at - .5;
      c *= 1. - .38 * film * smoothstep(.12, .62, dot(q, q));
      c = pow(c, vec3(1. / 2.2)) + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;
      gl_FragColor = vec4(c, min(s.a, 1.));
    }`)
  return { world, upside, few: new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }), light, rays, mirror, glows, seen, lightMat, mirrorMat, askMat, raysMat, brightMat, downMat, upMat, lastMat, tap, quad: new FullScreenQuad() }
}
let kit: ReturnType<typeof build> | null = null

const size = new THREE.Vector2()
function fitTo(k: NonNullable<typeof kit>, w: number, h: number) {
  if (k.world.width === w && k.world.height === h) return
  k.world.setSize(w, h)
  k.few.setSize(Math.ceil(w / 4), Math.ceil(h / 4))
  for (const t of [k.light, k.rays]) t.setSize(Math.ceil(w / 2), Math.ceil(h / 2))
  k.glows.forEach((g, i) => g.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))))
  for (const m of [k.lightMat, k.mirrorMat, k.raysMat, k.lastMat]) m.uniforms.px.value.set(1 / w, 1 / h)
}

const seenNow = (o: THREE.Object3D | null): boolean => !o || (o.visible && seenNow(o.parent))
const tip = new THREE.Vector3()
const way = new THREE.Vector3()
/** Tells the pass about every lamp there is now. False: there is no light in the air to draw. */
function lightAir(k: NonNullable<typeof kit>, c: THREE.PerspectiveCamera) {
  const u = k.raysMat.uniforms
  let n = 0
  for (const s of shafts) {
    if (n === SHAFTS || !seenNow(s.cone)) continue
    tip.copy(s.tip).applyMatrix4(s.cone.matrixWorld)
    way.copy(s.way).transformDirection(s.cone.matrixWorld)
    const first = s.r / s.wide
    tip.addScaledVector(way, -first)
    u.tipOf.value[n].set(tip.x, tip.y, tip.z, s.wide)
    u.wayOf.value[n].set(way.x, way.y, way.z, s.far)
    // A wide lamp sends out more light than a small one
    const p = s.k * LAMP_AIR * (s.r / 0.14)
    u.colorOf.value[n++].set(s.color.r * p, s.color.g * p, s.color.b * p, first)
  }
  u.lamps.value = n
  const s = moonNow?.shadow
  const map = s?.map?.depthTexture ?? null
  u.moonlit.value = !!map && s!.intensity > 0
  u.tMoon.value = map
  if (map) {
    u.toMoonMap.value.copy(s!.matrix)
    u.toMoon.value.copy(moonNow!.position).sub(moonNow!.target.position).normalize()
    u.moonlight.value.copy(moonNow!.color).multiplyScalar(MOON_AIR * (1 + 3 * sky.mist * sky.sunny))
  }
  u.unproj.value.copy(c.projectionMatrixInverse)
  u.world.value.copy(c.matrixWorld)
  u.eye.value.setFromMatrixPosition(c.matrixWorld)
  // Starts over now and then, or the drift would go in steps after a few hours
  u.t.value = (performance.now() / 1000) % 3600
  return n > 0 || u.moonlit.value
}
/** How much light the haze catches: from the lamps, and from the moon. */
const LAMP_AIR = 1
const MOON_AIR = 0.0018

/** Smooth edges for a drone's video or full HD photo at the levels whose canvas has none. A canvas cannot get them later on. */
function buildEven() {
  const to = new THREE.WebGLRenderTarget(1, 1, { samples: 4, internalFormat: 'RGBA8', resolveDepthBuffer: false })
  // The same encoded colors as on the canvas, as in build()
  to.texture.colorSpace = THREE.SRGBColorSpace
  ;(to as THREE.WebGLRenderTarget & { isXRRenderTarget?: boolean }).isXRRenderTarget = true
  return { to, quad: new FullScreenQuad(quadMat({ tex: { value: to.texture } }, 'uniform sampler2D tex; void main() { gl_FragColor = texture2D(tex, at); }')) }
}
let even: ReturnType<typeof buildEven> | null = null
let jagged: boolean | null = null
function drawEven(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
  const { to, quad } = (even ??= buildEven())
  gl.getDrawingBufferSize(size)
  if (to.width !== size.x || to.height !== size.y) to.setSize(size.x, size.y)
  gl.setRenderTarget(to)
  gl.render(scene, camera)
  gl.setRenderTarget(null)
  quad.render(gl)
}
function closeEven() {
  if (!even) return
  even.to.dispose()
  ;(even.quad.material as THREE.Material).dispose()
  even.quad.dispose()
  even = null
}

/** The camera under the water, or under the ground, that looks up at what is mirrored there. */
const below = new THREE.PerspectiveCamera()
below.matrixAutoUpdate = false
const cut = new THREE.Plane()
const cut4 = new THREE.Vector4()
const corner = new THREE.Vector4()
const gaze = new THREE.Vector3()
/** Draws the world as it is seen in a mirror that lies at the height `level`. Nothing below that is drawn. */
function drawUpside(k: NonNullable<typeof kit>, gl: THREE.WebGLRenderer, scene: THREE.Scene, c: THREE.PerspectiveCamera, level: number) {
  c.matrixWorld.decompose(below.position, below.quaternion, below.scale)
  below.position.y = 2 * level - below.position.y
  below.quaternion.set(-below.quaternion.x, below.quaternion.y, -below.quaternion.z, below.quaternion.w)
  below.updateMatrix()
  below.matrixWorld.copy(below.matrix)
  below.matrixWorldInverse.copy(below.matrixWorld).invert()
  below.layers.mask = c.layers.mask
  below.near = c.near
  below.far = c.far
  below.projectionMatrix.copy(c.projectionMatrix)
  // The near side of what it sees is laid onto the mirror (Lengyel, "Oblique view frustum")
  cut.normal.set(0, 1, 0)
  cut.constant = -(level + 0.012)
  cut.applyMatrix4(below.matrixWorldInverse)
  cut4.set(cut.normal.x, cut.normal.y, cut.normal.z, cut.constant)
  const p = below.projectionMatrix.elements
  corner.set((Math.sign(cut4.x) + p[8]) / p[0], (Math.sign(cut4.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14])
  cut4.multiplyScalar(2 / cut4.dot(corner))
  p[2] = cut4.x
  p[6] = cut4.y
  p[10] = cut4.z + 1
  p[14] = cut4.w
  below.projectionMatrixInverse.copy(below.projectionMatrix).invert()
  k.mirrorMat.uniforms.upside.value.multiplyMatrices(below.projectionMatrix, below.matrixWorldInverse)
  k.mirrorMat.uniforms.level.value = level
  gl.setRenderTarget(k.upside)
  // Everything is where it was a moment ago
  const auto = scene.matrixWorldAutoUpdate
  scene.matrixWorldAutoUpdate = false
  inMirror.on = true
  asOthers(() => gl.render(scene, below))
  inMirror.on = false
  scene.matrixWorldAutoUpdate = auto
}
/** The height of the water in view: the river's from its banks, else the ground's a few steps ahead. */
function levelOf(c: THREE.PerspectiveCamera) {
  const { x, y, z } = c.position
  if (x > RIVER.x0 - 15 && x < RIVER.x1 + 15 && z > RIVER.z0 - 15 && z < RIVER.z1 + 15 && y > WATER && hill(x, z) < WATER + 7) return WATER
  c.getWorldDirection(gaze)
  // Where the middle of the lower half looks, not too far off
  const ahead = Math.min(9, Math.max(1.5, (y - hill(x, z)) * 1.6))
  const flat = Math.hypot(gaze.x, gaze.z) || 1
  return Math.min(y - 0.05, hill(x + (gaze.x / flat) * ahead, z + (gaze.z / flat) * ahead))
}
/** Whether water was in view when last asked. The answer comes a frame or two later. */
const wet = { query: null as WebGLQuery | null, asked: false, seen: false }
function askWater(k: NonNullable<typeof kit>, gl: THREE.WebGLRenderer, pass: (m: THREE.Material, to: THREE.WebGLRenderTarget | null) => void) {
  const ctx = gl.getContext() as WebGL2RenderingContext
  if (wet.asked) {
    if (!ctx.getQueryParameter(wet.query!, ctx.QUERY_RESULT_AVAILABLE)) return
    wet.seen = !!ctx.getQueryParameter(wet.query!, ctx.QUERY_RESULT)
    wet.asked = false
  }
  wet.query ??= ctx.createQuery()
  if (!wet.query) return void (wet.seen = true)
  ctx.beginQuery(ctx.ANY_SAMPLES_PASSED, wet.query)
  pass(k.askMat, k.few)
  ctx.endQuery(ctx.ANY_SAMPLES_PASSED)
  wet.asked = true
}

let odd = false
/** Draws your own view onto the canvas, finished if the level asks for it, and with a soft background in portrait mode. `shot` is a photo, `fine` one of a drone's pictures, which gets smooth edges at every level. */
export function drawView(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, shot = false, fine = false) {
  const soft = portraitOn()
  if (!lensWanted()) closeLens()
  if (!fine && !get().droneRec) closeEven()
  if (!real()) {
    if (!soft) return fine && (jagged ??= !gl.getContextAttributes()?.antialias) ? drawEven(gl, scene, camera) : gl.render(scene, camera)
    const to = openLens(gl, true)
    gl.setRenderTarget(to)
    gl.render(scene, camera)
    return throughLens(gl, camera as THREE.PerspectiveCamera, to.texture, to.depthTexture!, shot)
  }
  const k = (kit ??= build())
  gl.getDrawingBufferSize(size)
  fitTo(k, size.x, size.y)
  const pass = (m: THREE.Material, to: THREE.WebGLRenderTarget | null) => {
    k.quad.material = m
    gl.setRenderTarget(to)
    k.quad.render(gl)
  }
  bumps.value = get().scene.bumps / 100
  creep.value = get().scene.creep / 100
  // In a film, where each takes long, one lasts for two pictures
  gl.shadowMap.needsUpdate = !filming.on || (odd = !odd)
  gl.setRenderTarget(k.world)
  // The painted cones stay out of this picture only
  const cones = [...shafts].filter((s) => s.cone.visible)
  for (const s of cones) s.cone.visible = false
  gl.render(scene, camera)

  const c = camera as THREE.PerspectiveCamera
  k.seen.near.value = c.near
  k.seen.far.value = c.far
  const like = get().scene
  const how = MIRRORS[like.mirrors] ?? MIRRORS.high
  // Films do without: each picture would take them too long
  const reflects = filming.on ? 0 : like.reflect / 100
  const upside = reflects > 0 && how.upside > 0 && wet.seen && c.position.y > WATER + 0.1
  if (upside) {
    const [w, h] = [Math.ceil(size.x * how.upside), Math.ceil(size.y * how.upside)]
    if (k.upside.width !== w || k.upside.height !== h) k.upside.setSize(w, h)
    drawUpside(k, gl, scene, c, levelOf(c))
  }
  for (const s of cones) s.cone.visible = true
  const u = k.lightMat.uniforms
  u.proj.value.copy(c.projectionMatrix)
  u.unproj.value.copy(c.projectionMatrixInverse)
  const last = k.lastMat.uniforms
  last.corners.value = like.corners / 100
  // By day everything white would shine
  last.glow.value = (like.glow / 100) * (1 - 0.75 * sky.day)
  last.film.value = like.film / 100
  // What is turned off costs nothing
  if (like.corners) pass(k.lightMat, k.light)
  last.reflects.value = reflects
  if (reflects) {
    const [w, h] = how.full ? [size.x, size.y] : [Math.ceil(size.x / 2), Math.ceil(size.y / 2)]
    if (k.mirror.width !== w || k.mirror.height !== h) k.mirror.setSize(w, h)
    const m = k.mirrorMat.uniforms
    m.world.value.copy(c.matrixWorld)
    m.dry.value = c.position.y < WATER + 0.1
    m.t.value = (performance.now() / 1000) % 3600
    const f = sky.color.fog
    m.sky.value.setRGB(f.x ** 2.2, f.y ** 2.2, f.z ** 2.2).multiplyScalar(0.9)
    m.full.value = last.full.value = how.full
    m.steps.value = how.steps
    m.grow.value = how.grow
    m.has.value = upside
    if (how.upside) askWater(k, gl, pass)
    pass(k.mirrorMat, k.mirror)
  }
  last.air.value = like.rays && lightAir(k, c) ? like.rays / 100 : 0
  if (last.air.value) pass(k.raysMat, k.rays)

  if (like.glow) {
    pass(k.brightMat, k.glows[0])
    const from = (t: THREE.WebGLRenderTarget) => {
      k.tap.tex.value = t.texture
      k.tap.px.value.set(1 / t.width, 1 / t.height)
    }
    for (let i = 1; i < GLOWS; i++) { from(k.glows[i - 1]); pass(k.downMat, k.glows[i]) }
    // The way back up adds each size to the next, so they must not be wiped first
    const wipe = gl.autoClear
    gl.autoClear = false
    for (let i = GLOWS - 1; i > 0; i--) { from(k.glows[i]); pass(k.upMat, k.glows[i - 1]) }
    gl.autoClear = wipe
  }
  const to = soft ? openLens(gl, false) : null
  pass(k.lastMat, to)
  if (to) throughLens(gl, c, to.texture, k.world.depthTexture!, shot)
}

const MARK_MS = 700
/** Turns shadows on, and has everything solid throw one. New things join within a second. */
export function RealShadows() {
  const { gl, scene } = useThree()
  useEffect(() => {
    gl.shadowMap.enabled = true
    gl.shadowMap.type = THREE.PCFShadowMap
    // Once a frame, for your own view. The stage cam uses the same ones
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
    return () => {
      gl.shadowMap.enabled = false
      if (!kit) return
      // Some hundred megabytes on a big screen
      for (const t of [kit.world, kit.upside, kit.few, kit.light, kit.rays, kit.mirror, ...kit.glows]) t.dispose()
      kit.world.depthTexture?.dispose()
      for (const m of [kit.lightMat, kit.mirrorMat, kit.askMat, kit.raysMat, kit.brightMat, kit.downMat, kit.upMat, kit.lastMat]) m.dispose()
      kit.quad.dispose()
      kit = null
    }
  }, [gl])
  useEffect(() => {
    const mark = () => scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh || Array.isArray(m.material)) return
      const lit = m.material.type === 'MeshLambertMaterial' || m.material.type === 'MeshStandardMaterial'
      m.receiveShadow = lit
      m.castShadow = lit && !m.material.transparent
      if (m.material === jointMat) m.customDepthMaterial = jointDepth
      else if (m.material === bodyMat) m.customDepthMaterial = bodyDepth
    })
    mark()
    const t = setInterval(mark, MARK_MS)
    return () => clearInterval(t)
  }, [scene])
  return null
}

/** Half the width of the ground that has shadows, in metres. */
const AROUND = 36
/** The drone sees more of it from high up, so there it grows with the height, a step at a time, and gets coarser. */
const widths = [1, 1.7, 2.8]
let wide = 1
const MAP = filming.on ? 2048 : 4096
const spot = new THREE.Vector3()
const ahead = new THREE.Vector3()
const side = new THREE.Vector3()
const over = new THREE.Vector3()
let moonNow: THREE.DirectionalLight | null = null
/** Lets the shadows of the moon, or by day the sun, follow the camera. `from` is the way to it, one metre long. */
export function aimMoon(moon: THREE.DirectionalLight, camera: THREE.Camera, from: THREE.Vector3, on: boolean) {
  moonNow = moon
  const s = moon.shadow
  if (s.mapSize.x !== MAP) {
    s.mapSize.set(MAP, MAP)
    s.bias = -0.0004
    s.normalBias = 0.03
  }
  const up = farSight() ? camera.position.y - hill(camera.position.x, camera.position.z) : 0
  // Coming back down takes a little more than going up did, so it does not flicker between two
  const is = widths.indexOf(wide)
  const k = widths[up > (is > 1 ? 40 : 48) ? 2 : up > (is > 0 ? 16 : 20) ? 1 : 0]
  const around = AROUND * k
  if (k !== wide || s.camera.right !== around) {
    wide = k
    Object.assign(s.camera, { left: -around, right: around, top: around, bottom: -around, near: 1, far: 220 * k })
    s.camera.updateProjectionMatrix()
  }
  // Tells the soft edges how wide the map is, see realShade.ts
  s.radius = MAP_WIDE / (around * 2)
  s.intensity = on ? get().scene.shadows / 100 : 0
  camera.getWorldDirection(ahead).setY(0).normalize()
  spot.copy(camera.position).addScaledVector(ahead, around * 0.6)
  // In whole steps of the map, or the edges of the shadows would crawl as you walk
  side.set(0, 1, 0).cross(from).normalize()
  over.copy(from).cross(side)
  const step = (around * 2) / MAP
  const a = spot.dot(side), b = spot.dot(over)
  spot.addScaledVector(side, Math.round(a / step) * step - a).addScaledVector(over, Math.round(b / step) * step - b)
  moon.target.position.copy(spot)
  moon.target.updateMatrixWorld()
  moon.position.copy(spot).addScaledVector(from, 110 * k)
}

/** Says so, once, when this is too much for the device. The level was picked by hand, so it stays. */
export function useTooSlow(tell: () => void) {
  useEffect(() => { Object.assign(slow, { n: 0, ms: 0, bad: 0, told: false }) }, [])
  useFrame((_, dt) => {
    if (slow.told || !real() || dt > 0.5) return
    slow.ms += dt * 1000
    slow.n++
    if (slow.ms < 8000) return
    if ((slow.n * 1000) / slow.ms < 24 && ++slow.bad >= 2) { slow.told = true; tell() }
    else if ((slow.n * 1000) / slow.ms >= 24) slow.bad = 0
    slow.n = slow.ms = 0
  })
}
const slow = { n: 0, ms: 0, bad: 0, told: false }
