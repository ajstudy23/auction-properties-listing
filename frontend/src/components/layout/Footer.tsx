import { Link } from 'react-router-dom'

export default function Footer() {
  return (
    <footer className="bg-ink-900 text-ink-300">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-8">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 pb-10 border-b border-ink-700">

          {/* Brand */}
          <div className="col-span-2 md:col-span-1">
            <div className="mb-3">
              <span className="text-white font-bold text-[15px] tracking-tight">
                Prime<span className="text-gold-300">Auction</span>Advisory
              </span>
            </div>
            <p className="text-sm text-ink-300 leading-relaxed max-w-[220px]">
              Discover bank auction properties across India at reserve price.
            </p>
            <div className="mt-4 flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-gold-300 animate-pulse" />
              <span className="text-xs text-ink-400">Live listings updated daily</span>
            </div>
          </div>

          {/* Browse */}
          <div>
            <h3 className="text-white text-xs font-semibold uppercase tracking-widest mb-4">Browse</h3>
            <ul className="space-y-2.5 text-sm">
              <li><Link to="/properties" className="text-ink-300 hover:text-white transition-colors">All Properties</Link></li>
              <li><Link to="/properties?type=residential" className="text-ink-300 hover:text-white transition-colors">Residential</Link></li>
              <li><Link to="/properties?type=commercial" className="text-ink-300 hover:text-white transition-colors">Commercial</Link></li>
              <li><Link to="/properties?type=land" className="text-ink-300 hover:text-white transition-colors">Land &amp; Plots</Link></li>
              <li><Link to="/properties?type=vehicle" className="text-ink-300 hover:text-white transition-colors">Vehicles</Link></li>
            </ul>
          </div>

          {/* Company */}
          <div>
            <h3 className="text-white text-xs font-semibold uppercase tracking-widest mb-4">Company</h3>
            <ul className="space-y-2.5 text-sm">
              <li><Link to="/about" className="text-ink-300 hover:text-white transition-colors">About</Link></li>
              <li><Link to="/how-it-works" className="text-ink-300 hover:text-white transition-colors">How it works</Link></li>
              <li><Link to="/contact" className="text-ink-300 hover:text-white transition-colors">Contact</Link></li>
              <li><Link to="/faq" className="text-ink-300 hover:text-white transition-colors">FAQ</Link></li>
            </ul>
          </div>

          {/* Legal */}
          <div>
            <h3 className="text-white text-xs font-semibold uppercase tracking-widest mb-4">Legal</h3>
            <ul className="space-y-2.5 text-sm">
              <li><Link to="/terms" className="text-ink-300 hover:text-white transition-colors">Terms of Service</Link></li>
              <li><Link to="/privacy" className="text-ink-300 hover:text-white transition-colors">Privacy Policy</Link></li>
              <li><Link to="/disclaimer" className="text-ink-300 hover:text-white transition-colors">Disclaimer</Link></li>
            </ul>
          </div>
        </div>

        {/* Bottom */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-ink-400">
          <p>© {new Date().getFullYear()} PrimeAuctionAdvisory</p>
          <p className="text-center sm:text-right max-w-md">All property listings are sourced from public bank auction notices. We are not a bank or financial institution.</p>
        </div>
      </div>
    </footer>
  )
}
