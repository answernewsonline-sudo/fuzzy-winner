import { ArrowRight } from 'lucide-react'

export function ExhibitionPromo() {
  return (
    <section
      id="exhibition"
      className="relative overflow-hidden border-t border-[#e8e6e3]/10 px-6 py-20 md:px-10"
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          background:
            'radial-gradient(60% 80% at 15% 20%, #ff4fd822, transparent), radial-gradient(60% 80% at 85% 80%, #37d7ff22, transparent)',
        }}
        aria-hidden="true"
      />
      <div className="relative flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
        <div className="max-w-xl">
          <p className="mb-3 font-mono text-xs tracking-widest text-[#37d7ff] uppercase">Exhibition Online</p>
          <h2 className="text-3xl leading-tight font-semibold tracking-tight text-balance md:text-4xl">
            Walk through the trade floor without leaving your desk.
          </h2>
          <p className="mt-4 leading-relaxed text-pretty text-[#e8e6e3]/60">
            A 3D exhibition room built for exhibitors and visitors alike — browse booths, open spec
            sheets, and talk to reps, all from the browser.
          </p>
        </div>
        <a
          href="#"
          className="group inline-flex w-fit items-center gap-3 rounded-full border border-[#e8e6e3]/20 px-6 py-3 text-sm font-medium transition-colors hover:bg-[#e8e6e3] hover:text-[#0b0b0f]"
        >
          Enter the exhibition
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
        </a>
      </div>
    </section>
  )
}
