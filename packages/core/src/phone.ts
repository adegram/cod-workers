/** Turns any common way of writing a Nigerian mobile number into +234XXXXXXXXXX, or null. */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/[\s()-]/g, "");
  const match = /^(?:\+?234|0)?([789]\d{9})$/.exec(digits);
  return match ? `+234${match[1]}` : null;
}

/** +2348034127756 -> 0803 412 7756 */
export function formatPhone(e164: string): string {
  const local = `0${e164.replace(/^\+234/, "")}`;
  return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
}
