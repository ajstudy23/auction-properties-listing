import { Link } from 'react-router-dom'

export default function Footer() {
  return (
    <footer className="bg-gray-900 text-gray-400">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
          <div className="col-span-2 md:col-span-1">
            <span className="text-white font-bold text-lg">AuctionProperties.in</span>
            <p className="mt-2 text-sm">
              Discover bank auction properties across India at reserve price.
            </p>
          </div>
          <div>
            <h3 className="text-white text-sm font-semibold mb-3">Browse</h3>
            <ul className="space-y-2 text-sm">
              <li><Link to="/properties" className="hover:text-white">All Properties</Link></li>
              <li><Link to="/properties?type=residential" className="hover:text-white">Residential</Link></li>
              <li><Link to="/properties?type=commercial" className="hover:text-white">Commercial</Link></li>
              <li><Link to="/properties?type=land" className="hover:text-white">Land & Plots</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="text-white text-sm font-semibold mb-3">Company</h3>
            <ul className="space-y-2 text-sm">
              <li><Link to="/about" className="hover:text-white">About</Link></li>
              <li><Link to="/how-it-works" className="hover:text-white">How it works</Link></li>
              <li><Link to="/contact" className="hover:text-white">Contact</Link></li>
              <li><Link to="/faq" className="hover:text-white">FAQ</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="text-white text-sm font-semibold mb-3">Legal</h3>
            <ul className="space-y-2 text-sm">
              <li><Link to="/terms" className="hover:text-white">Terms of Service</Link></li>
              <li><Link to="/privacy" className="hover:text-white">Privacy Policy</Link></li>
              <li><Link to="/disclaimer" className="hover:text-white">Disclaimer</Link></li>
            </ul>
          </div>
        </div>
        <div className="mt-8 border-t border-gray-800 pt-6 text-sm text-center">
          <p>
            © {new Date().getFullYear()} AuctionProperties.in — All property listings are sourced from
            public bank auction notices. We are not a bank or financial institution.
          </p>
        </div>
      </div>
    </footer>
  )
}
