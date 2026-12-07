"use client"

import { ReactNode, useCallback, useRef, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { Archive as ArchiveIcon, ArchiveRestore, BookOpen, Loader2, ChevronDown, Trash2, TriangleAlert } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Label } from "@workspace/ui/components/label"
import { Input } from "@workspace/ui/components/input"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetTrigger,
} from "@workspace/ui/components/sheet"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@workspace/ui/components/alert-dialog"
import { NativeSelect } from "@/components/NativeSelect"
import { BookInfoLoader } from "@/components/preload/BookInfo"
import { LinkField } from "@/components/library/LinkField"
import { GhostReadButton } from "@/components/library/GhostReadButton"
import { FIELD_HELP, FIELD_LABEL } from "@/components/code-field"
import { fetchAdmin, handleApiResponse } from "@/lib/api-client"
import { AccessMode, accessModeOf, ApiError, BulkDeleteResponse, BulkDeleteResponseSchema, LennyBook, LoanLimitsConfig, LoanLimitsConfigSchema, PaginatedAdminLoans, PaginatedAdminLoansSchema } from "@/types/api"
import { ACCESS_MODES, SUBSCRIPTIONS_DOC } from "@/lib/subscriptions"
import { LIBRARY_QUERY_KEY, removeBooksFromLibraryCache } from "@/lib/query-client"
import { useTranslation } from "react-i18next"

export function BookEditSheet({ book, children }: { book: LennyBook; children: ReactNode }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [detailsOpened, setDetailsOpened] = useState(false)
  // The book left the library behind our back (a 404): bring the list in step.
  const refetchLibrary = useCallback(() => queryClient.invalidateQueries({ queryKey: LIBRARY_QUERY_KEY }), [queryClient])
  const editionNumber = Number(book.olid.replace(/\D/g, "")) || null
  // An archived book can only be restored or deleted: its settings wait until it is back.
  const archived = !!book.lenny.archived_at
  const savedMode = accessModeOf(book.lenny)
  const [mode, setMode] = useState<AccessMode>(savedMode)
  const [loanDuration, setLoanDuration] = useState(
    book.lenny.loan_duration_days != null ? String(book.lenny.loan_duration_days) : ""
  )
  const [newEdition, setNewEdition] = useState("")
  const [reuploadFile, setReuploadFile] = useState<File | null>(null)
  const [confirmReturn, setConfirmReturn] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Cheap settings call (not the slow /admin/items) — used to cap the per-book
  // override so nobody can set a loan longer than the site's own global max.
  const { data: loanLimits } = useQuery({
    queryKey: ["loan-limits"],
    queryFn: async () => {
      const res = await fetchAdmin("settings/loan-limits")
      return handleApiResponse<LoanLimitsConfig>(res, LoanLimitsConfigSchema)
    },
    enabled: open,
    staleTime: 5 * 60_000,
  })
  // Only a borrowable book is lent: saving any other mode returns this book's active loans.
  const { data: activeLoans = 0 } = useQuery({
    queryKey: ["admin-loans", "book", book.olid],
    queryFn: async () => {
      const params = new URLSearchParams({ status: "active", item: book.olid, limit: "1" })
      return (await handleApiResponse<PaginatedAdminLoans>(await fetchAdmin(`loans?${params}`), PaginatedAdminLoansSchema)).total
    },
    enabled: open && mode !== "borrowable",
  })
  const returnsLoans = mode !== "borrowable" && activeLoans > 0

  const maxLoanDays = loanLimits?.max_loan_duration_days
  const loanDurationValue = loanDuration.trim() === "" ? null : Number(loanDuration)
  const loanDurationIsNegative = loanDurationValue !== null && loanDurationValue < 0
  const loanDurationExceedsMax =
    !!maxLoanDays && loanDurationValue !== null && loanDurationValue > maxLoanDays
  // The loan duration only applies to (and is only shown for) a borrowable book.
  const loanDurationInvalid = mode === "borrowable" && (loanDurationIsNegative || loanDurationExceedsMax)

  // One button, one mutation: settings (access mode/loan duration) always
  // apply; edition key and file reupload are optional add-ons layered onto
  // the same PATCH + (if a file was chosen) reupload call. Edition change
  // must land first so a reupload targets the item's final key.
  const save = useMutation({
    mutationFn: async () => {
      const trimmed = loanDuration.trim()
      const digits = newEdition.replace(/\D/g, "")
      const body: Record<string, unknown> = {
        access_mode: mode,
        loan_duration_days: trimmed === "" ? null : Number(trimmed),
      }
      if (digits) body.openlibrary_edition = Number(digits)

      const res = await fetchAdmin(`items/${book.olid}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const updated = await handleApiResponse<{ openlibrary_edition: number; loans_returned?: number }>(res)

      if (reuploadFile) {
        const formData = new FormData()
        formData.append("file", reuploadFile)
        formData.append("access_mode", mode)
        const uploadRes = await fetchAdmin(`items/${updated.openlibrary_edition}/reupload`, {
          method: "POST",
          body: formData,
        })
        if (!uploadRes.ok) {
          const errText = await uploadRes.text().catch(() => uploadRes.statusText)
          throw new ApiError(errText, uploadRes.status)
        }
      }
      return updated.loans_returned ?? 0
    },
    onSuccess: (returned) => {
      toast.success(
        returned === 0 ? t("Book updated")
          : returned === 1 ? t("Book updated. 1 loan returned.")
          : t("Book updated. {{count}} loans returned.", { count: returned }),
      )
      queryClient.invalidateQueries({ queryKey: LIBRARY_QUERY_KEY })
      if (returned > 0) {
        queryClient.invalidateQueries({ queryKey: ["admin-loans"] })
        queryClient.invalidateQueries({ queryKey: ["dashboard"] })
      }
      setNewEdition("")
      setReuploadFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ""
      setOpen(false)
    },
    onError: (err: ApiError) => {
      toast.error(err?.message || t("Failed to update book"))
    },
  })

  const bookAction = useMutation({
    mutationFn: async (action: "archive" | "restore" | "delete") => {
      if (action === "delete") {
        return handleApiResponse(await fetchAdmin(`items/${book.olid}`, { method: "DELETE" })).then(() => action)
      }
      const res = await fetchAdmin(`items/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ book_ids: [book.olid] }),
      })
      const parsed = await handleApiResponse<BulkDeleteResponse>(res, BulkDeleteResponseSchema)
      if (!(parsed.archived ?? parsed.restored ?? []).length) throw new ApiError(t("Book not found"), 404)
      return action
    },
    onSuccess: (action) => {
      if (action === "delete") toast.success(t("Deleted {{title}}", { title: book.title }))
      else if (action === "restore") toast.success(t("Restored {{title}}", { title: book.title }))
      else toast.success(t("Archived {{title}}", { title: book.title }), { description: t("Find it in the Archived tab.") })
      // We already know exactly which book left this list — remove it from the cached list
      // in place. No need to make the slow /admin/items round-trip just to confirm
      // what we already know, and no loading flicker for something already correct.
      removeBooksFromLibraryCache([book.olid])
      setOpen(false)
    },
    onError: (err: ApiError) => {
      toast.error(err?.message || t("Failed to update book"))
      // Here we can't trust the cache either way — re-sync with the backend.
      queryClient.invalidateQueries({ queryKey: LIBRARY_QUERY_KEY })
    },
  })

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (next) {
          // Reset to the book's current values each time the sheet opens
          setMode(accessModeOf(book.lenny))
          setLoanDuration(book.lenny.loan_duration_days != null ? String(book.lenny.loan_duration_days) : "")
          setNewEdition("")
          setReuploadFile(null)
        }
        setOpen(next)
      }}
    >
      <SheetTrigger asChild>
        <div className="cursor-pointer">{children}</div>
      </SheetTrigger>
      <SheetContent className="w-full sm:max-w-md">
        <SheetHeader>
          <div className="flex items-start gap-3">
            <div className="h-20 w-14 shrink-0 overflow-hidden rounded-md bg-muted/50">
              {book.cover_i ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={`https://covers.openlibrary.org/b/id/${book.cover_i}-M.jpg`}
                  alt={`${book.title} cover`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <BookOpen className="h-5 w-5 text-muted-foreground/30" />
                </div>
              )}
            </div>
            <div className="min-w-0 pt-0.5">
              {/* pr-8 keeps the title clear of the sheet's close button. */}
              <SheetTitle className="line-clamp-2 pr-8 text-left leading-snug">{book.title}</SheetTitle>
              <SheetDescription className="line-clamp-1 text-left">
                {book.author_name?.join(", ") || t("Unknown Author")}
              </SheetDescription>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="rounded-md border bg-muted/60 px-1.5 py-0.5 font-mono text-xs text-muted-foreground">{book.olid}</span>
                {archived && (
                  <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-900">{t("Archived")}</Badge>
                )}
                {savedMode === "subscription" && (
                  <Badge variant="outline" className="border-sky-200 bg-sky-50 text-sky-800">{t("Members only")}</Badge>
                )}
                {savedMode === "open" && (
                  <Badge variant="outline" className="border-green-200 bg-green-50 text-green-800">{t("Open access")}</Badge>
                )}
                {/* Copies only mean something for a borrowable book, and some records come without the count. */}
                {savedMode === "borrowable" && typeof book.lenny.available_copies === "number" && (
                  <span className="text-xs text-muted-foreground">
                    {book.lenny.available_copies === 1
                      ? t("1 copy available")
                      : t("{{count}} copies available", { count: book.lenny.available_copies })}
                  </span>
                )}
              </div>
            </div>
          </div>
        </SheetHeader>

        {/* The save bar follows the content and sticks to the bottom when it scrolls: no gap, never covering anything. */}
        <div className="flex flex-1 flex-col overflow-y-auto">
        <div className="space-y-4 px-4 pb-4">
          {!archived && (<>
          <div className="space-y-4 rounded-lg border p-4">
            <div className="space-y-2">
              <label htmlFor="access-mode" className={FIELD_LABEL}>{t("Access")}</label>
              <NativeSelect id="access-mode" className="w-full" value={mode} onChange={(e) => setMode(e.target.value as AccessMode)}>
                {(Object.keys(ACCESS_MODES) as AccessMode[]).map((m) => (
                  <option key={m} value={m}>{t(ACCESS_MODES[m].label)}</option>
                ))}
              </NativeSelect>
              <p className={FIELD_HELP}>{t(ACCESS_MODES[mode].help)}</p>
              {returnsLoans && (
                <Alert className="border-amber-300 bg-amber-50 text-amber-900">
                  <TriangleAlert aria-hidden />
                  <AlertTitle>
                    {activeLoans === 1 ? t("1 patron has this book on loan") : t("{{count}} patrons have this book on loan", { count: activeLoans })}
                  </AlertTitle>
                  <AlertDescription className="text-amber-900/80">
                    {t("Saving returns their loans, and they lose access right away.")}
                  </AlertDescription>
                </Alert>
              )}
              <a href={SUBSCRIPTIONS_DOC} target="_blank" rel="noopener noreferrer" className="inline-block text-[13px] font-medium underline underline-offset-4">
                {t("Learn more about access modes")}
              </a>
            </div>

            {mode === "subscription" && (
              <div className="border-t pt-4">
                <GhostReadButton olid={book.olid} unsaved={mode !== savedMode} />
              </div>
            )}

            {mode === "borrowable" && (
            <div className="space-y-2 border-t pt-4">
              <label htmlFor="loan-duration" className={FIELD_LABEL}>{t("Loan duration (days)")}</label>
              <Input
                id="loan-duration"
                type="number"
                min={0}
                max={maxLoanDays || undefined}
                placeholder={t("Use global default")}
                value={loanDuration}
                onChange={(e) => setLoanDuration(e.target.value)}
                aria-invalid={loanDurationInvalid}
              />
              <p className={FIELD_HELP}>
                {t("Leave blank to use the global loan duration setting.")}
                {!!maxLoanDays && ` ${t("Site max is {{max}} days.", { max: maxLoanDays })}`}
              </p>
              {loanDurationExceedsMax && (
                <p className="text-xs font-medium text-destructive">
                  {t("Can't exceed the site-wide max of {{max}} days.", { max: maxLoanDays })}
                </p>
              )}
              {loanDurationIsNegative && (
                <p className="text-xs font-medium text-destructive">
                  {t("Can't be negative. Use 0 for never expires.")}
                </p>
              )}
            </div>
            )}
          </div>

          {/* Members-only books aren't in OPDS (Lenny answers 404), so their share link would lead nowhere. */}
          {mode !== "subscription" && (
            <div className="rounded-lg border p-4">
              <LinkField olid={book.olid} />
            </div>
          )}

          <details
            className="group rounded-lg border"
            onToggle={(e) => e.currentTarget.open && setDetailsOpened(true)}
          >
            <summary className="flex cursor-pointer list-none items-center justify-between p-4 text-sm font-medium marker:content-none [&::-webkit-details-marker]:hidden">
              {t("Book details")}
              <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180" />
            </summary>
            <div className="px-4 pb-4">
              {/* Asked for only when opened: Open Library is queried on the first look. */}
              <BookInfoLoader olid={detailsOpened ? editionNumber : null} onGone={refetchLibrary} />
            </div>
          </details>

          <details className="group rounded-lg border">
            <summary className="flex cursor-pointer list-none items-center justify-between p-4 text-sm font-medium marker:content-none [&::-webkit-details-marker]:hidden">
              {t("Wrong edition or file attached?")}
              <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180" />
            </summary>

            <div className="space-y-4 px-4 pb-4">
              <div className="space-y-2">
                <Label htmlFor="new-edition" className={FIELD_LABEL}>
                  {t("Correct OpenLibrary edition key")}
                </Label>
                <Input
                  id="new-edition"
                  placeholder={book.olid}
                  value={newEdition}
                  onChange={(e) => setNewEdition(e.target.value)}
                />
                <p className={FIELD_HELP}>
                  {t("Moves this book's files to the new key. The item and its loans stay the same.")}
                </p>
              </div>

              <div className="space-y-2 border-t border-border/50 pt-4">
                <Label htmlFor="replacement-file" className={FIELD_LABEL}>
                  {t("Replacement file (EPUB or PDF)")}
                </Label>
                <input
                  id="replacement-file"
                  ref={fileInputRef}
                  type="file"
                  accept=".epub,.pdf"
                  onChange={(e) => setReuploadFile(e.target.files?.[0] ?? null)}
                  className="w-full rounded-md border border-input bg-transparent text-xs text-muted-foreground file:mr-2 file:h-full file:border-0 file:border-r file:border-input file:bg-muted file:px-3 file:py-2 file:text-xs file:font-semibold file:text-foreground"
                />
                <p className={FIELD_HELP}>
                  {t("Keeps this item's id and loan history. Only the file changes.")}
                </p>
              </div>
            </div>
          </details>
          </>)}

          {archived ? (
            <div className="space-y-2 rounded-lg border p-4">
              <p className={FIELD_LABEL}>{t("Archived")}</p>
              <p className={FIELD_HELP}>
                {t("Patrons can't find, read or borrow this book. Its files and loan history are kept. Restore it to put it back in your library as it was.")}
              </p>
              <Button size="sm" disabled={bookAction.isPending} onClick={() => bookAction.mutate("restore")}>
                {bookAction.isPending && bookAction.variables === "restore"
                  ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  : <ArchiveRestore className="h-3.5 w-3.5 mr-1.5" />}
                {t("Restore book")}
              </Button>
            </div>
          ) : (
            <div className="space-y-2 rounded-lg border p-4">
              <p className={FIELD_LABEL}>{t("Archive")}</p>
              <p className={FIELD_HELP}>
                {t("Hides this book from patrons and returns its active loans. Its files and loan history are kept, and you can restore it from the Archived tab in the Library.")}
              </p>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" size="sm">
                    <ArchiveIcon className="h-3.5 w-3.5 mr-1.5" />
                    {t("Archive book")}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>{t("Archive “{{title}}”?", { title: book.title })}</AlertDialogTitle>
                    <AlertDialogDescription>
                      {t("Patrons can no longer find, read or borrow it, and any active loans on it are returned. Its files and loan history are kept: restore it any time from the Archived tab in the Library.")}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
                    <AlertDialogAction disabled={bookAction.isPending} onClick={() => bookAction.mutate("archive")}>
                      {bookAction.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                      {t("Archive book")}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          )}

          <div className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
            <p className={`${FIELD_LABEL} text-destructive`}>{t("Danger zone")}</p>
            <p className={FIELD_HELP}>
              {t("Deleting removes this book, its files and all its loan and reading history for good.")}
            </p>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" size="sm">
                  <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                  {t("Delete book")}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t("Delete “{{title}}” permanently?", { title: book.title })}</AlertDialogTitle>
                  <AlertDialogDescription>
                    {t("This deletes the book's files and every loan and reading record on it. Your loan history and charts lose them for good. This cannot be undone.")}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
                  <AlertDialogAction
                    variant="destructive"
                    disabled={bookAction.isPending}
                    onClick={() => bookAction.mutate("delete")}
                  >
                    {bookAction.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                    {t("Delete permanently")}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>

        {!archived && (
        <div className="sticky bottom-0 border-t bg-background p-4">
          <Button onClick={() => (returnsLoans ? setConfirmReturn(true) : save.mutate())} disabled={save.isPending || loanDurationInvalid} className="w-full">
            {save.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            {t("Save changes")}
          </Button>
          <AlertDialog open={confirmReturn} onOpenChange={setConfirmReturn}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {activeLoans === 1 ? t("Return 1 loan?") : t("Return {{count}} loans?", { count: activeLoans })}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {t("“{{title}}” will no longer be borrowable, so its active loans end now and those patrons lose access.", { title: book.title })}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={() => save.mutate()}>
                  {t("Return loans and save")}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
        )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
