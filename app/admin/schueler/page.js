"use client";

import { Suspense, useCallback, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAdmin } from "@/components/admin/shell/AdminContext";
import { SUB_VIEWS, subViewFrom } from "@/lib/admin/nav";
import StudentsView from "@/components/admin/management/StudentsView";
import UploadKanaele from "@/components/admin/uploads/UploadKanaele";
import { card } from "@/components/admin/ui";

// Bereich "Schüler:innen": Profile, Notizen, Stunden und Abrechnung je Person.
// Das geöffnete Profil steht in der Adresse (?id=…), damit ein Profil
// verlinkbar ist und der Zurück-Knopf wieder zur Liste führt.
// Zweite Ansicht „Uploads“: alle Upload-Links, auch ohne Schülerakte.
function SchuelerPage() {
  const { adminFetch, pin, notify } = useAdmin();
  const params = useSearchParams();
  const router = useRouter();
  const [opened, setOpened] = useState(false);
  const id = params.get("id") || null;
  const ansicht = subViewFrom("schueler", params.get("ansicht"));

  const createInvoice = useCallback(
    async (bookingIds, customerId) => {
      try {
        const data = await adminFetch("/api/admin/invoices", {
          method: "POST",
          body: JSON.stringify({ customerId, bookingId: bookingIds[0], bookingIds }),
        });
        router.push(`/admin/finanzen?ansicht=rechnungen&rechnung=${data.invoice._id}`);
      } catch (err) {
        notify(err.message);
      }
    },
    [adminFetch, notify, router]
  );

  return (
    <div className="min-w-0 space-y-5">
      <nav aria-label="Ansicht" className="flex gap-1 border-b border-[var(--ck-line)]">
        {SUB_VIEWS.schueler.map(([key, text]) => (
          <button
            key={key}
            type="button"
            aria-current={ansicht === key ? "page" : undefined}
            onClick={() => router.replace(key === "profile" ? "/admin/schueler" : `/admin/schueler?ansicht=${key}`, { scroll: false })}
            className={`-mb-px border-b-2 px-3 py-2 text-[14px] font-medium transition ${
              ansicht === key ? "border-[var(--ck-accent)] text-[var(--ck-text)]" : "border-transparent text-[var(--ck-muted)] hover:text-[var(--ck-text)]"
            }`}
          >
            {text}
          </button>
        ))}
      </nav>
      {ansicht === "uploads" ? (
        <div className={`${card} min-w-0`}>
          <UploadKanaele />
        </div>
      ) : (
        <StudentsView
          adminFetch={adminFetch}
          pin={pin}
          setNotice={notify}
          onCreateInvoice={createInvoice}
          openStudentId={opened ? null : id}
          onOpened={() => setOpened(true)}
        />
      )}
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <SchuelerPage />
    </Suspense>
  );
}
