import { getT } from "@/i18n/server";
import { PageHeader } from "@/components/app/page-header";
import { BooksManager } from "@/features/personal/books";
import { OfflineGate } from "@/features/personal/offline/personal-offline";

export const metadata = { title: "Personal Hisab · Books" };

/** Separate hisabs under one login: open, add, rename or delete books (works offline). */
export default async function BooksPage() {
  const { t } = await getT();
  return (
    <>
      <PageHeader title={t("ph.books.title")} description={t("ph.books.desc")} />
      <OfflineGate>
        <BooksManager />
      </OfflineGate>
    </>
  );
}
