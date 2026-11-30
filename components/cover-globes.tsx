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

// Shared GLSL: signed distance to a rounded box centred on the origin.
const ROUNDED_BOX = /* glsl */ `
  float roundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }
`

// Each cover is a subdivided plane. The vertex shader blends every vertex
// between its flat position and a point on a sphere (u -> longitude,
// v -> latitude), so uMorph = 0 is the flat cover and uMorph = 1 is a globe
// wrapped in the cover. uSpin turns the globe by shifting longitude, which
// keeps the blend continuous however far it has spun.
const COVER_VERTEX = /* glsl */ `
  uniform float uMorph;
  uniform float uSpin;
  uniform vec2 uSize;
  uniform float uRadius;
  varying vec2 vUv;
  varying vec3 vNormal;
  const float PI = 3.141592653589793;

  void main() {
    vUv = uv;
    vec3 flatPos = vec3((uv.x - 0.5) * uSize.x, (uv.y - 0.5) * uSize.y, 0.0);
    float lon = (uv.x - 0.5) * 2.0 * PI + uSpin;
    float lat = (uv.y - 0.5) * PI;
    vec3 sphereDir = vec3(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon));
    vec3 pos = mix(flatPos, sphereDir * uRadius, uMorph);
    vNormal = normalize(normalMatrix * normalize(mix(vec3(0.0, 0.0, 1.0), sphereDir, uMorph)));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`

const COVER_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uMorph;
  uniform vec2 uSize;
  uniform float uCorner;
  varying vec2 vUv;
  varying vec3 vNormal;
  ${ROUNDED_BOX}

  void main() {
    vec4 tex = texture2D(uMap, vUv);

    // Rounded corners while flat; they disappear into the globe's poles.
    float d = roundedBox((vUv - 0.5) * uSize, uSize * 0.5, uCorner);
    float alpha = mix(1.0 - smoothstep(-0.75, 0.75, d), 1.0, uMorph);

    // Simple studio lighting that only applies as the cover becomes a globe,
    // so a flat cover shows its exact image colours.
    vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 L = normalize(vec3(-0.45, 0.6, 0.75));
    vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
    float diffuse = max(dot(n, L), 0.0);
    float spec = pow(max(dot(n, H), 0.0), 48.0);
    float rim = pow(1.0 - max(n.z, 0.0), 2.0);
    vec3 lit = tex.rgb * (0.5 + 0.6 * diffuse) + spec * 0.35 - rim * 0.12;
    vec3 col = mix(tex.rgb, lit, uMorph);
    if (!gl_FrontFacing) col *= 0.75;

    gl_FragColor = vec4(col, alpha);
  }
`

const SHADOW_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

// Soft drop shadow: a blurred rounded rectangle under the flat cover that
// becomes a round shadow under the globe.
const SHADOW_FRAGMENT = /* glsl */ `
  uniform vec2 uQuad;
  uniform vec2 uSize;
  uniform float uMorph;
  uniform float uRadius;
  varying vec2 vUv;
  ${ROUNDED_BOX}

  void main() {
    vec2 p = (vUv - 0.5) * uQuad;
    float globe = uRadius * 0.82;
    vec2 halfSize = mix(uSize * 0.5 - vec2(4.0, 6.0), vec2(globe), uMorph);
    float corner = mix(10.0, globe, uMorph);
    vec2 offset = vec2(0.0, mix(-12.0, -uRadius * 0.22, uMorph));
    float blur = mix(18.0, 26.0, uMorph);
    float d = roundedBox(p - offset, halfSize, corner);
    float a = 1.0 - smoothstep(-blur, blur, d);
    gl_FragColor = vec4(0.0, 0.0, 0.0, a * mix(0.32, 0.26, uMorph));
  }
`

type Slot = { row: number; index: number; texture: number }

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
    const radius = coverW * 0.58
    return { width, height, coverW, coverH, spacing, count, trackLength, rowY, radius }
  }, [width, height])
}

function GlobeRows({ onReady }: { onReady: () => void }) {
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

  const coverGeometry = useMemo(() => new THREE.PlaneGeometry(1, 1, 48, 48), [])
  const shadowGeometry = useMemo(() => new THREE.PlaneGeometry(1, 1), [])

  const slots = useMemo<Slot[]>(() => {
    const list: Slot[] = []
    ROWS.forEach((row, r) => {
      for (let i = 0; i < layout.count; i++) {
        list.push({ row: r, index: i, texture: (row.offset + i) % COVERS.length })
      }
    })
    return list
  }, [layout.count])

  const materials = useMemo(
    () =>
      slots.map(
        (slot) =>
          new THREE.ShaderMaterial({
            vertexShader: COVER_VERTEX,
            fragmentShader: COVER_FRAGMENT,
            transparent: true,
            side: THREE.DoubleSide,
            uniforms: {
              uMap: { value: textures[slot.texture] },
              uMorph: { value: 0 },
              uSpin: { value: 0 },
              uSize: { value: new THREE.Vector2(1, 1) },
              uRadius: { value: 1 },
              uCorner: { value: COVER_RADIUS },
            },
          }),
      ),
    [slots, textures],
  )

  const shadowMaterials = useMemo(
    () =>
      slots.map(
        () =>
          new THREE.ShaderMaterial({
            vertexShader: SHADOW_VERTEX,
            fragmentShader: SHADOW_FRAGMENT,
            transparent: true,
            depthWrite: false,
            uniforms: {
              uQuad: { value: new THREE.Vector2(1, 1) },
              uSize: { value: new THREE.Vector2(1, 1) },
              uMorph: { value: 0 },
              uRadius: { value: 1 },
            },
          }),
      ),
    [slots],
  )

  useEffect(
    () => () => {
      materials.forEach((m) => m.dispose())
      shadowMaterials.forEach((m) => m.dispose())
    },
    [materials, shadowMaterials],
  )

  const covers = useRef<(THREE.Mesh | null)[]>([])
  const shadows = useRef<(THREE.Mesh | null)[]>([])
  const morph = useRef(new Float32Array(0))
  const spin = useRef(new Float32Array(0))
  if (morph.current.length !== slots.length) {
    morph.current = new Float32Array(slots.length)
    spin.current = new Float32Array(slots.length)
  }
  const rowOffsets = useRef(ROWS.map(() => 0))
  const pointer = useRef({ x: 0, y: 0, active: false })
  const reducedMotion = useRef(false)
  const announced = useRef(false)

  // Track the pointer on the window: the logo and button sit above the canvas.
  useEffect(() => {
    reducedMotion.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const move = (e: PointerEvent) => {
      const rect = gl.domElement.getBoundingClientRect()
      pointer.current.x = e.clientX - rect.left - rect.width / 2
      pointer.current.y = rect.height / 2 - (e.clientY - rect.top)
      pointer.current.active = true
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
    }
  }, [gl])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const { coverW, coverH, spacing, trackLength: L, rowY, radius } = layout
    const motion = reducedMotion.current ? 0 : 1
    const reach = coverH * 1.0
    const ease = 1 - Math.exp(-dt * 7)
    const p = pointer.current
    const quadW = Math.max(coverW, radius * 2) + 120
    const quadH = Math.max(coverH, radius * 2) + 120

    ROWS.forEach((row, r) => {
      const speed = (PER_ROW * spacing) / row.duration
      rowOffsets.current[r] += (row.direction === 'left' ? -1 : 1) * speed * dt * motion
    })

    for (let k = 0; k < slots.length; k++) {
      const mesh = covers.current[k]
      const shadow = shadows.current[k]
      if (!mesh || !shadow) continue
      const { row, index } = slots[k]

      const base = index * spacing + rowOffsets.current[row]
      const x = ((((base + L / 2) % L) + L) % L) - L / 2
      const y = rowY[row]

      const dx = p.x - x
      const dy = p.y - y
      const target = p.active
        ? 1 - THREE.MathUtils.smoothstep(Math.hypot(dx, dy), reach * 0.4, reach)
        : 0
      let m = morph.current[k] + (target - morph.current[k]) * ease
      if (m < 0.002 && target === 0) m = 0
      morph.current[k] = m
      // Start every globe facing front, then spin while it is a globe.
      spin.current[k] = m === 0 ? 0 : spin.current[k] + dt * 0.9 * m * motion

      const u = (mesh as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>).material.uniforms
      u.uMorph.value = m
      u.uSpin.value = spin.current[k]
      u.uSize.value.set(coverW, coverH)
      u.uRadius.value = radius

      mesh.position.set(x, y, m * radius)
      // Lean slightly toward the pointer while morphed.
      mesh.rotation.set(
        -THREE.MathUtils.clamp(dy / reach, -1, 1) * 0.3 * m,
        THREE.MathUtils.clamp(dx / reach, -1, 1) * 0.3 * m,
        0,
      )

      const s = (shadow as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>).material.uniforms
      s.uMorph.value = m
      s.uQuad.value.set(quadW, quadH)
      s.uSize.value.set(coverW, coverH)
      s.uRadius.value = radius
      shadow.position.set(x, y, -radius - 2)
      shadow.scale.set(quadW, quadH, 1)
    }

    if (!announced.current) {
      announced.current = true
      onReady()
    }
  })

  return (
    <>
      {slots.map((slot, k) => (
        <group key={`${slot.row}-${slot.index}-${layout.count}`}>
          <mesh
            ref={(el) => {
              shadows.current[k] = el
            }}
            geometry={shadowGeometry}
            material={shadowMaterials[k]}
            renderOrder={0}
            frustumCulled={false}
          />
          <mesh
            ref={(el) => {
              covers.current[k] = el
            }}
            geometry={coverGeometry}
            material={materials[k]}
            renderOrder={1}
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
        <GlobeRows onReady={onReady} />
      </Suspense>
    </Canvas>
  )
}
