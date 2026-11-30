'use client'

import dynamic from 'next/dynamic'
import { Component, useCallback, useEffect, useState, type ReactNode } from 'react'

// Three.js is loaded only in the browser, after the page is already showing
// the CSS cover rows.
const CoverGlobes = dynamic(() => import('@/components/cover-globes'), { ssr: false })

// If WebGL is unavailable or the scene throws, keep the CSS rows.
class GlobeErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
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

export function CoverBackground({ fallback }: { fallback: ReactNode }) {
  const [canUseWebgl, setCanUseWebgl] = useState(false)
  const [ready, setReady] = useState(false)
  const [fallbackGone, setFallbackGone] = useState(false)
  const handleReady = useCallback(() => setReady(true), [])

  useEffect(() => {
    setCanUseWebgl(webglAvailable())
  }, [])

  // After the crossfade, unmount the CSS rows so their animations stop.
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
      {canUseWebgl && (
        <div
          className={`absolute inset-0 transition-opacity duration-700 ${ready ? 'opacity-100' : 'opacity-0'}`}
        >
          <GlobeErrorBoundary>
            <CoverGlobes onReady={handleReady} />
          </GlobeErrorBoundary>
        </div>
      )}
    </>
  )
}
