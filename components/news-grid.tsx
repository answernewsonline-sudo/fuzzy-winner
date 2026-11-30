const STORIES = [
  {
    tag: 'Manufacturing',
    title: 'Regional steel output climbs as orders recover',
    excerpt: 'Mills report their strongest quarter in two years, with exports leading the gain.',
  },
  {
    tag: 'Energy',
    title: 'Grid operators brief industry on winter capacity',
    excerpt: 'New demand-response rules take effect ahead of peak season.',
  },
  {
    tag: 'Logistics',
    title: 'Port congestion eases after new berth comes online',
    excerpt: 'Average turnaround time falls by a third compared with last quarter.',
  },
  {
    tag: 'Policy',
    title: 'Industrial zone rules updated for small manufacturers',
    excerpt: 'Revised permitting timeline aims to cut approval waits in half.',
  },
]

export function NewsGrid() {
  return (
    <section id="news" className="border-t border-[#e8e6e3]/10 px-6 py-20 md:px-10">
      <div className="mb-10 flex items-end justify-between">
        <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">Latest news</h2>
        <a href="#" className="text-sm text-[#e8e6e3]/60 transition-colors hover:text-[#e8e6e3]">
          All sections
        </a>
      </div>
      <div className="grid gap-px overflow-hidden rounded-2xl bg-[#e8e6e3]/10 md:grid-cols-2 lg:grid-cols-4">
        {STORIES.map((story) => (
          <article key={story.title} className="flex flex-col gap-4 bg-[#0b0b0f] p-6">
            <span className="font-mono text-xs tracking-widest text-[#ff5a1f] uppercase">{story.tag}</span>
            <h3 className="text-lg leading-snug font-medium text-balance">{story.title}</h3>
            <p className="text-sm leading-relaxed text-pretty text-[#e8e6e3]/60">{story.excerpt}</p>
          </article>
        ))}
      </div>
    </section>
  )
}
