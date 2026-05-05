import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import clsx from 'clsx'

const FAQS = [
  {
    category: 'General',
    items: [
      { q: 'What is PrimeAuctionAdvisory?', a: 'PrimeAuctionAdvisory is a listing platform that aggregates bank auction property notices from across India. We make it easy to discover, track, and enquire about properties being auctioned by banks and financial institutions.' },
      { q: 'Is it free to browse properties?', a: 'Yes, browsing all property listings is completely free. Creating a free account gives you additional features like saving properties, receiving search alerts, and downloading auction documents.' },
      { q: 'Are these properties verified?', a: 'Properties are listed based on official bank auction notices. We verify the source of each listing, but buyers are strongly advised to conduct their own due diligence before participating in any auction.' },
    ],
  },
  {
    category: 'Auctions',
    items: [
      { q: 'What is a bank auction property?', a: 'When a borrower defaults on a secured loan, the bank can auction the mortgaged property under SARFAESI Act 2002, through the Debt Recovery Tribunal (DRT), or through other legal mechanisms to recover the outstanding amount.' },
      { q: 'What is SARFAESI?', a: 'The Securitisation and Reconstruction of Financial Assets and Enforcement of Security Interest (SARFAESI) Act, 2002 empowers banks and financial institutions to auction residential or commercial properties pledged as collateral by defaulting borrowers without court intervention.' },
      { q: 'What is EMD and is it refundable?', a: 'EMD (Earnest Money Deposit) is a refundable security deposit paid to participate in an auction — typically 10% of the reserve price. It is refunded to unsuccessful bidders within a specified period and adjusted against the sale price if you win.' },
      { q: 'Can I inspect the property before bidding?', a: 'Banks generally allow property inspection on scheduled dates, typically mentioned in the auction notice. You should contact the concerned bank branch directly to arrange a visit.' },
    ],
  },
  {
    category: 'Legal & Due Diligence',
    items: [
      { q: 'What legal checks should I do before bidding?', a: 'At minimum: check the property title, verify encumbrances (prior mortgages or dues), check for stay orders in any court, confirm existing tenants/occupants, and consult a property lawyer. Auction purchases are typically "as-is" and "where-is" with no recourse after payment.' },
      { q: 'What happens if the property has existing tenants?', a: 'Eviction of sitting tenants after an auction purchase is the buyer\'s responsibility and can be a lengthy legal process. Always check occupancy status before bidding.' },
      { q: 'Are there any other charges beyond the auction price?', a: 'Yes — you will typically need to pay stamp duty and registration charges on the sale certificate, any outstanding property taxes, society maintenance arrears, and applicable GST (if commercial). Factor these into your total cost estimate.' },
    ],
  },
  {
    category: 'Account & Platform',
    items: [
      { q: 'Why should I create an account?', a: 'A free account lets you save properties to a watchlist, set up email alerts for new matching listings, access and download auction documents, and send enquiries about specific properties.' },
      { q: 'How do I submit a property (for brokers)?', a: 'If you are a registered broker on our platform, you can submit property details for review via the broker dashboard. Our team will review and publish the listing within 24 hours.' },
      { q: 'How do I contact support?', a: 'You can reach us at hello@primeauctionadvisory.com or use the contact form on our Contact page. We respond within 24 hours on business days.' },
    ],
  },
]

function FAQItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="border-b border-gray-100 last:border-0">
      <button
        className="flex w-full items-center justify-between gap-4 py-4 text-left text-sm font-medium text-gray-900 hover:text-primary transition-colors"
        onClick={() => setOpen(o => !o)}
      >
        <span>{q}</span>
        <ChevronDown className={clsx('h-4 w-4 flex-shrink-0 text-gray-400 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <p className="pb-4 text-sm text-gray-600 leading-relaxed">{a}</p>
      )}
    </div>
  )
}

export default function FaqPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-12">
      <h1 className="text-3xl font-bold text-gray-900 mb-2">FAQ</h1>
      <p className="text-gray-500 mb-10">Answers to the most common questions about bank auction properties</p>

      <div className="space-y-8">
        {FAQS.map(({ category, items }) => (
          <div key={category}>
            <h2 className="text-xs font-bold uppercase tracking-widest text-primary mb-3">{category}</h2>
            <div className="card px-5">
              {items.map(item => <FAQItem key={item.q} {...item} />)}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
