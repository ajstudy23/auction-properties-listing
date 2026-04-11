/** Format a number as Indian Rupees (₹1,23,456) */
export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount)
}

/** Humanise large amounts: ₹45 L, ₹1.2 Cr */
export function formatINRShort(amount: number): string {
  if (amount >= 1_00_00_000) return `₹${(amount / 1_00_00_000).toFixed(1)} Cr`
  if (amount >= 1_00_000)    return `₹${(amount / 1_00_000).toFixed(1)} L`
  return formatINR(amount)
}

/** Format ISO date as "15 May 2026" */
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'long', year: 'numeric',
  })
}

/** Days until auction date */
export function daysUntil(dateStr: string): number {
  const today   = new Date()
  const auction = new Date(dateStr)
  const diff    = auction.getTime() - today.getTime()
  return Math.ceil(diff / (1000 * 60 * 60 * 24))
}

/** "in 12 days" / "Yesterday" / "Today" */
export function relativeAuctionDate(dateStr: string): string {
  const days = daysUntil(dateStr)
  if (days < 0)  return `Auction was ${Math.abs(days)} days ago`
  if (days === 0) return 'Auction is today'
  if (days === 1) return 'Auction tomorrow'
  if (days <= 30) return `Auction in ${days} days`
  return `Auction on ${formatDate(dateStr)}`
}

/** Slugify a string for URLs */
export function slugify(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .trim()
}

/** Capitalise first letter of each word */
export function titleCase(str: string): string {
  return str.replace(/\b\w/g, (c) => c.toUpperCase())
}

/** WhatsApp share link for a property */
export function whatsappShareUrl(propertyUrl: string, title: string): string {
  const text = encodeURIComponent(`Check out this bank auction property: ${title}\n${propertyUrl}`)
  return `https://wa.me/?text=${text}`
}
