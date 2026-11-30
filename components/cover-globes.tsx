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
const TILE_FILL = 0.92 // share of each longitude step a cover fills (rest is gap)
const BAND_GAP = 0.03 // radians between latitude bands
const GLOBE_BASE = new THREE.Color('#12306a')

const ROUNDED_BOX = /* glsl */ `
  float roundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }
`

// Every cover is a subdivided plane drawn in screen pixels. uGather blends
// each vertex from its flat spot in the row to its tile on the globe, where
// u maps to longitude and v to latitude around the tile's centre. Covers
// lift toward the viewer mid-flight.
const COVER_VERTEX = /* glsl */ `
  uniform vec3 uRowPos;
  uniform vec2 uSize;
  uniform float uLon;
  uniform float uLat;
  uniform vec2 uTile;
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
    float lon = uLon + (uv.x - 0.5) * uTile.x;
    float lat = uLat + (uv.y - 0.5) * uTile.y;
    vec3 dir = uGlobeRot * vec3(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon));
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

    vec4 tex = texture2D(uMap, vUv);
    vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 L = normalize(vec3(-0.45, 0.6, 0.75));
    vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
    float diffuse = max(dot(n, L), 0.0);
    float spec = pow(max(dot(n, H), 0.0), 40.0);
    vec3 lit = tex.rgb * (0.5 + 0.6 * diffuse) + spec * 0.22;
    // Flat covers in the rows show their exact image colours.
    vec3 col = mix(tex.rgb, lit, uGather);
    if (!gl_FrontFacing) col *= 0.7;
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

// Navy sphere under the cover tiles; it fills the gaps and the poles.
const BASE_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  void main() {
    vNormal = normalize(normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const BASE_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  varying vec3 vNormal;
  void main() {
    vec3 L = normalize(vec3(-0.45, 0.6, 0.75));
    float diffuse = max(dot(normalize(vNormal), L), 0.0);
    gl_FragColor = vec4(uColor * (0.55 + 0.7 * diffuse), 1.0);
  }
`

type Slot = { row: number; index: number; texture: number }

function smooth(t: number) {
  const c = THREE.MathUtils.clamp(t, 0, 1)
  return c * c * (3 - 2 * c)
}

// Latitude and tile height for each band. Tiles keep the cover's aspect
// ratio, so bands further from the equator get shorter tiles.
function bandLayout(count: number) {
  const lonStep = (Math.PI * 2) / count
  const lonW = lonStep * TILE_FILL
  const tileH = (lat: number) => (lonW * Math.cos(lat)) / COVER_ASPECT
  let inner = 0.25
  for (let i = 0; i < 4; i++) inner = tileH(inner) / 2 + BAND_GAP / 2
  const innerH = tileH(inner)
  let outer = inner + innerH
  for (let i = 0; i < 4; i++) outer = inner + innerH / 2 + BAND_GAP + tileH(outer) / 2
  const outerH = tileH(outer)
  // Rows top to bottom become bands north to south.
  return {
    lonW,
    bands: [
      { lat: outer, h: outerH },
      { lat: inner, h: innerH },
      { lat: -inner, h: innerH },
      { lat: -outer, h: outerH },
    ],
  }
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
      ...bandLayout(count),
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
  const sphereGeometry = useMemo(() => new THREE.SphereGeometry(1, 64, 48), [])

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
      slots.map(
        (slot) =>
          new THREE.ShaderMaterial({
            vertexShader: COVER_VERTEX,
            fragmentShader: COVER_FRAGMENT,
            side: THREE.DoubleSide,
            uniforms: {
              ...globe,
              uMap: { value: textures[slot.texture] },
              uRowPos: { value: new THREE.Vector3() },
              uSize: { value: new THREE.Vector2(1, 1) },
              uLon: { value: 0 },
              uLat: { value: 0 },
              uTile: { value: new THREE.Vector2(0.1, 0.1) },
              uGather: { value: 0 },
              uCorner: { value: COVER_RADIUS },
            },
          }),
      ),
    [slots, textures, globe],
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

  const glowMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: PLAIN_VERTEX,
        fragmentShader: SPOT_FRAGMENT,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uColor: { value: new THREE.Color('#40a7ff') },
          uOpacity: { value: 0 },
          uInner: { value: 0.55 },
        },
      }),
    [],
  )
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
  const baseMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: BASE_VERTEX,
        fragmentShader: BASE_FRAGMENT,
        uniforms: { uColor: { value: GLOBE_BASE } },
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
  const base = useRef<THREE.Mesh>(null)
  const glow = useRef<THREE.Mesh>(null)
  const floorShadow = useRef<THREE.Mesh>(null)

  const rowOffsets = useRef(ROWS.map(() => 0))
  const gather = useRef(0) // 0 = all covers in rows, 1 = globe assembled
  const spin = useRef(0)
  const tilt = useRef(new THREE.Vector2())
  const lastSharedGather = useRef(-1)
  const pointer = useRef({ x: 0, y: 0, active: false, lastMove: -Infinity })
  const reducedMotion = useRef(false)
  const announced = useRef(false)
  const euler = useMemo(() => new THREE.Euler(), [])
  const rotation = useMemo(() => new THREE.Matrix4(), [])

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
      document.documentElement.style.removeProperty('--gather')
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
    spin.current = G === 0 ? 0 : spin.current + dt * 0.25 * G * motion

    // The assembled globe turns a little to follow the pointer: up/down tips
    // the top or bottom toward the viewer, left/right turns it sideways.
    const ease = 1 - Math.exp(-dt * 4)
    const tx = p.active ? THREE.MathUtils.clamp(p.y / (height / 2), -1, 1) * 0.2 : 0
    const ty = p.active ? THREE.MathUtils.clamp(p.x / (width / 2), -1, 1) * 0.45 : 0
    tilt.current.x += (tx - tilt.current.x) * ease
    tilt.current.y += (ty - tilt.current.y) * ease
    euler.set(tilt.current.x * G, tilt.current.y * G, 0)
    rotation.makeRotationFromEuler(euler)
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

      const band = layout.bands[row]
      const u = (mesh as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>).material.uniforms
      u.uRowPos.value.set(x, y, 0)
      u.uSize.value.set(coverW, coverH)
      // A cover's place in its row sets its longitude, so each row turns
      // into a band that keeps rotating with the row.
      u.uLon.value = (x / L) * Math.PI * 2 + spin.current
      u.uLat.value = band.lat
      u.uTile.value.set(layout.lonW, band.h)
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
    if (base.current) {
      base.current.visible = grown > 0.001
      base.current.scale.setScalar(R * 0.992 * Math.max(grown, 0.001))
    }
    if (glow.current) {
      glow.current.scale.set(R * 2.9, R * 2.9, 1)
      glow.current.position.set(0, 0, -R - 10)
      ;(glow.current.material as THREE.ShaderMaterial).uniforms.uOpacity.value = 0.35 * grown
    }
    if (floorShadow.current) {
      floorShadow.current.scale.set(R * 1.6, R * 0.28, 1)
      floorShadow.current.position.set(0, -R * 1.08, -R - 15)
      ;(floorShadow.current.material as THREE.ShaderMaterial).uniforms.uOpacity.value = 0.18 * grown
    }

    // Let the page fade its white centre overlay as the globe forms.
    if (Math.abs(G - lastSharedGather.current) > 0.005) {
      lastSharedGather.current = G
      document.documentElement.style.setProperty('--gather', G.toFixed(3))
    }

    if (!announced.current) {
      announced.current = true
      onReady()
    }
  })

  return (
    <>
      <mesh ref={glow} geometry={quadGeometry} material={glowMaterial} frustumCulled={false} />
      <mesh
        ref={floorShadow}
        geometry={quadGeometry}
        material={floorShadowMaterial}
        frustumCulled={false}
      />
      <mesh ref={base} geometry={sphereGeometry} material={baseMaterial} visible={false} />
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
