import { isAdminAuthorized, forbiddenResponse } from "@/lib/auth";
import { adminErrorResponse, assertValid, AdminError } from "@/lib/adminError";
import { deleteStudent, getStudent, getStudentOverview, updateStudent } from "@/lib/students/db";
import { normalizeStudentInput } from "@/lib/students/validation";
import { kanaeleVonSchueler, kanalLoeschen } from "@/lib/uploads/kanaele";

export async function GET(request, { params }) {
  if (!(await isAdminAuthorized(request))) return forbiddenResponse();
  try {
    const { id } = await params;
    const uebersicht = await getStudentOverview(id);
    // Das verschlüsselte Passwort braucht die Oberfläche nicht – angezeigt wird
    // es nur über /zugang.
    if (uebersicht?.student?.zugang) uebersicht.student = { ...uebersicht.student, zugang: { vorhanden: true } };
    return Response.json(uebersicht);
  } catch (err) {
    return adminErrorResponse(err, "Schüler");
  }
}

export async function PATCH(request, { params }) {
  if (!(await isAdminAuthorized(request))) return forbiddenResponse();
  try {
    const { id } = await params;
    const existing = await getStudent(id);
    if (!existing) throw new AdminError("Profil nicht gefunden.", { status: 404 });
    const body = await request.json();
    // Fächer immer gegen die (ggf. neue) Klasse prüfen – auch wenn nur die
    // Klasse geändert wurde, dürfen keine unzulässigen Fächer stehen bleiben.
    const merged = {
      ...body,
      studentClass: "studentClass" in body ? body.studentClass : existing.studentClass,
      subjects: "subjects" in body ? body.subjects : existing.subjects,
    };
    const { data, problems } = normalizeStudentInput(merged, { partial: true });
    assertValid(problems);
    const student = await updateStudent(id, data);
    return Response.json({ student });
  } catch (err) {
    return adminErrorResponse(err, "Schüler");
  }
}

export async function DELETE(request, { params }) {
  if (!(await isAdminAuthorized(request))) return forbiddenResponse();
  try {
    const { id } = await params;
    const ergebnis = await deleteStudent(id);
    // Upload-Kanäle dieser Akte samt Dateien gehen mit.
    for (const k of await kanaeleVonSchueler(id)) await kanalLoeschen(k._id);
    return Response.json(ergebnis);
  } catch (err) {
    return adminErrorResponse(err, "Schüler");
  }
}
