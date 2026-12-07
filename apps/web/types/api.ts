import { z } from "zod"

export const AccessModeSchema = z.enum(["open", "borrowable", "subscription"])
export type AccessMode = z.infer<typeof AccessModeSchema>

export const LennyRecordSchema = z.object({
  id: z.number(),
  openlibrary_edition: z.number(),
  encrypted: z.boolean(), // read-only; access_mode is the field to read and write
  access_mode: AccessModeSchema.optional(),
  formats: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
  is_borrowable: z.boolean(),
  is_readable: z.boolean(),
  is_lendable: z.boolean(),
  available_copies: z.number(),
  loan_duration_days: z.number().nullable().optional(),
  // Set while the book is archived: hidden from patrons, files and history kept.
  archived_at: z.string().nullable().optional()
})
export type LennyRecord = z.infer<typeof LennyRecordSchema>

export const LennyBookSchema = z.object({
  olid: z.string(),
  title: z.string(),
  author_name: z.array(z.string()),
  cover_i: z.number().optional(),
  lenny: LennyRecordSchema
})
export type LennyBook = z.infer<typeof LennyBookSchema>

// GET /admin/items/search — a deliberately lean, live-only result (no cover,
// no copies/loan-duration, no offset/sort). Good for a live-as-you-type search
// box; full detail/edit still goes through the regular LennyBook shape.
export const AdminItemSearchResultSchema = z.object({
  id: z.number(),
  edition_key: z.string(),
  title: z.string(),
  author: z.string().nullable().optional(),
  encrypted: z.boolean(),
  formats: z.string(),
  created_at: z.string(),
  available_copies: z.number().optional(),
  num_lendable_total: z.number().optional()
})
export type AdminItemSearchResult = z.infer<typeof AdminItemSearchResultSchema>

export const AdminItemSearchResponseSchema = z.object({
  items: z.array(AdminItemSearchResultSchema),
  total: z.number(),
  limit: z.number(),
  // true = OL didn't actually respond, empty items can't be trusted as "no matches".
  ol_unavailable: z.boolean().optional().default(false)
})
export type AdminItemSearchResponse = z.infer<typeof AdminItemSearchResponseSchema>

export const ApiErrorSchema = z.object({
  message: z.string(),
  code: z.string().optional(),
  status: z.number().optional()
})
export class ApiError extends Error {
  status?: number
  code?: string
  constructor(message: string, status?: number, code?: string) {
    super(message)
    this.name = "ApiError"
    this.status = status
    this.code = code
  }
}

export const OLStatusSchema = z.object({
  logged_in: z.boolean(),
  username: z.string().nullish(),
  email: z.string().nullish(),
  s3_key_status: z.string().nullish(),
  last_auth: z.string().nullish(),
  lending_mode: z.string().nullish()
})
export type OLStatus = z.infer<typeof OLStatusSchema>

export const LendingModeSchema = z.enum(["none", "ol", "external"])
export type LendingMode = z.infer<typeof LendingModeSchema>

export const ExternalAuthConfigSchema = z.object({
  enabled: z.boolean().optional().default(false),
  is_configured: z.boolean().optional().default(false),
  is_ready: z.boolean().optional().default(false),
  client_id: z.string().optional(),
  client_secret_set: z.boolean().optional(),
  discovery_url: z.string().optional(),
  redirect_uri: z.string().optional(),
  scopes: z.union([z.array(z.string()), z.string()]).optional(),
  flow: z.literal("pkce").optional()
})
export type ExternalAuthConfig = z.infer<typeof ExternalAuthConfigSchema>

export const AuthModeConfigSchema = z.object({
  lending_mode: LendingModeSchema,
  ol_ready: z.boolean(),
  external_auth_ready: z.boolean(),
  ia_auth_enabled: z.boolean().optional()
})
export type AuthModeConfig = z.infer<typeof AuthModeConfigSchema>

export const AdminLoanSchema = z.object({
  id: z.number(),
  user_identifier: z.string().nullable().optional(),
  book_title: z.string().nullable().optional(),
  edition_key: z.string().nullable().optional(),
  borrowed_at: z.string().nullable().optional(),
  due_at: z.string().nullable().optional(),
  returned_at: z.string().optional().nullable(),
  status: z.enum(["active", "returned", "overdue"]),
  // The book was deleted from the library; the loan stays in the history.
  book_archived: z.boolean().optional(),
})
export type AdminLoan = z.infer<typeof AdminLoanSchema>

export const HealthStatusSchema = z.object({
  status: z.string(),
  uptime_seconds: z.number(),
  database: z.string(),
  redis: z.string(),
  version: z.string()
})
export type HealthStatus = z.infer<typeof HealthStatusSchema>

export const LoanLimitsConfigSchema = z.object({
  max_concurrent_loans: z.number(),
  max_loan_duration_days: z.number(),
  max_renewals: z.number(),
  renewal_duration_days: z.number()
})
export type LoanLimitsConfig = z.infer<typeof LoanLimitsConfigSchema>

export const ProvidersConfigSchema = z.object({
  sirsi_enabled: z.boolean(),
  sirsi_base_url: z.string(),
  sirsi_client_id: z.string(),
  briet_enabled: z.boolean(),
  briet_endpoint: z.string(),
  briet_api_key: z.string()
})
export type ProvidersConfig = z.infer<typeof ProvidersConfigSchema>

// POST /admin/items/{delete,archive,restore}: the done list is named after the action.
export const BulkDeleteResponseSchema = z.object({
  deleted: z.array(z.number()).optional(),
  archived: z.array(z.number()).optional(),
  restored: z.array(z.number()).optional(),
  not_found: z.array(z.number()),
  failed: z.record(z.string(), z.string()),
  invalid: z.array(z.string())
})
export type BulkDeleteResponse = z.infer<typeof BulkDeleteResponseSchema>

export const CreateLoanResponseSchema = z.object({
  id: z.number(),
  item_id: z.number(),
  openlibrary_edition: z.number(),
  due_date: z.string().nullable().optional()
})
export type CreateLoanResponse = z.infer<typeof CreateLoanResponseSchema>

export const PaginatedAdminLoansSchema = z.object({
  items: z.array(AdminLoanSchema),
  total: z.number(),
  limit: z.number(),
  offset: z.number()
})
export type PaginatedAdminLoans = z.infer<typeof PaginatedAdminLoansSchema>

export const BrietBookSchema = z.object({
  olid: z.number(),
  url: z.string(),
  title: z.string().nullable().optional()
})
export type BrietBook = z.infer<typeof BrietBookSchema>

export const BrietRedeemResultSchema = z.object({
  code: z.string(),
  count: z.number(),
  books: z.array(BrietBookSchema)
})
export type BrietRedeemResult = z.infer<typeof BrietRedeemResultSchema>

// Server-side ingestion progress, written by whichever importer produced the
// book. Distinct from the browser-side upload queue in use-upload-jobs.
export const ImportJobSchema = z.object({
  source: z.string().nullable().optional(), // null for books that came in through the batch import
  olid: z.number(),
  title: z.string().nullable().optional(),
  status: z.enum(["pending", "downloading", "done", "failed"]),
  error: z.string().nullable().optional(),
  updated_at: z.string().nullable().optional()
})
export type ImportJob = z.infer<typeof ImportJobSchema>

export const ImportsResponseSchema = z.object({
  imports: z.array(ImportJobSchema)
})
export type ImportsResponse = z.infer<typeof ImportsResponseSchema>

export const OAuth2ClientSchema = z.object({
  client_id: z.string(),
  name: z.string(),
  redirect_uris: z.array(z.string()),
  scopes: z.array(z.string()),
  is_confidential: z.boolean(),
  status: z.enum(["active", "disabled"]),
  is_default: z.boolean(),
  created_at: z.string()
})
export type OAuth2Client = z.infer<typeof OAuth2ClientSchema>

// Where a developer points their app: OAuth2 / OIDC endpoints of this node.
export const OAuth2ConnectionSchema = z.object({
  issuer: z.string(),
  discovery_url: z.string(),
  authorization_endpoint: z.string(),
  token_endpoint: z.string(),
  revocation_endpoint: z.string(),
  grant_types: z.array(z.string()),
  pkce_method: z.string()
})
export type OAuth2Connection = z.infer<typeof OAuth2ConnectionSchema>

export const OAuth2ClientListSchema = z.object({
  clients: z.array(OAuth2ClientSchema),
  available_scopes: z.array(z.object({ name: z.string(), description: z.string() })),
  connection: OAuth2ConnectionSchema.optional()
})
export type OAuth2ClientList = z.infer<typeof OAuth2ClientListSchema>

// POST /admin/oauth2/clients — client_secret is shown once (null for public apps).
export const OAuth2ClientCreatedSchema = OAuth2ClientSchema.extend({
  client_secret: z.string().nullable().optional()
})
export type OAuth2ClientCreated = z.infer<typeof OAuth2ClientCreatedSchema>

// PATCH /admin/oauth2/clients/{id}: the updated client plus how many sign-ins were ended.
export const OAuth2ClientUpdatedSchema = OAuth2ClientSchema.extend({
  revoked_tokens: z.number().optional()
})
export type OAuth2ClientUpdated = z.infer<typeof OAuth2ClientUpdatedSchema>

// POST /admin/oauth2/clients/{id}/rotate-secret: the new secret is shown once.
export const OAuth2SecretRotatedSchema = z.object({
  client_id: z.string(),
  client_secret: z.string()
})

// GET /admin/me and the rows of GET /admin/librarians.
export const LibrarianSchema = z.object({
  id: z.number(),
  username: z.string(),
  // The server is adding these; until it does, display falls back to the username.
  name: z.string().nullable().optional(),
  display_name: z.string().nullish(),
  email: z.string().nullable(),
  is_super: z.boolean(),
  disabled: z.boolean(),
  created_at: z.string()
})
export type Librarian = z.infer<typeof LibrarianSchema>

export const LibrarianListSchema = z.object({ librarians: z.array(LibrarianSchema) })
export type LibrarianList = z.infer<typeof LibrarianListSchema>

/** A book's access mode. Servers from before subscriptions send only `encrypted`. */
export const accessModeOf = (r: { encrypted: boolean; access_mode?: AccessMode }): AccessMode =>
  r.access_mode ?? (r.encrypted ? "borrowable" : "open")

// GET/PUT /admin/settings/ghost. Sent with no-store: it carries the webhook secret.
export const GhostSettingsSchema = z.object({
  site_url: z.string().nullable(),
  allowed_tier_ids: z.array(z.string()),
  seen_tiers: z.array(z.object({ id: z.string(), members: z.number(), name: z.string().nullable().optional() })).default([]),
  tier_names: z.record(z.string(), z.string().nullable()).default({}), // every tier on the site; empty when Lenny can't read them
  snippet: z.string().nullable(), // null until a site URL is saved
  webhook_url: z.string(),
  webhook_secret: z.string().nullable(),
  last_webhook_at: z.string().nullable().optional(),
  // Setup proof. Older servers omit them (undefined = can't tell); null = not yet.
  last_launch_at: z.string().nullable().optional(), // a member last opened a book from Ghost
  snippet_installed: z.boolean().nullable().optional(), // the current code was found on the site
  snippet_stale: z.boolean().nullable().optional(), // an older copy is on the site too
  lease_hours: z.number().default(24),
  enabled: z.boolean().default(true), // off pauses Ghost reads; site, tiers and passes stay. Older servers omit it.
})
export type GhostSettings = z.infer<typeof GhostSettingsSchema>

// GET /admin/stats/subscriptions?from&to
export const SubscriptionStatsSchema = z.object({
  totals: z.object({ books_read: z.number(), patrons: z.number(), opens: z.number(), active_now: z.number() }),
  by_day: z.array(z.object({ date: z.string(), books_read: z.number(), patrons: z.number(), opens: z.number() })),
  devices: z.array(z.object({ device_class: z.string(), patrons: z.number(), opens: z.number() })),
  // Older servers omit these. previous: the same totals for the equally long period just before.
  previous: z.object({ books_read: z.number(), patrons: z.number(), opens: z.number() }).optional(),
  readers: z.object({ new: z.number(), returning: z.number() }).optional(), // first read ever in the period, or before it
})
export type SubscriptionStats = z.infer<typeof SubscriptionStatsSchema>

// GET /admin/stats/subscriptions/books?from&to&page&page_size&sort
export const SubscriptionBookStatsSchema = z.object({
  items: z.array(
    z.object({ olid: z.union([z.string(), z.number()]), title: z.string().nullable(), patrons: z.number(), opens: z.number(), last_read: z.string().nullable(), archived: z.boolean().optional() })
  ),
  total: z.number(),
})
export type SubscriptionBookStats = z.infer<typeof SubscriptionBookStatsSchema>

// GET /admin/dashboard: one summary for the home page. A part the server couldn't read comes back null.
const ServiceStatusSchema = z.enum(["ok", "down"])
export const DashboardSchema = z.object({
  books: z.object({ total: z.number(), open: z.number(), borrowable: z.number(), subscription: z.number() }).nullable(),
  loans: z.object({ active: z.number(), overdue: z.number(), started_30d: z.number() }).nullable(),
  imports: z.object({ pending: z.number(), failed: z.number() }).nullable(),
  health: z
    .object({ database: ServiceStatusSchema, storage: ServiceStatusSchema, reader: ServiceStatusSchema, version: z.string() })
    .nullable(),
})
export type Dashboard = z.infer<typeof DashboardSchema>

// GET /admin/subscriptions: active Ghost passes. `member` is a short id from the email hash, never the email.
export const SubscriptionPassSchema = z.object({
  id: z.number(),
  member: z.string(),
  provider: z.string(),
  tier_ids: z.array(z.string()),
  tiers: z.array(z.object({ id: z.string(), name: z.string().nullable() })).optional(), // null name: Lenny couldn't read it
  expires_at: z.string(),
  renewed_at: z.string().nullable(),
})
export type SubscriptionPass = z.infer<typeof SubscriptionPassSchema>
export const SubscriptionPassListSchema = z.object({ items: z.array(SubscriptionPassSchema), total: z.number() })
export type SubscriptionPassList = z.infer<typeof SubscriptionPassListSchema>

// GET /admin/stats/loans?from&to: loans per day for the dashboard chart (days without loans may be missing).
export const LoanStatsSchema = z.object({
  by_day: z.array(z.object({ date: z.string(), started: z.number(), returned: z.number() })),
})
export type LoanStats = z.infer<typeof LoanStatsSchema>
