export function SiteFooter() {
  return (
    <footer id="contact" className="border-t border-[#e8e6e3]/10 px-6 py-12 md:px-10">
      <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-2 font-mono text-sm tracking-widest uppercase">
          <span className="size-2.5 rounded-full bg-[#ff5a1f]" aria-hidden="true" />
          Answer News Industrial
        </div>
        <p className="text-sm text-[#e8e6e3]/50">
          © {new Date().getFullYear()} Answer News Industrial. All rights reserved.
        </p>
      </div>
    </footer>
  )
}
