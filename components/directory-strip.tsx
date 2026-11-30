const CATEGORIES = ['Manufacturing', 'Energy', 'Logistics', 'Materials', 'Automation', 'Trade services']

export function DirectoryStrip() {
  return (
    <section id="business" className="border-t border-[#e8e6e3]/10 px-6 py-20 md:px-10">
      <div id="directory" className="mb-10">
        <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">Business &amp; directory</h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-pretty text-[#e8e6e3]/60">
          Search the companies and suppliers we cover, by industry.
        </p>
      </div>
      <ul className="flex flex-wrap gap-3">
        {CATEGORIES.map((category) => (
          <li key={category}>
            <a
              href="#"
              className="inline-block rounded-full border border-[#e8e6e3]/15 px-5 py-2 text-sm text-[#e8e6e3]/70 transition-colors hover:border-[#e8e6e3]/40 hover:text-[#e8e6e3]"
            >
              {category}
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
