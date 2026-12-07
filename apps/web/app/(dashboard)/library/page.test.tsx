// @ts-nocheck
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { QueryClientProvider } from "@tanstack/react-query"
import LibraryPage from "./page"
import { fetchAdmin } from "@/lib/api-client"
import { queryClient } from "@/lib/query-client"

jest.mock("@/lib/api-client", () => ({
  fetchAdmin: jest.fn(),
  handleApiResponse: jest.fn((res) => res.json()),
}))
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (s: string, o?: Record<string, unknown>) => s.replace(/{{(\w+)}}/g, (_, k) => String(o?.[k])) }),
}))
jest.mock("sonner", () => ({ toast: { error: jest.fn(), success: jest.fn() } }))
jest.mock("@/components/library/LibraryLinksBar", () => ({ LibraryLinksBar: () => null }))
// The card itself is tested on its own; here it only needs a title and a select box.
jest.mock("@/components/BookCard", () => ({
  BOOK_GRID: "",
  BookCardSkeleton: () => null,
  BookCard: ({ book, selectMode, selected, onSelectChange }) => (
    <div data-testid="book">
      {book.title}
      {selectMode && <input type="checkbox" aria-label={`Select ${book.title}`} checked={selected} onChange={(e) => onSelectChange(e.target.checked)} />}
    </div>
  ),
}))

const record = (olid, extra = {}) => ({
  id: olid, openlibrary_edition: olid, encrypted: false, formats: "EPUB",
  created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z",
  is_borrowable: false, is_readable: true, is_lendable: false, available_copies: 1, archived_at: null, ...extra,
})
const members = { title: "Members Book", access_mode: "subscription", lenny: record(1, { access_mode: "subscription" }) }
const open = { title: "Open Book", access_mode: "open", lenny: record(2, { access_mode: "open" }) }
const archived = { title: "Archived Book", access_mode: "borrowable", lenny: record(3, { encrypted: true, archived_at: "2026-12-07T10:00:00Z" }) }

const ok = (body) => Promise.resolve({ ok: true, json: () => Promise.resolve(body) })
// The server splits the books: the library without `archived`, the archived books with `archived=true`.
const serve = ({ live = { 1: members, 2: open }, gone = { 3: archived } } = {}) =>
  fetchAdmin.mockImplementation((path, init) => {
    if (init?.method === "POST") {
      const ids = JSON.parse(init.body).book_ids.map((o) => Number(o.slice(2, -1)))
      const key = path === "items/restore" ? "restored" : path === "items/archive" ? "archived" : "deleted"
      return ok({ [key]: ids, not_found: [], failed: {}, invalid: [] })
    }
    return ok(path.includes("archived=true") ? gone : live)
  })
const listCalls = () => fetchAdmin.mock.calls.map(([p]) => p).filter((p) => p.startsWith("items?"))
const titles = () => screen.queryAllByTestId("book").map((b) => b.textContent)
const renderPage = () => render(<QueryClientProvider client={queryClient}><LibraryPage /></QueryClientProvider>)
const openArchived = () => fireEvent.mouseDown(screen.getByRole("tab", { name: /Archived/ }))

beforeEach(() => {
  jest.clearAllMocks()
  queryClient.clear()
})

it("lists the live library, members-only books included, and never the archived ones", async () => {
  serve()
  renderPage()
  await screen.findByText("Members Book")
  expect(titles()).toEqual(["Members Book", "Open Book"])
  expect(listCalls().every((p) => !p.includes("archived"))).toBe(true)
  expect(screen.getByRole("tab", { name: "Library" })).toHaveAttribute("aria-selected", "true")
})

it("lists only archived books in the Archived tab, never a live members-only book", async () => {
  serve()
  renderPage()
  await screen.findByText("Members Book")
  openArchived()
  await screen.findByText("Archived Book")
  expect(titles()).toEqual(["Archived Book"])
  expect(listCalls().at(-1)).toContain("archived=true")
})

it("asks for the live library again when switching back from Archived", async () => {
  serve()
  renderPage()
  await screen.findByText("Members Book")
  openArchived()
  await screen.findByText("Archived Book")
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Library" }))
  await waitFor(() => expect(listCalls().at(-1)).not.toContain("archived"))
  await screen.findByText("Members Book")
})

it("says the Archived tab is empty when nothing is archived", async () => {
  serve({ gone: {} })
  renderPage()
  await screen.findByText("Members Book")
  openArchived()
  expect(await screen.findByText("No archived books")).toBeInTheDocument()
  expect(screen.getByText("Books you archive appear here. Restore one to put it back in your library.")).toBeInTheDocument()
})

it("archives a book only after the confirm, and it leaves the library", async () => {
  serve()
  renderPage()
  await screen.findByText("Members Book")
  fireEvent.click(screen.getByRole("button", { name: "Select" }))
  fireEvent.click(screen.getByLabelText("Select Open Book"))
  expect(screen.queryByRole("button", { name: "Restore" })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: "Archive" }))

  const dialog = await screen.findByRole("alertdialog")
  expect(within(dialog).getByText("Archive 1 books?")).toBeInTheDocument()
  expect(fetchAdmin).not.toHaveBeenCalledWith("items/archive", expect.anything())
  fireEvent.click(within(dialog).getByRole("button", { name: "Archive books" }))

  await waitFor(() => expect(fetchAdmin).toHaveBeenCalledWith("items/archive", expect.objectContaining({
    method: "POST", body: JSON.stringify({ book_ids: ["OL2M"] }),
  })))
  await waitFor(() => expect(titles()).toEqual(["Members Book"]))
})

it("restores from the Archived tab, which offers Restore instead of Archive", async () => {
  serve()
  renderPage()
  await screen.findByText("Members Book")
  openArchived()
  await screen.findByText("Archived Book")
  fireEvent.click(screen.getByRole("button", { name: "Select" }))
  fireEvent.click(screen.getByLabelText("Select Archived Book"))
  expect(screen.queryByRole("button", { name: "Archive" })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: "Restore" }))

  const dialog = await screen.findByRole("alertdialog")
  fireEvent.click(within(dialog).getByRole("button", { name: "Restore books" }))
  await waitFor(() => expect(fetchAdmin).toHaveBeenCalledWith("items/restore", expect.objectContaining({
    body: JSON.stringify({ book_ids: ["OL3M"] }),
  })))
})

it("warns before a permanent delete and sends nothing on cancel", async () => {
  serve()
  renderPage()
  await screen.findByText("Members Book")
  fireEvent.click(screen.getByRole("button", { name: "Select" }))
  fireEvent.click(screen.getByLabelText("Select Members Book"))
  fireEvent.click(screen.getByRole("button", { name: "Delete" }))

  const dialog = await screen.findByRole("alertdialog")
  expect(within(dialog).getByText(/This cannot be undone/)).toBeInTheDocument()
  fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }))
  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument())
  expect(fetchAdmin).not.toHaveBeenCalledWith("items/delete", expect.anything())
})

it("Refresh asks the server again and shows what changed, in either tab", async () => {
  serve()
  renderPage()
  await screen.findByText("Members Book")
  serve({ live: { 1: members } })
  fireEvent.click(screen.getByRole("button", { name: "Refresh" }))
  await waitFor(() => expect(titles()).toEqual(["Members Book"]))

  openArchived()
  await screen.findByText("Archived Book")
  serve({ gone: {} })
  fireEvent.click(screen.getByRole("button", { name: "Refresh" }))
  expect(await screen.findByText("No archived books")).toBeInTheDocument()
})
