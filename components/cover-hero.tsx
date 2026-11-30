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

 design/editorial-landing
// Answer News Industrial Online News logo (public/logo-online.svg, 7861x3594).
 v0/reflective-globe
function Logo() {
  return (
    // White card with a soft drop shadow keeps the logo readable over the covers.
    <h1 className="rounded-2xl bg-white px-7 py-5 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.35),0_2px_8px_rgba(0,0,0,0.15)]">
      <img
 design/editorial-landing
        src="/logo-online.svg"
        alt="Answer News Industrial Online News"
        width={7861}
        height={3594}

 v0/reflective-globe
        decoding="async"
        draggable={false}
        // 30% of the earlier size (680px); kept at 150px or wider so the
        // INDUSTRIAL line stays readable on phones.
        className="h-auto w-[clamp(150px,24.6vw,204px)]"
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
      {/* Logo card and button stay hidden until the globe has fully formed
          (the WebGL scene sets <html data-globe="assembled">) and hide again
          as it comes apart. They show outright when there is no globe
          (data-globe="none"), when the button has keyboard focus, and on
          touch screens, which have no hover. */}
      <div className="pointer-events-none relative z-10 flex h-full translate-y-2 flex-col items-center justify-center gap-8 px-6 opacity-0 transition-[opacity,translate] duration-500 ease-out focus-within:pointer-events-auto focus-within:translate-y-0 focus-within:opacity-100 motion-reduce:transition-none [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:translate-y-0 [@media(hover:none)]:opacity-100 [html[data-globe=assembled]_&]:pointer-events-auto [html[data-globe=assembled]_&]:translate-y-0 [html[data-globe=assembled]_&]:opacity-100 [html[data-globe=none]_&]:pointer-events-auto [html[data-globe=none]_&]:translate-y-0 [html[data-globe=none]_&]:opacity-100">
        <Logo />
        {/* Same navy-to-blue as the "Answer News" lettering in the logo. */}
        <a
          href={ENTER_SITE_URL}
          className="group inline-flex items-center gap-3 rounded-full bg-linear-to-r from-[#1b365d] to-[#0e52a3] px-8 py-4 text-base font-medium text-white shadow-[0_8px_20px_-4px_rgba(0,0,0,0.35),0_2px_6px_rgba(0,0,0,0.2)] transition-[transform,filter] hover:scale-[1.03] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-[#0e52a3] focus-visible:ring-offset-2 focus-visible:ring-offset-white focus-visible:outline-none"
        >
          Enter site
          <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" aria-hidden="true" />
        </a>
      </div>
    </section>
  )
}
