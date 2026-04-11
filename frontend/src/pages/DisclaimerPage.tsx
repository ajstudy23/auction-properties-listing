export default function DisclaimerPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-12">
      <h1 className="text-3xl font-bold text-gray-900 mb-2">Disclaimer</h1>
      <p className="text-gray-400 text-sm mb-8">Please read this carefully before using the Platform</p>

      <div className="space-y-6 text-sm text-gray-700 leading-relaxed">
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-5 py-4">
          <p className="text-sm font-semibold text-amber-800">Important Notice</p>
          <p className="text-sm text-amber-700 mt-1">
            AuctionProperties.in is an information platform only. We do not conduct auctions, facilitate
            property transactions, or provide legal or financial advice. Always consult qualified professionals
            before participating in any bank auction.
          </p>
        </div>

        <section>
          <h2 className="text-base font-bold text-gray-900 mb-2">Not Financial or Legal Advice</h2>
          <p>Nothing on this Platform constitutes financial, legal, investment, or taxation advice. Information about properties, auction procedures, or market conditions is provided for general information only. Always consult a qualified lawyer and financial advisor before making any investment decision.</p>
        </section>

        <section>
          <h2 className="text-base font-bold text-gray-900 mb-2">No Warranty on Listings</h2>
          <p>All property listings are sourced from publicly available bank auction notices. We do not independently verify property titles, encumbrances, physical condition, or legal status. Auction dates, reserve prices, and other details may change without notice. AuctionProperties.in makes no representation as to the accuracy, completeness, or currentness of any listing.</p>
        </section>

        <section>
          <h2 className="text-base font-bold text-gray-900 mb-2">Buyer Beware (Caveat Emptor)</h2>
          <p>Bank auction properties are typically sold on an "as-is, where-is" basis. The buyer is responsible for independently verifying all aspects of the property. We strongly recommend:</p>
          <ul className="list-disc list-inside space-y-1 mt-2">
            <li>Physical inspection of the property before bidding</li>
            <li>Independent legal title verification and encumbrance check</li>
            <li>Consultation with a property lawyer</li>
            <li>Understanding all costs involved (stamp duty, taxes, maintenance arrears)</li>
            <li>Verifying there are no court stay orders on the auction</li>
          </ul>
        </section>

        <section>
          <h2 className="text-base font-bold text-gray-900 mb-2">Third-Party Links</h2>
          <p>Links to bank auction portals and other third-party websites are provided for convenience. We have no control over and take no responsibility for the content, accuracy, or practices of any third-party websites.</p>
        </section>

        <section>
          <h2 className="text-base font-bold text-gray-900 mb-2">Limitation of Liability</h2>
          <p>AuctionProperties.in and its operators shall not be liable for any loss, damage, or expense arising from reliance on information on this Platform, participation in any auction, or any decision made based on information accessed through this Platform.</p>
        </section>
      </div>
    </div>
  )
}
