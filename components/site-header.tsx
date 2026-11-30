const links = [
  { label: 'News', href: '#news' },
  { label: 'Business', href: '#business' },
  { label: 'Exhibition Online', href: '#exhibition' },
  { label: 'Directory', href: '#directory' },
  { label: 'Contact', href: '#contact' },
]

export function SiteHeader() {
  return (
    <header className="pointer-events-auto sticky top-0 z-20 flex items-center justify-between border-b border-[#e8e6e3]/10 bg-[#0b0b0f]/70 px-6 py-5 backdrop-blur md:px-10">
      <a href="#" className="flex items-center gap-2 font-mono text-sm tracking-widest uppercase">
        <span className="size-2.5 rounded-full bg-[#ff5a1f]" aria-hidden="true" />
        Answer News Industrial
      </a>
      <nav aria-label="Primary" className="hidden md:block">
        <ul className="flex items-center gap-8 text-sm text-[#e8e6e3]/70">
          {links.map((link) => (
            <li key={link.label}>
              <a href={link.href} className="transition-colors hover:text-[#e8e6e3]">
                {link.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <a
        href="#contact"
        className="rounded-full border border-[#e8e6e3]/20 px-4 py-2 text-sm transition-colors hover:bg-[#e8e6e3] hover:text-[#0b0b0f]"
      >
        Subscribe
      </a>
    </header>
  )
}
