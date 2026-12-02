'use client'

import { useTexture } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import {
  COVER_ASPECT,
  COVER_GAP,
  COVER_RADIUS,
  COVERS,
  EDGE_PAD,
  PER_ROW,
  ROW_GAP,
  ROWS,
} from '@/lib/covers'

// How the effect behaves.
const IDLE_BEFORE_RELEASE = 1800 // ms without mouse movement before covers return to rows
const ASSEMBLE_SECONDS = 1.4
const RELEASE_SECONDS = 1.8
const GLOBE_SIZE = 0.34 // globe radius as a share of the smaller screen side
const GRID_COLOR = '#a3a8b0' // grey floor grid lines on the white page
const GRID_OPACITY = 0.8
const SKYLINE_COLOR = '#b7bbc2' // flat grey city silhouette behind the globe
const SKYLINE_OPACITY = 0.55
const GLOBE_SPIN = 0.25 // radians per second while assembled

const ROUNDED_BOX = /* glsl */ `
  float roundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }
`

// Every cover is a subdivided plane drawn in screen pixels. uGather blends
// each vertex from its flat spot in the row to its cell on the globe. A cell
// is a latitude/longitude patch (u runs along longitude, v along latitude),
// and the cells partition the whole sphere, so the assembled globe has no
// gaps. Covers lift toward the viewer mid-flight.
const COVER_VERTEX = /* glsl */ `
  uniform vec3 uRowPos;
  uniform vec2 uSize;
  uniform float uLon;
  uniform float uLonWidth;
  uniform vec2 uLat;
  uniform float uGather;
  uniform vec3 uGlobeCenter;
  uniform float uGlobeRadius;
  uniform mat3 uGlobeRot;
  uniform float uLift;
  varying vec2 vUv;
  varying vec3 vNormal;

  void main() {
    vUv = uv;
    vec3 flatPos = uRowPos + vec3((uv.x - 0.5) * uSize.x, (uv.y - 0.5) * uSize.y, 0.0);
    float lon = uLon + (uv.x - 0.5) * uLonWidth;
    float lat = mix(uLat.x, uLat.y, uv.y);
    vec3 local = vec3(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon));
    vec3 dir = uGlobeRot * local;
    vec3 globePos = uGlobeCenter + dir * uGlobeRadius;
    vec3 pos = mix(flatPos, globePos, uGather);
    pos.z += sin(uGather * 3.14159265) * uLift;
    vNormal = normalize(mix(vec3(0.0, 0.0, 1.0), dir, uGather));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`

const COVER_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uGather;
  uniform vec2 uSize;
  uniform float uCorner;
  varying vec2 vUv;
  varying vec3 vNormal;
  ${ROUNDED_BOX}

  void main() {
    // Rounded corners while the cover sits in its row.
    float d = roundedBox((vUv - 0.5) * uSize, uSize * 0.5, uCorner * (1.0 - uGather));
    if (d > 0.0) discard;

    // While covers are still flying in, the inside of the far half can show.
    // Mirror it so it reads the right way round, and shade it darker so the
    // far side sits back.
    bool inside = !gl_FrontFacing;
    vec4 tex = texture2D(uMap, inside ? vec2(1.0 - vUv.x, vUv.y) : vUv);
    vec3 n = normalize(vNormal) * (inside ? -1.0 : 1.0);
    vec3 L = normalize(vec3(-0.45, 0.6, 0.75));
    vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
    float diffuse = max(dot(n, L), 0.0);
    float spec = pow(max(dot(n, H), 0.0), 40.0);
    vec3 lit = tex.rgb * (0.5 + 0.6 * diffuse) + spec * 0.22;
    if (inside) lit = tex.rgb * 0.62;
    // Flat covers in the rows show their exact image colours.
    vec3 col = mix(tex.rgb, lit, uGather);
    gl_FragColor = vec4(col, 1.0);
  }
`

const PLAIN_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

// Soft drop shadow under a cover in its row; fades out as it flies off.
const COVER_SHADOW_FRAGMENT = /* glsl */ `
  uniform vec2 uQuad;
  uniform vec2 uSize;
  uniform float uOpacity;
  varying vec2 vUv;
  ${ROUNDED_BOX}

  void main() {
    vec2 p = (vUv - 0.5) * uQuad;
    float d = roundedBox(p - vec2(0.0, -12.0), uSize * 0.5 - vec2(4.0, 6.0), 10.0);
    float a = 1.0 - smoothstep(-18.0, 18.0, d);
    gl_FragColor = vec4(0.0, 0.0, 0.0, a * 0.32 * uOpacity);
  }
`

// Perspective floor grid the globe stands on. The eye sits at the height of
// the globe's centre, so the horizon runs through the middle of the screen
// and the floor point under the globe lands at the globe's lowest edge. Each
// pixel below the horizon is traced to the floor; the grid there turns like a
// turntable around the point under the globe (uAngle). The horizon dips a
// little toward the sides, distant cells blend into an even grey, and the
// lines fade into the white sky at the horizon. Lines stay about 1px wide.
const GRID_FRAGMENT = /* glsl */ `
  uniform vec2 uRes;
  uniform float uEye;
  uniform float uCell;
  uniform float uAngle;
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * uRes;
    float s = p.x / (uRes.x * 0.5);
    float below = -p.y - uRes.y * 0.035 * s * s;
    if (below <= 0.5) discard;

    float focal = uRes.x;
    float depth = uEye * focal / below;
    vec2 floorPos = vec2(p.x * uEye / below, depth - focal);
    float c = cos(uAngle);
    float sn = sin(uAngle);
    floorPos = mat2(c, -sn, sn, c) * floorPos;

    vec2 g = floorPos / uCell;
    vec2 w = fwidth(g);
    vec2 d = abs(fract(g - 0.5) - 0.5) / max(w, vec2(1e-4));
    float line = 1.0 - min(min(d.x, d.y), 1.0);
    float dense = smoothstep(0.15, 0.6, max(w.x, w.y));
    float even = clamp((w.x + w.y) * 1.2, 0.0, 1.0) * 0.22;
    float a = mix(line, even, dense);
    a *= smoothstep(0.0, uRes.y * 0.14, below);
    gl_FragColor = vec4(uColor, a * uOpacity);
  }
`

// Flat city silhouette sitting at the horizon behind the globe. Unlike the
// floor grid, it stays put on screen (it doesn't turn with the globe). A
// cheap hash gives each column its own building height, so the roofline
// never repeats on an obvious cycle; one taller building with a thin spire
// breaks up the skyline near the left edge.
const SKYLINE_FRAGMENT = /* glsl */ `
  uniform vec2 uRes;
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;

  float hash(float n) {
    return fract(sin(n) * 43758.5453123);
  }

  void main() {
    vec2 p = (vUv - 0.5) * uRes;
    if (p.y < 0.0) discard;

    float unit = uRes.y * 0.07;
    float idx = floor(p.x / unit);
    float h = (1.1 + hash(idx * 12.9898) * 3.4) * unit;
    float aa = max(fwidth(p.y), 0.5);
    float a = 1.0 - smoothstep(-aa, aa, p.y - h);

    // One tall spire-topped tower near the left edge.
    float spireX = -uRes.x * 0.42;
    float spireHalfW = unit * 0.16;
    float spireH = unit * 8.0;
    float dSpire = abs(p.x - spireX);
    float spireMask = step(dSpire, spireHalfW) * (1.0 - smoothstep(-aa, aa, p.y - spireH));
    a = max(a, spireMask);

    gl_FragColor = vec4(uColor, a * uOpacity);
  }
`

// Round, soft-edged spot: used for the globe's glow and its floor shadow.
const SPOT_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uInner;
  varying vec2 vUv;

  void main() {
    float r = length(vUv - 0.5) * 2.0;
    float a = 1.0 - smoothstep(uInner, 1.0, r);
    gl_FragColor = vec4(uColor, a * uOpacity);
  }
`

type Slot = { row: number; index: number; texture: number }

function smooth(t: number) {
  const c = THREE.MathUtils.clamp(t, 0, 1)
  return c * c * (3 - 2 * c)
}

// A cover's cell on the globe: a latitude/longitude patch. Together the cells
// cover the sphere edge to edge; the top and bottom bands run to the poles.
type Tile = {
  lon: number // longitude of the cover's centre line
  lonWidth: number // longitude the cover spans
  latFrom: number // latitude at the cover's bottom edge
  latTo: number // latitude at the cover's top edge
}

const MIN_CAP_COVERS = 5

// Covers per band in proportion to `weights`, rounded so they add up to
// `total` (largest remainder), with at least `min` per band.
function share(total: number, weights: number[], min: number) {
  const sum = weights.reduce((a, b) => a + b, 0)
  const exact = weights.map((w) => (w / sum) * total)
  const counts = exact.map((e) => Math.max(min, Math.floor(e)))
  let left = total - counts.reduce((a, b) => a + b, 0)
  const byRemainder = exact
    .map((e, j) => ({ j, r: e - Math.floor(e) }))
    .sort((a, b) => b.r - a.r)
  for (let k = 0; left > 0; k = (k + 1) % weights.length, left--) counts[byRemainder[k].j]++
  for (let k = 0, guard = 0; left < 0 && guard < 1000; k = (k + 1) % weights.length, guard++) {
    const j = byRemainder[weights.length - 1 - k].j
    if (counts[j] > min) {
      counts[j]--
      left++
    }
  }
  return counts
}

// Spreads `total` covers over the whole sphere in equal-height latitude
// bands from pole to pole. Returned north to south, west to east.
function globeTiles(total: number) {
  const tileArea = (4 * Math.PI) / total
  const idealH = Math.sqrt(tileArea / COVER_ASPECT)
  const bandCount = Math.max(4, Math.round(Math.PI / idealH))
  const bandH = Math.PI / bandCount
  // Each band's top and bottom latitude, north to south.
  const edges = Array.from({ length: bandCount }, (_, j) => ({
    top: Math.PI / 2 - j * bandH,
    bottom: Math.PI / 2 - (j + 1) * bandH,
  }))
  const area = edges.map((e) => Math.sin(e.top) - Math.sin(e.bottom))

  // Caps get a few more covers than their area alone would give, so the
  // covers converging on the pole are not stretched too wide.
  const capShare = (area[0] / area.reduce((a, b) => a + b, 0)) * total
  const capCount = Math.max(MIN_CAP_COVERS, Math.round(capShare * 1.5))
  const middle = share(total - capCount * 2, area.slice(1, -1), 3)
  const counts = [capCount, ...middle, capCount]

  const tiles: Tile[] = []
  edges.forEach((edge, j) => {
    const n = counts[j]
    for (let i = 0; i < n; i++) {
      tiles.push({
        // Alternate bands are offset half a step, like bricks.
        lon: ((i + (j % 2) * 0.5) / n) * Math.PI * 2,
        // Each cover fills its whole cell, so neighbours touch with no gap.
        lonWidth: (Math.PI * 2) / n,
        latFrom: edge.bottom,
        latTo: edge.top,
      })
    }
  })
  return { tiles }
}

function useLayout() {
  const { width, height } = useThree((s) => s.size)
  return useMemo(() => {
    const coverH = Math.max(
      40,
      (height - EDGE_PAD * 2 - ROW_GAP * (ROWS.length - 1)) / ROWS.length,
    )
    const coverW = coverH * COVER_ASPECT
    const spacing = coverW + COVER_GAP
    // Enough covers per row that the wrap-around always happens off screen.
    const count = Math.max(PER_ROW, Math.ceil((width + spacing * 3) / spacing))
    const trackLength = count * spacing
    const rowY = ROWS.map((_, r) => height / 2 - EDGE_PAD - coverH / 2 - r * (coverH + ROW_GAP))
    const globeRadius = Math.min(width, height) * GLOBE_SIZE
    return {
      width,
      height,
      coverW,
      coverH,
      spacing,
      count,
      trackLength,
      rowY,
      globeRadius,
      // Slots are row by row, so rows top to bottom fill the globe north to south.
      ...globeTiles(count * ROWS.length),
    }
  }, [width, height])
}

function CoverGlobe({ onReady }: { onReady: () => void }) {
  const textures = useTexture(COVERS)
  const gl = useThree((s) => s.gl)
  const layout = useLayout()

  useEffect(() => {
    for (const t of textures) {
      // Pass image colours through untouched (Canvas is flat + linear).
      t.colorSpace = THREE.NoColorSpace
      t.anisotropy = Math.min(4, gl.capabilities.getMaxAnisotropy())
      t.needsUpdate = true
    }
  }, [textures, gl])

  const coverGeometry = useMemo(() => new THREE.PlaneGeometry(1, 1, 24, 24), [])
  const quadGeometry = useMemo(() => new THREE.PlaneGeometry(1, 1), [])

  // Uniforms every cover shares, updated once per frame.
  const globe = useMemo(
    () => ({
      uGlobeCenter: { value: new THREE.Vector3() },
      uGlobeRadius: { value: 1 },
      uGlobeRot: { value: new THREE.Matrix3() },
      uLift: { value: 0 },
    }),
    [],
  )

  const slots = useMemo<Slot[]>(() => {
    const list: Slot[] = []
    ROWS.forEach((row, r) => {
      for (let i = 0; i < layout.count; i++) {
        list.push({ row: r, index: i, texture: (row.offset + i) % COVERS.length })
      }
    })
    return list
  }, [layout.count])

  const coverMaterials = useMemo(
    () =>
      slots.map((slot, k) => {
        // Slot k (row by row) takes globe tile k (north to south).
        const tile = layout.tiles[k]
        return new THREE.ShaderMaterial({
          vertexShader: COVER_VERTEX,
          fragmentShader: COVER_FRAGMENT,
          // Both faces are drawn so the inside of the far half shows while
          // covers are still flying in.
          side: THREE.DoubleSide,
          uniforms: {
            ...globe,
            uMap: { value: textures[slot.texture] },
            uRowPos: { value: new THREE.Vector3() },
            uSize: { value: new THREE.Vector2(1, 1) },
            uLon: { value: tile.lon },
            uLonWidth: { value: tile.lonWidth },
            uLat: { value: new THREE.Vector2(tile.latFrom, tile.latTo) },
            uGather: { value: 0 },
            uCorner: { value: COVER_RADIUS },
          },
        })
      }),
    [slots, textures, globe, layout.tiles],
  )

  const shadowMaterials = useMemo(
    () =>
      slots.map(
        () =>
          new THREE.ShaderMaterial({
            vertexShader: PLAIN_VERTEX,
            fragmentShader: COVER_SHADOW_FRAGMENT,
            transparent: true,
            depthWrite: false,
            uniforms: {
              uQuad: { value: new THREE.Vector2(1, 1) },
              uSize: { value: new THREE.Vector2(1, 1) },
              uOpacity: { value: 1 },
            },
          }),
      ),
    [slots],
  )

  const gridMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: PLAIN_VERTEX,
        fragmentShader: GRID_FRAGMENT,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uRes: { value: new THREE.Vector2(1, 1) },
          uEye: { value: 1 },
          uCell: { value: 60 },
          uAngle: { value: 0 },
          uColor: { value: new THREE.Color(GRID_COLOR) },
          uOpacity: { value: 0 },
        },
      }),
    [],
  )
  const skylineMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: PLAIN_VERTEX,
        fragmentShader: SKYLINE_FRAGMENT,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uRes: { value: new THREE.Vector2(1, 1) },
          uColor: { value: new THREE.Color(SKYLINE_COLOR) },
          uOpacity: { value: 0 },
        },
      }),
    [],
  )
  const glowMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: PLAIN_VERTEX,
        fragmentShader: SPOT_FRAGMENT,
        transparent: true,
        depthWrite: false,
        uniforms: {
          // Neutral grey haze around the globe, like soft room light.
          uColor: { value: new THREE.Color('#8a8f98') },
          uOpacity: { value: 0 },
          uInner: { value: 0.5 },
        },
      }),
    [],
  )
  // Two floor shadows ground the globe: a soft, wide one spreading out on
  // the floor, and a tight, dark one where the globe touches it.
  const floorShadowMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: PLAIN_VERTEX,
        fragmentShader: SPOT_FRAGMENT,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uColor: { value: new THREE.Color('#000000') },
          uOpacity: { value: 0 },
          uInner: { value: 0.0 },
        },
      }),
    [],
  )
  const contactShadowMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: PLAIN_VERTEX,
        fragmentShader: SPOT_FRAGMENT,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uColor: { value: new THREE.Color('#000000') },
          uOpacity: { value: 0 },
          uInner: { value: 0.3 },
        },
      }),
    [],
  )
  useEffect(
    () => () => {
      coverMaterials.forEach((m) => m.dispose())
      shadowMaterials.forEach((m) => m.dispose())
    },
    [coverMaterials, shadowMaterials],
  )

  const covers = useRef<(THREE.Mesh | null)[]>([])
  const shadows = useRef<(THREE.Mesh | null)[]>([])
  const grid = useRef<THREE.Mesh>(null)
  const skyline = useRef<THREE.Mesh>(null)
  const glow = useRef<THREE.Mesh>(null)
  const floorShadow = useRef<THREE.Mesh>(null)
  const contactShadow = useRef<THREE.Mesh>(null)

  const rowOffsets = useRef(ROWS.map(() => 0))
  const gather = useRef(0) // 0 = all covers in rows, 1 = globe assembled
  const spin = useRef(0)
  const tilt = useRef(new THREE.Vector2())
  const pointer = useRef({ x: 0, y: 0, active: false, lastMove: -Infinity })
  const reducedMotion = useRef(false)
  const announced = useRef(false)
  const assembled = useRef(false)
  const euler = useMemo(() => new THREE.Euler(), [])
  const rotation = useMemo(() => new THREE.Matrix4(), [])
  const spinMatrix = useMemo(() => new THREE.Matrix4(), [])

  // Track the pointer on the window: the logo and button sit above the canvas.
  useEffect(() => {
    reducedMotion.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const move = (e: PointerEvent) => {
      const rect = gl.domElement.getBoundingClientRect()
      const p = pointer.current
      p.x = e.clientX - rect.left - rect.width / 2
      p.y = rect.height / 2 - (e.clientY - rect.top)
      p.active = true
      p.lastMove = performance.now()
    }
    const leave = () => {
      pointer.current.active = false
    }
    const up = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') leave()
    }
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerdown', move, { passive: true })
    window.addEventListener('pointerup', up, { passive: true })
    window.addEventListener('pointercancel', leave, { passive: true })
    window.addEventListener('blur', leave)
    document.documentElement.addEventListener('mouseleave', leave)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerdown', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', leave)
      window.removeEventListener('blur', leave)
      document.documentElement.removeEventListener('mouseleave', leave)
      delete document.documentElement.dataset.globe
    }
  }, [gl])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const { width, height, coverW, coverH, spacing, trackLength: L, rowY, globeRadius: R } = layout
    const motion = reducedMotion.current ? 0 : 1
    const p = pointer.current

    // Gather while the mouse is moving or resting on the globe; release
    // the covers back to their rows after a short idle.
    const onGlobe = p.active && Math.hypot(p.x, p.y) < R * 1.1
    const moving = p.active && performance.now() - p.lastMove < IDLE_BEFORE_RELEASE
    const target = moving || onGlobe ? 1 : 0
    const rate = target > gather.current ? 1 / ASSEMBLE_SECONDS : 1 / RELEASE_SECONDS
    gather.current = THREE.MathUtils.clamp(
      gather.current + Math.sign(target - gather.current) * rate * dt,
      0,
      1,
    )
    const G = gather.current
    // Tell the page when the globe has fully formed, so the logo card and
    // button appear only then (<html data-globe="assembled">).
    if ((G >= 1) !== assembled.current) {
      assembled.current = G >= 1
      document.documentElement.dataset.globe = assembled.current ? 'assembled' : 'forming'
    }
    spin.current = G === 0 ? 0 : spin.current + dt * GLOBE_SPIN * G * motion

    // The globe spins on its axis, sits tipped slightly toward the viewer so
    // the top shows, and turns a little to follow the pointer.
    const ease = 1 - Math.exp(-dt * 4)
    const tx = p.active ? THREE.MathUtils.clamp(p.y / (height / 2), -1, 1) * 0.2 : 0
    const ty = p.active ? THREE.MathUtils.clamp(p.x / (width / 2), -1, 1) * 0.45 : 0
    tilt.current.x += (tx - tilt.current.x) * ease
    tilt.current.y += (ty - tilt.current.y) * ease
    euler.set((0.15 + tilt.current.x) * G, tilt.current.y * G, 0)
    rotation.makeRotationFromEuler(euler)
    rotation.multiply(spinMatrix.makeRotationY(spin.current))
    globe.uGlobeRot.value.setFromMatrix4(rotation)
    globe.uGlobeCenter.value.set(0, 0, 0)
    globe.uGlobeRadius.value = R
    globe.uLift.value = R * 0.55

    ROWS.forEach((row, r) => {
      const speed = (PER_ROW * spacing) / row.duration
      rowOffsets.current[r] += (row.direction === 'left' ? -1 : 1) * speed * dt * motion
    })

    const quadW = coverW + 120
    const quadH = coverH + 120

    for (let k = 0; k < slots.length; k++) {
      const mesh = covers.current[k]
      const shadow = shadows.current[k]
      if (!mesh || !shadow) continue
      const { row, index } = slots[k]

      const along = index * spacing + rowOffsets.current[row]
      const x = ((((along + L / 2) % L) + L) % L) - L / 2
      const y = rowY[row]

      // Covers near the middle arrive first and leave last.
      const order = Math.min(1, Math.hypot(x / (width / 2), y / (height / 2)) / 1.6)
      const g = smooth((G - order * 0.45) / 0.55)

      const u = (mesh as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>).material.uniforms
      u.uRowPos.value.set(x, y, 0)
      u.uSize.value.set(coverW, coverH)
      u.uGather.value = g

      const s = (shadow as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>).material.uniforms
      s.uQuad.value.set(quadW, quadH)
      s.uSize.value.set(coverW, coverH)
      // The row shadow stays put, so fade it out as soon as the cover lifts off.
      s.uOpacity.value = 1 - smooth(g / 0.15)
      shadow.position.set(x, y, -R - 20)
      shadow.scale.set(quadW, quadH, 1)
      shadow.visible = g < 0.15
    }

    const grown = smooth((G - 0.15) / 0.6)
    // The floor grid fades in under the globe as it forms and turns with it,
    // like a turntable.
    if (grid.current) {
      grid.current.visible = grown > 0.001
      grid.current.scale.set(width, height, 1)
      grid.current.position.set(0, 0, -R - 40)
      const g = (grid.current.material as THREE.ShaderMaterial).uniforms
      g.uRes.value.set(width, height)
      g.uEye.value = R
      g.uCell.value = R * 0.35
      g.uAngle.value = spin.current
      g.uOpacity.value = GRID_OPACITY * grown
    }
    // The skyline sits just behind the floor grid and fades in with it, but
    // (unlike the grid) stays fixed on screen rather than turning with the
    // globe.
    if (skyline.current) {
      skyline.current.visible = grown > 0.001
      skyline.current.scale.set(width, height, 1)
      skyline.current.position.set(0, 0, -R - 42)
      const s = (skyline.current.material as THREE.ShaderMaterial).uniforms
      s.uRes.value.set(width, height)
      s.uOpacity.value = SKYLINE_OPACITY * grown
    }
    if (glow.current) {
      glow.current.scale.set(R * 2.9, R * 2.9, 1)
      // Furthest back, so the floor shadows draw over it.
      glow.current.position.set(0, 0, -R - 25)
      ;(glow.current.material as THREE.ShaderMaterial).uniforms.uOpacity.value = 0.25 * grown
    }
    // The floor is seen from slightly above, so shadows are flat ellipses
    // centred just above the globe's lowest point: the globe hides their
    // back half and the front half shows below it, as if it rests on the floor.
    if (floorShadow.current) {
      floorShadow.current.scale.set(R * 2.6, R * 0.6, 1)
      floorShadow.current.position.set(0, -R * 1.0, -R - 15)
      ;(floorShadow.current.material as THREE.ShaderMaterial).uniforms.uOpacity.value = 0.28 * grown
    }
    if (contactShadow.current) {
      contactShadow.current.scale.set(R * 1.25, R * 0.2, 1)
      contactShadow.current.position.set(0, -R * 0.99, -R - 12)
      ;(contactShadow.current.material as THREE.ShaderMaterial).uniforms.uOpacity.value = 0.6 * grown
    }

    if (!announced.current) {
      announced.current = true
      onReady()
    }
  })

  return (
    <>
      <mesh ref={grid} geometry={quadGeometry} material={gridMaterial} frustumCulled={false} visible={false} />
      <mesh
        ref={skyline}
        geometry={quadGeometry}
        material={skylineMaterial}
        frustumCulled={false}
        visible={false}
      />
      <mesh ref={glow} geometry={quadGeometry} material={glowMaterial} frustumCulled={false} />
      <mesh
        ref={floorShadow}
        geometry={quadGeometry}
        material={floorShadowMaterial}
        frustumCulled={false}
      />
      <mesh
        ref={contactShadow}
        geometry={quadGeometry}
        material={contactShadowMaterial}
        frustumCulled={false}
      />
      {slots.map((slot, k) => (
        <group key={`${slot.row}-${slot.index}-${layout.count}`}>
          <mesh
            ref={(el) => {
              shadows.current[k] = el
            }}
            geometry={quadGeometry}
            material={shadowMaterials[k]}
            frustumCulled={false}
          />
          <mesh
            ref={(el) => {
              covers.current[k] = el
            }}
            geometry={coverGeometry}
            material={coverMaterials[k]}
            frustumCulled={false}
          />
        </group>
      ))}
    </>
  )
}

export default function CoverGlobes({ onReady }: { onReady: () => void }) {
  return (
    <Canvas
      orthographic
      camera={{ position: [0, 0, 2000], zoom: 1, near: 1, far: 4000 }}
      dpr={[1, 2]}
      flat
      linear
      gl={{ antialias: true, alpha: true }}
      aria-hidden="true"
      style={{ position: 'absolute', inset: 0 }}
    >
      <Suspense fallback={null}>
        <CoverGlobe onReady={onReady} />
      </Suspense>
    </Canvas>
  )
}
