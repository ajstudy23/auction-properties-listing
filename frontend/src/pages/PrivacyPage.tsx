export default function PrivacyPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-12">
      <h1 className="text-3xl font-bold text-gray-900 mb-2">Privacy Policy</h1>
      <p className="text-gray-400 text-sm mb-8">Last updated: April 2026</p>

      <div className="space-y-6 text-sm text-gray-700 leading-relaxed">
        <section>
          <h2 className="text-base font-bold text-gray-900 mb-2">1. Information We Collect</h2>
          <p>We collect information you provide directly (name, email, phone number, role), usage data (pages visited, searches performed), and technical data (IP address, browser type, device).</p>
        </section>

        <section>
          <h2 className="text-base font-bold text-gray-900 mb-2">2. How We Use Your Information</h2>
          <ul className="list-disc list-inside space-y-1">
            <li>To provide and improve the Platform</li>
            <li>To send search alerts and property notifications (only if you opt in)</li>
            <li>To respond to your enquiries</li>
            <li>To prevent fraud and ensure security</li>
            <li>To comply with legal obligations</li>
          </ul>
        </section>

        <section>
          <h2 className="text-base font-bold text-gray-900 mb-2">3. Data Sharing</h2>
          <p>We do not sell your personal data. We may share data with: AWS (cloud infrastructure), analytics providers, and law enforcement when legally required.</p>
        </section>

        <section>
          <h2 className="text-base font-bold text-gray-900 mb-2">4. Data Retention</h2>
          <p>We retain your account data for as long as your account is active. Enquiry and saved property data is retained for 2 years. You may request deletion of your account and data at any time.</p>
        </section>

        <section>
          <h2 className="text-base font-bold text-gray-900 mb-2">5. Your Rights</h2>
          <p>Under applicable Indian data protection laws, you have the right to access, correct, or delete your personal data. Contact us at <a href="mailto:hello@primeauctionadvisory.com" className="text-primary hover:underline">hello@primeauctionadvisory.com</a> to exercise these rights.</p>
        </section>

        <section>
          <h2 className="text-base font-bold text-gray-900 mb-2">6. Cookies</h2>
          <p>We use essential cookies for authentication and session management, and analytics cookies to understand platform usage. You can disable cookies in your browser, but some features may not work correctly.</p>
        </section>

        <section>
          <h2 className="text-base font-bold text-gray-900 mb-2">7. Contact</h2>
          <p>For privacy-related enquiries, contact <a href="mailto:hello@primeauctionadvisory.com" className="text-primary hover:underline">hello@primeauctionadvisory.com</a>.</p>
        </section>
      </div>
    </div>
  )
}
