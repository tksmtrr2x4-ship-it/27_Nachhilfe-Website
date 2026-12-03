// Brücke zur Apple-App (Mac, iPad, iPhone – Projekt ~/Developer/Lernsprung-App).
// Im Browser gibt es die Brücke nicht; dann tut hier alles nichts.

export function inApp() {
  return typeof window !== "undefined" && Boolean(window.webkit?.messageHandlers?.lernsprung);
}

export function anApp(nachricht) {
  if (!inApp()) return false;
  try {
    window.webkit.messageHandlers.lernsprung.postMessage(nachricht);
    return true;
  } catch {
    return false;
  }
}
