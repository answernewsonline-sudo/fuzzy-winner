import type { CSSProperties } from 'react'
import { ArrowRight } from 'lucide-react'

// Where the "Enter site" button goes.
const ENTER_SITE_URL = 'https://headless-tugugdggthg-answernewsonline-1410.wix-site-host.com/'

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
    // No overflow clipping on the row, so cover shadows can fall into the gap
    // below; the section clips the tracks horizontally.
    <div className="min-h-0 flex-1">
      <div
        className={`flex h-full w-max ${direction === 'left' ? 'marquee-left' : 'marquee-right'}`}
        style={{ '--marquee-duration': `${duration}s` } as CSSProperties}
      >
        {track.map((src, i) => (
          <div key={i} className="h-full shrink-0 pr-6">
            <img
              src={src}
              alt=""
              width={480}
              height={646}
              loading="eager"
              decoding="async"
              draggable={false}
              className="aspect-[480/646] h-full w-auto rounded-md bg-neutral-100 object-cover shadow-[0_14px_30px_-8px_rgba(0,0,0,0.35),0_4px_10px_-4px_rgba(0,0,0,0.18)]"
            />
          </div>
        ))}
      </div>
    </div>
  )
}

// Text wordmark standing in for the logo file. To use the real logo, put it in
// public/ (e.g. public/logo.svg) and replace the contents of this component with
// <img src="/logo.svg" alt="Answer News Industrial" className="h-24 w-auto md:h-32" />.
function Logo() {
  return (
    <h1 className="flex flex-col items-center text-center">
      <span className="text-5xl leading-none font-bold tracking-tight italic md:text-7xl lg:text-8xl">
        Answer News
      </span>{' '}
      <span className="mt-3 font-mono text-xs tracking-[0.5em] text-[#0b0b0f]/60 uppercase md:text-sm">
        Industrial
      </span>
    </h1>
  )
}

export function CoverHero() {
  return (
    <section className="relative h-dvh w-full overflow-hidden bg-white text-[#0b0b0f]">
      <div aria-hidden="true" className="absolute inset-0 flex flex-col gap-6 py-6">
        {ROWS.map((row) => (
          <CoverRow key={row.offset} {...row} />
        ))}
      </div>
      {/* Fades the covers to white at the center so the logo and button stay readable. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 60% 55% at 50% 50%, rgba(255,255,255,0.94) 0%, rgba(255,255,255,0.8) 45%, rgba(255,255,255,0.15) 100%)',
        }}
      />
      <div className="relative z-10 flex h-full flex-col items-center justify-center gap-10 px-6">
        <Logo />
        <a
          href={ENTER_SITE_URL}
          className="group inline-flex items-center gap-3 rounded-full bg-[#ff5a1f] px-8 py-4 text-base font-medium text-[#0b0b0f] transition-transform hover:scale-[1.03] focus-visible:ring-2 focus-visible:ring-[#0b0b0f] focus-visible:ring-offset-2 focus-visible:ring-offset-white focus-visible:outline-none"
        >
          Enter site
          <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" aria-hidden="true" />
        </a>
      </div>
    </section>
  )
}
