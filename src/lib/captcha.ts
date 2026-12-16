/**
 * Validates the human verification token emitted by BotCheck.
 */
export function verifyBotToken(token: string | undefined | null): boolean {
  if (!token || typeof token !== "string") return false;
  return /^rl-human-\d{10,}$/.test(token.trim());
}
