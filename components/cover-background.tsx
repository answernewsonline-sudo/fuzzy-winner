'use client'

import dynamic from 'next/dynamic'
import { Component, useCallback, useEffect, useState, type ReactNode } from 'react'
import { COVERS } from '@/lib/covers'

// Three.js is loaded only in the browser.
const CoverGlobes = dynamic(() => import('@/components/cover-globes'), { ssr: false })

// Everything the first screen shows; the loading screen waits for these.
design/editorial-landing
const ASSETS = [...COVERS, '/logo-online.svg']

 v0/reflective-globe
// Never keep visitors on the loading screen longer than this.
const LOADING_TIMEOUT = 15000

// If the WebGL scene throws, keep the CSS rows.
class GlobeErrorBoundary extends Component<
  { children: ReactNode; onError: () => void },
  { failed: boolean }
> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onError()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

function webglAvailable() {
  try {
    const canvas = document.createElement('canvas')
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}

function LoadingScreen({ percent, done }: { percent: number; done: boolean }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Loading ${percent}%`}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-white transition-opacity duration-700 ${
        done ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <img
 design/editorial-landing
        src="/logo-online.svg"
        alt=""
        width={7861}
        height={3594}
 v0/reflective-globe
        className="h-auto w-[clamp(150px,24.6vw,204px)]"
      />
      <div className="h-1 w-48 overflow-hidden rounded-full bg-neutral-200">
        <div
          className="h-full rounded-full bg-linear-to-r from-[#1b365d] to-[#0e52a3] transition-[width] duration-300 ease-out"
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="text-xs tracking-[0.3em] text-neutral-500 uppercase tabular-nums">Loading {percent}%</p>
    </div>
  )
}

export function CoverBackground({ fallback }: { fallback: ReactNode }) {
  const [webgl, setWebgl] = useState<'checking' | 'yes' | 'no'>('checking')
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)
  const [fallbackGone, setFallbackGone] = useState(false)
  const [loadedCount, setLoadedCount] = useState(0)
  const [timedOut, setTimedOut] = useState(false)
  const [loaderGone, setLoaderGone] = useState(false)
  const handleReady = useCallback(() => setReady(true), [])
  const handleError = useCallback(() => setFailed(true), [])

  useEffect(() => {
    setWebgl(webglAvailable() ? 'yes' : 'no')
  }, [])

  // Count the images as they arrive (a failed image still counts, so one
  // missing file cannot hold the page back).
  useEffect(() => {
    let count = 0
    const images = ASSETS.map((src) => {
      const img = new Image()
      img.onload = img.onerror = () => {
        count += 1
        setLoadedCount(count)
      }
      img.src = src
      return img
    })
    const t = window.setTimeout(() => setTimedOut(true), LOADING_TIMEOUT)
    return () => {
      window.clearTimeout(t)
      images.forEach((img) => {
        img.onload = img.onerror = null
      })
    }
  }, [])

  // Without a working globe, the logo card and button are shown outright
  // (see the reveal rules in cover-hero).
  const noGlobe = webgl === 'no' || failed
  useEffect(() => {
    if (noGlobe) document.documentElement.dataset.globe = 'none'
  }, [noGlobe])

  const assetsDone = loadedCount >= ASSETS.length
  const sceneDone = ready || noGlobe
  const complete = (assetsDone && sceneDone) || timedOut
  const percent = complete
    ? 100
    : Math.min(99, Math.round((loadedCount / ASSETS.length) * 90 + (sceneDone ? 10 : 0)))

  // Unmount the loading screen after it fades, and the CSS rows after the
  // WebGL rows have faded in over them.
  useEffect(() => {
    if (!complete) return
    const t = window.setTimeout(() => setLoaderGone(true), 800)
    return () => window.clearTimeout(t)
  }, [complete])
  useEffect(() => {
    if (!ready) return
    const t = window.setTimeout(() => setFallbackGone(true), 900)
    return () => window.clearTimeout(t)
  }, [ready])

  return (
    <>
      {!fallbackGone && (
        <div
          className={`absolute inset-0 transition-opacity duration-700 ${ready ? 'opacity-0' : 'opacity-100'}`}
        >
          {fallback}
        </div>
      )}
      {webgl === 'yes' && (
        <div
          className={`absolute inset-0 transition-opacity duration-700 ${ready ? 'opacity-100' : 'opacity-0'}`}
        >
          <GlobeErrorBoundary onError={handleError}>
            <CoverGlobes onReady={handleReady} />
          </GlobeErrorBoundary>
        </div>
      )}
      {!loaderGone && <LoadingScreen percent={percent} done={complete} />}
    </>
  )
}
