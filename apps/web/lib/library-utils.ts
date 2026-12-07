import { AdminItemSearchResponse, AdminItemSearchResponseSchema, LennyBook } from "@/types/api"
import { fetchAdmin, handleApiResponse } from "@/lib/api-client"

export function parseItems(data: Record<string, any>): LennyBook[] {
  return Object.entries(data)
    .filter(([, item]) => item.lenny != null)
    .map(([rawId, item]) => ({
      olid: `OL${rawId}M`,
      title: item.title ?? "Unknown Title",
      author_name: item.author_name ?? [],
      cover_i: item.editions?.docs?.[0]?.cover_i,
      // The copy count and access mode arrive next to the record, not inside lenny{}; fold them in for the card and sheet.
      lenny: {
        ...item.lenny,
        available_copies: item.available_copies ?? item.lenny.available_copies,
        access_mode: item.access_mode ?? item.lenny.access_mode,
      },
    }))
}

// Bounded full-library fetch, shared across pages that need to look a book
// up by edition key (e.g. Active Loans linking a row to its book detail).
export async function fetchAllLibraryItems(archived = false): Promise<LennyBook[]> {
  const res = await fetchAdmin(`items?limit=500${archived ? "&archived=true" : ""}`)
  return handleApiResponse<Record<string, any>>(res).then(parseItems)
}

// Live-as-you-type search against GET /admin/items/search. q is required
// server-side (422 on blank) — callers must not call this with an empty query.
export async function fetchItemSearch(q: string, limit = 40): Promise<AdminItemSearchResponse> {
  const res = await fetchAdmin(`items/search?q=${encodeURIComponent(q)}&limit=${limit}`)
  const data = await handleApiResponse<unknown>(res)
  return AdminItemSearchResponseSchema.parse(data)
}

// loan.edition_key and book.olid aren't guaranteed to share the same
// "OL...M" formatting — compare on the numeric OLID only.
export function sameEdition(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false
  const digitsA = a.replace(/\D/g, "")
  const digitsB = b.replace(/\D/g, "")
  return digitsA.length > 0 && digitsA === digitsB
}
