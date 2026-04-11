import { Link } from 'react-router-dom'

const STEPS = [
  {
    step: '01',
    title: 'Browse & Filter',
    icon: '🔍',
    desc: 'Use our powerful filters to find auction properties by location, type, price range, bank, and auction date. Save your search as an alert to get notified when new properties match.',
  },
  {
    step: '02',
    title: 'Review Details',
    icon: '📋',
    desc: 'View complete property details including reserve price, EMD amount, auction date and mode, and official auction documents. Create a free account to download original auction notices from banks.',
  },
  {
    step: '03',
    title: 'Enquire for Guidance',
    icon: '💬',
    desc: 'Have questions? Use the enquiry form to ask our team about a specific property. We can provide information about the auction process, EMD requirements, and other procedural details.',
  },
  {
    step: '04',
    title: 'Participate Directly',
    icon: '🏆',
    desc: 'Attend the physical auction at the bank branch, or participate online via the bank\'s auction portal for e-auctions. All bidding happens directly with the bank per the original notice terms.',
  },
]

const FAQS = [
  {
    q: 'What is a bank auction property?',
    a: 'When a borrower defaults on a loan, the bank can auction the mortgaged property under the SARFAESI Act or through the Debt Recovery Tribunal (DRT) to recover the outstanding dues.',
  },
  {
    q: 'Are these properties cheaper than market price?',
    a: 'Reserve prices are set by banks based on the outstanding loan amount and an independent valuation. They are often below prevailing market prices, but not always. Buyers should do their own due diligence.',
  },
  {
    q: 'What is EMD (Earnest Money Deposit)?',
    a: 'EMD is a refundable security deposit (typically 10% of reserve price) paid upfront to participate in the auction. It is returned to unsuccessful bidders and adjusted against the sale price for the winner.',
  },
  {
    q: 'Is AuctionProperties.in the auctioneer?',
    a: 'No. We are a listing and information platform only. All auctions are conducted by the respective banks. You must register directly with the bank to participate in any auction.',
  },
  {
    q: 'What legal checks should I do before bidding?',
    a: 'You should verify encumbrance on the property, check for any existing tenants, confirm the property is not under any court stay order, and consult a property lawyer. Auction purchases are typically "as-is" with no recourse.',
  },
]

export default function HowItWorksPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-12">
      <div className="text-center mb-12">
        <h1 className="text-3xl font-bold text-gray-900">How It Works</h1>
        <p className="mt-3 text-gray-500 max-w-xl mx-auto">
          Find and participate in bank auction properties in 4 simple steps
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-16">
        {STEPS.map(({ step, title, icon, desc }) => (
          <div key={step} className="card p-6 flex gap-4">
            <div className="flex-shrink-0">
              <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center text-2xl">
                {icon}
              </div>
            </div>
            <div>
              <p className="text-xs font-bold text-primary/60 uppercase tracking-widest mb-1">Step {step}</p>
              <h3 className="text-base font-bold text-gray-900 mb-2">{title}</h3>
              <p className="text-sm text-gray-600 leading-relaxed">{desc}</p>
            </div>
          </div>
        ))}
      </div>

      <h2 className="text-2xl font-bold text-gray-900 mb-6">Frequently Asked Questions</h2>
      <div className="space-y-4 mb-10">
        {FAQS.map(({ q, a }) => (
          <div key={q} className="card p-5">
            <h3 className="text-sm font-semibold text-gray-900 mb-2">{q}</h3>
            <p className="text-sm text-gray-600 leading-relaxed">{a}</p>
          </div>
        ))}
      </div>

      <div className="text-center">
        <Link to="/properties" className="btn-primary inline-flex px-8 py-3">Browse Properties</Link>
        <p className="mt-3 text-sm text-gray-400">
          More questions? <Link to="/contact" className="text-primary hover:underline">Contact us</Link>
        </p>
      </div>
    </div>
  )
}
