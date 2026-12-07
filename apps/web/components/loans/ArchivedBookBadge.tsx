"use client"

import { useTranslation } from "react-i18next"

/** Marks a loan or reading record whose book was archived (taken out of the library): the record is kept, the book is gone. */
export function ArchivedBookBadge() {
  const { t } = useTranslation()
  return (
    <span
      className="inline-flex w-fit shrink-0 items-center rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground"
      title={t("This book is archived: patrons can no longer reach it. Its loan and reading history is kept, and you can restore it from the Library.")}
    >
      {t("Archived")}
    </span>
  )
}
