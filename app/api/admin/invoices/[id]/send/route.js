import { isAdminAuthorized, forbiddenResponse } from "@/lib/auth";
import { findCustomerByEmail, getInvoice, getCustomer, updateCustomer } from "@/lib/invoicing/db";
import { defaultInvoiceEmail, sendInvoice } from "@/lib/invoicing/issue";
import { isMailConfigured } from "@/lib/mail";
import { invoiceErrorResponse } from "@/lib/invoicing/api";

// GET: Vorschau (Betreff/Text-Vorschlag, Empfänger, Einwilligungs-Status),
// die der Admin vor dem Versand bearbeiten kann.
export async function GET(request, { params }) {
  if (!(await isAdminAuthorized(request))) return forbiddenResponse();
  const { id } = await params;
  const invoice = await getInvoice(id);
  if (!invoice) return Response.json({ error: "Rechnung nicht gefunden." }, { status: 404 });
  if (!invoice.pdf) return Response.json({ error: "Rechnung ist noch nicht ausgestellt." }, { status: 409 });
  const customer = await getCustomer(invoice.customerId);
  const email = await defaultInvoiceEmail(invoice);
  const consent = invoice.eInvoiceConsent || customer?.eInvoiceConsent || null;
  return Response.json({
    to: invoice.recipient?.email || customer?.email || "",
    subject: invoice.lastEmail?.subject || email.subject,
    text: invoice.lastEmail?.text || email.text,
    attachment: invoice.pdf.filename,
    eInvoiceConsent: consent,
    // Bei der Kundin/dem Kunden fehlt die Adresse: Der Dialog bietet an, sie
    // beim Senden gleich zu speichern.
    adresseFehlt: Boolean(customer) && !customer.email,
    // Der Admin sieht die Warnung, entscheidet aber selbst.
    warnings: [
      ...(consent?.given ? [] : ["Keine dokumentierte Einwilligung in elektronische Rechnungen für diese:n Kund:in."]),
      ...(isMailConfigured() ? [] : ["SMTP ist nicht konfiguriert – der Versand wird fehlschlagen."]),
      ...(invoice.sentCount > 0 ? [`Bereits ${invoice.sentCount}× versendet (zuletzt an ${invoice.sentTo}).`] : []),
    ],
  });
}

// POST: tatsächlicher Versand mit dem (ggf. bearbeiteten) Text.
export async function POST(request, { params }) {
  if (!(await isAdminAuthorized(request))) return forbiddenResponse();
  const { id } = await params;
  try {
    const body = await request.json();
    const invoice = await sendInvoice(id, { to: body.to, subject: body.subject, text: body.text });
    // Best-Effort nach dem Versand: Die Mail ist raus, ein Fehler hier darf
    // nicht wie ein gescheiterter Versand aussehen.
    let adresseGespeichert = false;
    if (body.adresseMerken === true) {
      try {
        const customer = await getCustomer(invoice.customerId);
        if (customer && !customer.email && !(await findCustomerByEmail(invoice.sentTo))) {
          adresseGespeichert = Boolean(await updateCustomer(customer._id, { email: invoice.sentTo }));
        }
      } catch (err) {
        console.error("Adresse konnte nicht gespeichert werden:", err);
      }
    }
    return Response.json({ invoice, adresseGespeichert });
  } catch (err) {
    return invoiceErrorResponse(err);
  }
}
