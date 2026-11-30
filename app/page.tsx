import { CoverHero } from '@/components/cover-hero'
import { DirectoryStrip } from '@/components/directory-strip'
import { ExhibitionPromo } from '@/components/exhibition-promo'
import { NewsGrid } from '@/components/news-grid'
import { SiteFooter } from '@/components/site-footer'

export default function Page() {
  return (
    <main className="relative w-full bg-[#0b0b0f] text-[#e8e6e3]">
      <CoverHero />
      <NewsGrid />
      <ExhibitionPromo />
      <DirectoryStrip />
      <SiteFooter />
    </main>
  )
}
