export default function ContactPage() {
  return (
    <div className="max-w-2xl mx-auto px-4 py-12">
      <h1 className="text-3xl font-bold text-gray-900 mb-2">Contact Us</h1>
      <p className="text-gray-500 mb-10">Have a question or want to list a property? Get in touch.</p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-10">
        {[
          { icon: '📧', title: 'Email', detail: 'hello@primeauctionadvisory.com', sub: 'We respond within 24 hours' },
          { icon: '🕐', title: 'Support Hours', detail: 'Mon – Sat', sub: '10 AM – 6 PM IST' },
        ].map(({ icon, title, detail, sub }) => (
          <div key={title} className="card p-5 flex gap-4 items-start">
            <span className="text-2xl">{icon}</span>
            <div>
              <p className="text-xs text-gray-400 uppercase tracking-wide font-semibold">{title}</p>
              <p className="text-sm font-semibold text-gray-900 mt-0.5">{detail}</p>
              <p className="text-xs text-gray-500 mt-0.5">{sub}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="card p-6">
        <h2 className="text-base font-semibold text-gray-900 mb-4">Send a Message</h2>
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); alert('Thank you! We will get back to you shortly.') }}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Your Name</label>
              <input className="input" type="text" placeholder="Raj Kumar" required />
            </div>
            <div>
              <label className="label">Email</label>
              <input className="input" type="email" placeholder="you@example.com" required />
            </div>
          </div>
          <div>
            <label className="label">Subject</label>
            <input className="input" type="text" placeholder="e.g. Question about a property listing" required />
          </div>
          <div>
            <label className="label">Message</label>
            <textarea className="input min-h-[120px] resize-y" placeholder="Your message…" required />
          </div>
          <button type="submit" className="btn-primary w-full sm:w-auto px-8">Send Message</button>
        </form>
      </div>
    </div>
  )
}
