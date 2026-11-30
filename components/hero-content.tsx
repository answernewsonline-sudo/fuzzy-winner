import { ArrowRight } from 'lucide-react'

export function HeroContent() {
  return (
    <div className="pointer-events-none mt-auto flex flex-col gap-10 px-6 pb-14 md:flex-row md:items-end md:justify-between md:px-10 md:pb-20">
      <div className="max-w-3xl">
        <p className="mb-4 font-mono text-xs tracking-widest text-[#ff5a1f] uppercase">
          Industrial &amp; business news
        </p>
        <h1 className="text-5xl leading-[0.95] font-semibold tracking-tight text-balance md:text-7xl lg:text-8xl">
          Reporting the industry, from the ground up.
        </h1>
      </div>
      <div className="pointer-events-auto flex max-w-sm flex-col gap-6">
        <p className="leading-relaxed text-pretty text-[#e8e6e3]/70">
          Every issue of Answer News Industrial Magazine, plus today&apos;s coverage, the Exhibition
          Online walkthrough, and the company directory.
        </p>
        <a
          href="#news"
          className="group inline-flex w-fit items-center gap-3 rounded-full bg-[#ff5a1f] px-6 py-3 text-sm font-medium text-[#0b0b0f] transition-transform hover:scale-[1.03]"
        >
          Read today&apos;s news
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
        </a>
      </div>
    </div>
  )
}
