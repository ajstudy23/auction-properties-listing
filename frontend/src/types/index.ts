// ── API response envelope ─────────────────────────────────────────────────────

export interface ApiResponse<T> {
  success: boolean
  data: T
  meta: { total_count: number | null; next_page_token: string | null }
}

// ── Property ──────────────────────────────────────────────────────────────────

export type PropertyStatus   = 'draft' | 'pending' | 'active' | 'archived' | 'expired'
export type PropertyType     = 'residential' | 'commercial' | 'industrial' | 'land' | 'vehicle' | 'other'
export type AuctionMode      = 'physical' | 'online' | 'sarfaesi'

export interface PropertyDocument {
  key:         string
  name:        string
  doc_type:    string
  uploaded_at: string
}

export interface Property {
  property_id:          string
  title:                string
  description?:         string
  property_type:        PropertyType
  sub_type?:            string
  bank_name:            string
  bank_slug:            string
  branch_name?:         string
  branch_address?:      string
  contact_person?:      string
  contact_phone?:       string
  drt_case_ref?:        string
  address?:             string  // server omits this for non-admin viewers
  pincode:              string
  city:                 string
  city_slug:            string
  state:                string
  state_code:           string
  latitude?:            number
  longitude?:           number
  reserve_price:        number
  emd_amount?:          number
  market_price?:        number
  expected_monthly_rent?: number
  auction_date:         string
  auction_time?:        string
  auction_mode:         AuctionMode
  auction_platform_url?: string
  area_sqft?:           number
  floor?:               number
  property_age_years?:  number
  possession_status?:   string
  status:               PropertyStatus
  images:               string[]
  videos:               string[]
  documents:            PropertyDocument[]
  view_count:           number
  created_at:           string
  updated_at:           string
}

// ── Filters ───────────────────────────────────────────────────────────────────

export interface PropertyFilters {
  state?:             string
  city?:              string
  type?:              PropertyType
  bank?:              string
  min_price?:         number
  max_price?:         number
  auction_date_from?: string
  auction_date_to?:   string
  buying_timeline?:   'immediate' | 'near_term' | 'planning'
  auction_mode?:      AuctionMode
  sort_by?:           'auction_date' | 'price_asc' | 'price_desc' | 'newest'
  limit?:             number
  page_token?:        string
}

// ── User ──────────────────────────────────────────────────────────────────────

export type UserRole = 'RETAIL_BUYER' | 'BROKER' | 'INVESTOR' | 'ADMIN' | 'SUPER_ADMIN'

export interface UserProfile {
  user_id:    string
  email:      string
  phone?:     string
  full_name?: string
  role:       UserRole
  city?:      string
  state?:     string
  is_active:  boolean
  created_at: string
}

// ── Enquiry ───────────────────────────────────────────────────────────────────

export type EnquiryStatus = 'new' | 'read' | 'responded' | 'closed'

export interface Enquiry {
  enquiry_id:   string
  user_id:      string
  property_id:  string
  message:      string
  status:       EnquiryStatus
  admin_notes?: string
  created_at:   string
  updated_at:   string
  // Enriched by admin API
  user_name?:   string
  user_email?:  string
  user_phone?:  string
}

// ── Submission ────────────────────────────────────────────────────────────────

export type SubmissionStatus = 'draft' | 'pending' | 'approved' | 'rejected'

export interface Submission {
  submission_id:       string
  broker_id:           string
  raw_property_data:   Partial<Property>
  status:              SubmissionStatus
  admin_notes?:        string
  linked_property_id?: string
  created_at:          string
  updated_at:          string
}

// ── Alert ─────────────────────────────────────────────────────────────────────

export interface Alert {
  alert_id:   string
  user_id:    string
  name:       string
  filters:    Partial<PropertyFilters>
  is_active:  boolean
  frequency:  'instant' | 'daily' | 'weekly'
  created_at: string
  updated_at: string
}
