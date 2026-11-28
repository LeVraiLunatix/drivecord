// Publish the Android app: build the signed APK, create a release in the public repo and update
// android.json (read by the app at launch). Bump versionCode / versionName first.
//   node scripts/release-android.mjs "Notes de version" [--dry-run]
import { execFileSync, execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const REPO = "LeVraiLunatix/drivecord-releases";
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const notes = args.find((a) => !a.startsWith("--")) ?? "Nouvelle version de Drivecord.";

const gradle = readFileSync("android/app/build.gradle", "utf8");
const versionCode = Number(gradle.match(/versionCode (\d+)/)[1]);
const versionName = gradle.match(/versionName "([^"]+)"/)[1];

// cmd.exe only finds a script of the current folder with an explicit path.
execSync(`${process.platform === "win32" ? ".\\gradlew.bat" : "./gradlew"} assembleRelease -q`, {
  cwd: "android",
  stdio: "inherit",
});
const apk = path.join(mkdtempSync(path.join(tmpdir(), "dc-apk-")), "Drivecord.apk");
copyFileSync("android/app/build/outputs/apk/release/app-release.apk", apk); // unsigned builds are named otherwise

const tag = `android-v${versionName}`;
const manifest = {
  versionCode,
  versionName,
  url: `https://github.com/${REPO}/releases/download/${tag}/Drivecord.apk`,
  sha256: createHash("sha256").update(readFileSync(apk)).digest("hex"),
  notes,
};
console.log(manifest);
if (dryRun) process.exit(0);

const gh = (...a) => execFileSync("gh", a, { encoding: "utf8" });
// Never "latest": that link is the iOS IPA.
gh("release", "create", tag, apk, "-R", REPO, "--title", `Drivecord Android ${versionName}`,
  "--notes", notes, "--latest=false", ...(versionName.includes("-") ? ["--prerelease"] : []));

let sha;
try {
  sha = gh("api", `repos/${REPO}/contents/android.json`, "--jq", ".sha").trim();
} catch {
  /* first publication */
}
gh("api", "-X", "PUT", `repos/${REPO}/contents/android.json`,
  "-f", `message=release: android ${versionName}`,
  "-f", `content=${Buffer.from(JSON.stringify(manifest, null, 2) + "\n").toString("base64")}`,
  ...(sha ? ["-f", `sha=${sha}`] : []));
console.log("Publié.");
