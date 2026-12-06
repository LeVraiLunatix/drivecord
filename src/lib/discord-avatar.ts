import { prisma } from "@/lib/prisma";

const REFRESH_EVERY_MS = 6 * 60 * 60 * 1000;
const DISCORD_AVATAR = "https://cdn.discordapp.com/avatars/";
// Per server instance: enough to avoid hitting Discord on every request.
const lastCheck = new Map<string, number>();

/**
 * The Discord avatar is only copied at sign-in, so a later change (new picture, GIF…) left a dead
 * URL behind. Re-read it with the bot token (public profile, no user token needed) at most every
 * 6 h and store it if it changed. Returns the up-to-date URL, or `current` when nothing changed.
 * Only runs when the current picture is empty or already a Discord one (never overwrites a Cord / uploaded photo).
 */
export async function refreshDiscordAvatar(userId: string, current: string | null | undefined): Promise<string | null | undefined> {
  const token = process.env.DISCORD_BOT_TOKEN;
  if (!token || (current && !current.startsWith(DISCORD_AVATAR))) return current;
  const now = Date.now();
  if (now - (lastCheck.get(userId) ?? 0) < REFRESH_EVERY_MS) return current;
  lastCheck.set(userId, now);
  try {
    const account = await prisma.account.findFirst({ where: { userId, provider: "discord" }, select: { providerAccountId: true } });
    if (!account) return current;
    const id = account.providerAccountId;
    const res = await fetch(`https://discord.com/api/v10/users/${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bot ${token}` },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return current;
    const { avatar } = (await res.json()) as { avatar?: string | null };
    if (!avatar) return current; // no custom avatar: keep what we have
    const image = `${DISCORD_AVATAR}${id}/${avatar}.${avatar.startsWith("a_") ? "gif" : "png"}?size=128`;
    if (image !== current) await prisma.user.update({ where: { id: userId }, data: { image } });
    return image;
  } catch {
    return current;
  }
}
