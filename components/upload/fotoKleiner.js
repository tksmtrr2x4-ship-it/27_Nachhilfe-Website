"use client";

// Fotos vor dem Hochladen im Browser neu speichern: höchstens 3000 Pixel an
// der langen Seite (reicht, um eine Heftseite zu lesen) und ohne die
// versteckten Angaben der Kamera – vor allem ohne den Aufnahmeort.
// Kann der Browser das Bild nicht lesen (z. B. HEIC in Chrome), geht das
// Original unverändert hoch.
const KANTE = 3000;

export async function fotoKleiner(datei) {
  if (!/^image\/(jpeg|heic|heif|webp)$/.test(datei.type) && !/\.(jpe?g|heic|heif|webp)$/i.test(datei.name)) return datei;
  try {
    const bild = await createImageBitmap(datei);
    const faktor = Math.min(1, KANTE / Math.max(bild.width, bild.height));
    const flaeche = document.createElement("canvas");
    flaeche.width = Math.round(bild.width * faktor);
    flaeche.height = Math.round(bild.height * faktor);
    const stift = flaeche.getContext("2d");
    stift.fillStyle = "#fff";
    stift.fillRect(0, 0, flaeche.width, flaeche.height);
    stift.drawImage(bild, 0, 0, flaeche.width, flaeche.height);
    bild.close();
    const blob = await new Promise((ok) => flaeche.toBlob(ok, "image/jpeg", 0.88));
    flaeche.width = flaeche.height = 0;
    if (!blob) return datei;
    return new File([blob], datei.name.replace(/\.[a-z0-9]{1,5}$/i, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return datei;
  }
}
