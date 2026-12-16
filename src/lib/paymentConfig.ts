/**
 * Server-side payment receiver configuration resolved from environment variables.
 */
export function getBkashReceiverNumber(): string {
  const configured = process.env.BKASH_RECEIVER_NUMBER?.trim();
  if (configured) return configured;
  return "";
}
