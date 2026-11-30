import type { CSSProperties } from 'react'
import { ArrowRight } from 'lucide-react'
import { CoverBackground } from '@/components/cover-background'
import { COVERS, PER_ROW, ROWS } from '@/lib/covers'

// Where the "Enter site" button goes.
const ENTER_SITE_URL = 'https://headless-tugugdggthg-answernewsonline-1410.wix-site-host.com/'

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

// Answer News Industrial logo (public/logo.webp, 1600x760, transparent background).
function Logo() {
  return (
    <h1>
      <img
        src="/logo.webp"
        alt="Answer News Industrial"
        width={1600}
        height={760}
        decoding="async"
        draggable={false}
        // 30% of the earlier size (680px); kept at 150px or wider so the
        // INDUSTRIAL line stays readable on phones.
        className="h-auto w-[clamp(150px,24.6vw,204px)]"
        // White outline keeps the logo readable over the globe.
        style={{
          filter:
            'drop-shadow(0 0 1.5px #fff) drop-shadow(0 0 1.5px #fff) drop-shadow(0 0 16px rgba(255,255,255,0.9))',
        }}
      />
    </h1>
  )
}

export function CoverHero() {
  return (
    <section className="relative h-dvh w-full overflow-hidden bg-white text-[#0b0b0f]">
      {/* CSS cover rows show first (and stay if WebGL is unavailable); the
          WebGL rows with the globe effect fade in over them once loaded. */}
      <CoverBackground
        fallback={
          <div aria-hidden="true" className="absolute inset-0 flex flex-col gap-6 py-6">
            {ROWS.map((row) => (
              <CoverRow key={row.offset} {...row} />
            ))}
          </div>
        }
      />
      {/* Fades the covers to white at the center so the logo and button stay
          readable. It thins out as the globe forms (--gather is set by the
          WebGL scene, 0 = covers in rows, 1 = globe assembled). */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 60% 55% at 50% 50%, rgba(255,255,255,0.94) 0%, rgba(255,255,255,0.8) 45%, rgba(255,255,255,0.15) 100%)',
          opacity: 'calc(1 - 0.88 * var(--gather, 0))',
        }}
      />
      <div className="relative z-10 flex h-full flex-col items-center justify-center gap-8 px-6">
        <Logo />
        {/* Same navy-to-blue as the "Answer News" lettering in the logo. */}
        <a
          href={ENTER_SITE_URL}
          className="group inline-flex items-center gap-3 rounded-full bg-linear-to-r from-[#1b365d] to-[#0e52a3] px-8 py-4 text-base font-medium text-white shadow-lg shadow-[#0e52a3]/25 transition-[transform,filter] hover:scale-[1.03] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-[#0e52a3] focus-visible:ring-offset-2 focus-visible:ring-offset-white focus-visible:outline-none"
        >
          Enter site
          <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" aria-hidden="true" />
        </a>
      </div>
    </section>
  )
}
