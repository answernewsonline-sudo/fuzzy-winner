import { DirectoryStrip } from '@/components/directory-strip'
import { ExhibitionPromo } from '@/components/exhibition-promo'
import { LandingMenu } from '@/components/landing-menu'
import { NewsGrid } from '@/components/news-grid'
import { SiteFooter } from '@/components/site-footer'

export default function Page() {
  return (
    <main className="relative w-full bg-[#0b0b0f] text-[#e8e6e3]">
      <h1 className="sr-only">Answer News Industrial</h1>
      <LandingMenu />
      <NewsGrid />
      <ExhibitionPromo />
      <DirectoryStrip />
      <SiteFooter />
    </main>
  )
}
