import { Link } from 'react-router-dom'

export default function AboutPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-12">
      <h1 className="text-3xl font-bold text-gray-900 mb-2">About AuctionProperties.in</h1>
      <p className="text-gray-500 mb-8">India's trusted platform for bank auction property listings</p>

      <div className="prose prose-gray max-w-none space-y-6 text-sm text-gray-700 leading-relaxed">
        <p>
          <strong>AuctionProperties.in</strong> is a dedicated listing platform that aggregates bank auction property
          notices from across India, making it easy for buyers, investors, and brokers to discover, track,
          and enquire about properties being auctioned by banks and financial institutions.
        </p>

        <h2 className="text-lg font-bold text-gray-900 mt-8">Our Mission</h2>
        <p>
          Bank auction properties are often available at reserve prices below prevailing market rates — but
          historically, discovering them required manually tracking dozens of bank websites and newspaper notices.
          We centralise this information into a single, searchable platform so every buyer gets equal access.
        </p>

        <h2 className="text-lg font-bold text-gray-900 mt-8">What We Offer</h2>
        <ul className="list-disc list-inside space-y-2 text-gray-700">
          <li>Listings of properties auctioned under SARFAESI Act, DRT, and other legal proceedings</li>
          <li>Detailed property information including reserve price, EMD, auction date and mode</li>
          <li>Search and filter by location, property type, bank, price range, and auction date</li>
          <li>Auction documents available to registered users</li>
          <li>Email notifications for saved searches</li>
        </ul>

        <h2 className="text-lg font-bold text-gray-900 mt-8">Disclaimer</h2>
        <p>
          We are an information aggregation platform. We are not a bank, financial institution, or legal
          authority. All auction details are sourced from publicly available bank notices. Buyers are advised
          to independently verify all details and consult legal counsel before participating in any auction.
        </p>

        <div className="pt-6 border-t border-gray-200">
          <Link to="/contact" className="btn-primary inline-flex mr-3">Contact Us</Link>
          <Link to="/properties" className="btn-secondary inline-flex">Browse Properties</Link>
        </div>
      </div>
    </div>
  )
}
