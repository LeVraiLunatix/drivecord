/**
 * GET /download/android — stable link to the latest Android APK.
 *
 * Android releases are never GitHub's "latest" (that link is the iOS IPA), so
 * the current one is read from `android.json`, which the app itself also reads.
 */
import { NextResponse } from "next/server";

const REPO = "https://github.com/LeVraiLunatix/drivecord-releases";
const MANIFEST = "https://raw.githubusercontent.com/LeVraiLunatix/drivecord-releases/main/android.json";

export async function GET() {
  try {
    const res = await fetch(MANIFEST, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    const { url } = (await res.json()) as { url?: string };
    if (url?.startsWith(`${REPO}/releases/download/`)) return NextResponse.redirect(url, 302);
  } catch {
    /* GitHub unreachable: fall back to the list of releases */
  }
  return NextResponse.redirect(`${REPO}/releases`, 302);
}
