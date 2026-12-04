import { getBooking } from "@/lib/db";
import { createDraftInvoice, findOrCreateCustomerFromBooking, linesFromBooking, setBookingHeldStatus } from "@/lib/invoicing/db";
import { defaultInvoiceEmail, issueInvoice, sendInvoice } from "@/lib/invoicing/issue";
import { computeTotalCents, normalizeRecipient } from "@/lib/invoicing/validation";

// Rechnung direkt nach der Stunde: Jill wählt beim Beenden des Raums, ob sie
// die Rechnung gleich ausstellt und verschickt. Das ist derselbe Weg wie in
// der Verwaltung (Entwurf → Ausstellen → Versenden), nur in einem Schritt und
// nur auf Jills ausdrücklichen Wunsch – kein Automatismus.
//
// Klappt ein Schritt nicht (z. B. fehlende Anschrift), bleibt das Erreichte
// stehen: ein Entwurf oder eine ausgestellte, noch nicht versendete Rechnung,
// die Jill in der Verwaltung fertig macht. Das Schließen des Raums hängt nie
// davon ab.

// Einzelne, kostenpflichtige Stunde, für die es noch nichts gibt? Pakete,
// freie Räume, Kennenlernen und bereits Bezahltes oder Abgerechnetes nicht.
export function abrechenbarNachStunde(b) {
  if (!b || b.frei) return false;
  const preis = b.offerSnapshot?.priceCents || 0;
  return (
    b.offerSnapshot?.type === "session" &&
    preis > 0 &&
    ["confirmed", "completed"].includes(b.status) &&
    !b.invoiceId &&
    !b.paymentLedgerEntryId &&
    !b.settledExternally &&
    Boolean(b.parentEmail)
  );
}

// Was Jill im Dialog sieht (nur für den Host).
export function vorschauNachStunde(b) {
  if (!abrechenbarNachStunde(b)) return { moeglich: false };
  return { moeglich: true, betragCents: computeTotalCents(linesFromBooking(b)), an: b.parentEmail };
}

const ohnePunkt = (t) => String(t || "").trim().replace(/[.\s]+$/, "");

// → { status: "gesendet" | "ausgestellt" | "entwurf" | "nicht-noetig", nummer?, fehler? }
export async function rechnungNachStunde(bookingId) {
  const vorher = await getBooking(bookingId);
  if (!abrechenbarNachStunde(vorher)) return { status: "nicht-noetig" };
  // Die Stunde hat stattgefunden.
  if (vorher.heldStatus !== "held") await setBookingHeldStatus(bookingId, "held");
  const b = await getBooking(bookingId);
  if (!abrechenbarNachStunde(b)) return { status: "nicht-noetig" };

  const kunde = await findOrCreateCustomerFromBooking(b);
  const entwurf = await createDraftInvoice({
    customerId: kunde._id,
    recipient: normalizeRecipient({ ...kunde, email: kunde.email }),
    lines: linesFromBooking(b),
    bookingIds: [b._id],
    studentName: b.studentName || kunde.studentName || "",
    subject: b.subject || "",
  });

  let rechnung;
  try {
    rechnung = await issueInvoice(entwurf._id);
  } catch (err) {
    const probleme = Array.isArray(err?.problems) && err.problems.length ? `: ${err.problems.join(", ")}` : "";
    return { status: "entwurf", fehler: ohnePunkt(`${err?.message || "Ausstellen fehlgeschlagen"}${probleme}`) };
  }
  try {
    const mail = await defaultInvoiceEmail(rechnung);
    await sendInvoice(rechnung._id, { to: rechnung.recipient?.email, subject: mail.subject, text: mail.text });
    return { status: "gesendet", nummer: rechnung.number, an: rechnung.recipient?.email };
  } catch (err) {
    return { status: "ausgestellt", nummer: rechnung.number, fehler: ohnePunkt(err?.message) || "Versand fehlgeschlagen" };
  }
}
