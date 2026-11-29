/** Which Drivecord app fits this browser, from its user agent. `null`: we have none for it. */
export type InstallTarget = { label: string; href: string } | null;

export function installTarget(userAgent: string, maxTouchPoints = 0): InstallTarget {
  // Android first: its user agent also says "Linux".
  if (/Android/i.test(userAgent)) {
    return { label: "Installer sur Android (bêta)", href: "/download/android" };
  }
  if (/iPhone|iPod/.test(userAgent)) return { label: "Installer sur iPhone", href: "/install" };
  // iPadOS presents itself as a Mac; only the touch screen gives it away.
  if (/iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) {
    return { label: "Installer sur iPad", href: "/install" };
  }
  if (/Windows/.test(userAgent)) return { label: "Installer sur Windows", href: "/download/windows" };
  return null;
}
