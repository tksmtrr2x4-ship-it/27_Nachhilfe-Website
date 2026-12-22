import { isAdminAuthorized, forbiddenResponse } from "@/lib/auth";
import { cancelInvoice, issueInvoice } from "@/lib/invoicing/issue";
import { getInvoice } from "@/lib/invoicing/db";
import { invoiceErrorResponse } from "@/lib/invoicing/api";

// "Rechnung ausstellen": zieht die Nummer, erzeugt PDF/A-3 + XML, archiviert.
// Idempotent – ein zweiter Aufruf liefert die bereits ausgestellte Rechnung.
export async function POST(request, { params }) {
  if (!(await isAdminAuthorized(request))) return forbiddenResponse();
  const { id } = await params;
  try {
    // Ein Storno-Entwurf wird nie für sich allein ausgestellt: Sonst gäbe es
    // eine Stornorechnung, während das Original weiter als offen gilt.
    const entwurf = await getInvoice(id);
    const invoice =
      entwurf?.type === "storno" && entwurf.status === "draft" ? await cancelInvoice(entwurf.cancelsInvoiceId) : await issueInvoice(id);
    return Response.json({ invoice });
  } catch (err) {
    return invoiceErrorResponse(err);
  }
}
