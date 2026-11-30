import type { CSSProperties } from 'react'
import { HeroContent } from '@/components/hero-content'
import { SiteHeader } from '@/components/site-header'

// Magazine covers, newest issue first (public/covers/cover-01.webp ... cover-30.webp).
const COVERS = Array.from(
  { length: 30 },
  (_, i) => `/covers/cover-${String(i + 1).padStart(2, '0')}.webp`,
)

// Each row starts at a different cover and alternates direction.
const ROWS = [
  { offset: 0, direction: 'left', duration: 90 },
  { offset: 15, direction: 'right', duration: 105 },
  { offset: 7, direction: 'left', duration: 95 },
  { offset: 22, direction: 'right', duration: 110 },
] as const

const PER_ROW = 15

function coversFor(offset: number) {
  return Array.from({ length: PER_ROW }, (_, i) => COVERS[(offset + i) % COVERS.length])
}

function CoverRow({
  offset,
  direction,
  duration,
}: {
  offset: number
  direction: 'left' | 'right'
  duration: number
}) {
  const covers = coversFor(offset)
  // The list is rendered twice so the track can loop seamlessly at -50%.
  const track = [...covers, ...covers]

  return (
    <div className="min-h-0 flex-1 overflow-hidden">
      <div
        className={`flex h-full w-max ${direction === 'left' ? 'marquee-left' : 'marquee-right'}`}
        style={{ '--marquee-duration': `${duration}s` } as CSSProperties}
      >
        {track.map((src, i) => (
          <div key={i} className="h-full shrink-0 pr-4">
            <img
              src={src}
              alt=""
              width={480}
              height={646}
              loading="eager"
              decoding="async"
              draggable={false}
              className="aspect-[480/646] h-full w-auto rounded-md bg-white/5 object-cover shadow-lg shadow-black/40"
            />
          </div>
        ))}
      </div>
    </div>
  )
}

export function CoverHero() {
  return (
    <section className="relative flex h-dvh w-full flex-col overflow-hidden bg-[#0b0b0f] text-[#e8e6e3]">
      <div aria-hidden="true" className="absolute inset-0 flex flex-col gap-4 py-4">
        {ROWS.map((row) => (
          <CoverRow key={row.offset} {...row} />
        ))}
      </div>
      {/* Darkens the covers toward the bottom so the headline stays readable. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(to top, #0b0b0f 0%, rgba(11,11,15,0.92) 45%, rgba(11,11,15,0.55) 65%, rgba(11,11,15,0.3) 100%)',
        }}
      />
      <div className="relative z-10 flex h-full flex-col">
        <SiteHeader />
        <HeroContent />
      </div>
    </section>
  )
}
