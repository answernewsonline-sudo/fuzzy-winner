'use client'

import { useState } from 'react'
import { HeroScene, MENU_ITEMS } from '@/components/hero-scene'
import { SiteHeader } from '@/components/site-header'
import { HeroContent } from '@/components/hero-content'

export function LandingMenu() {
  const [activeIndex, setActiveIndex] = useState<number | null>(null)

  const select = (index: number) => {
    setActiveIndex((prev) => (index < 0 || prev === index ? null : index))
  }

  return (
    <section className="relative flex h-dvh w-full flex-col overflow-hidden bg-[#0b0b0f] text-[#e8e6e3]">
      <div className="absolute inset-0">
        <HeroScene activeIndex={activeIndex} onSelect={select} />
      </div>
      <div className="relative z-10 flex h-full flex-col">
        <SiteHeader />
        <HeroContent />
      </div>
      <nav aria-label="Main" className="sr-only">
        <ul>
          {MENU_ITEMS.map((label, i) => (
            <li key={label}>
              <button type="button" aria-pressed={activeIndex === i} onClick={() => select(i)}>
                {label}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </section>
  )
}
