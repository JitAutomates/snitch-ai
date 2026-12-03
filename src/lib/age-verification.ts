/** Minimum age to use Snitch (years). */
export const MINIMUM_AGE_YEARS = 13;

/** Shared browser/server age check using calendar dates in UTC. */
export function meetsMinimumAge(iso: string, today = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || Number.isNaN(today.getTime())) return false;
  const birth = new Date(`${iso}T00:00:00.000Z`);
  if (Number.isNaN(birth.getTime()) || birth.toISOString().slice(0, 10) !== iso) {
    return false;
  }
  const cutoff =
    (today.getUTCFullYear() - MINIMUM_AGE_YEARS) * 10000 +
    (today.getUTCMonth() + 1) * 100 +
    today.getUTCDate();
  const birthDay =
    birth.getUTCFullYear() * 10000 +
    (birth.getUTCMonth() + 1) * 100 +
    birth.getUTCDate();
  return birthDay <= cutoff;
}

/** Latest allowed birth date (YYYY-MM-DD) for date inputs — not a DOB store. */
export function maxAllowedBirthDateIso(today = new Date()): string {
  const d = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()),
  );
  d.setUTCFullYear(d.getUTCFullYear() - MINIMUM_AGE_YEARS);
  return d.toISOString().slice(0, 10);
}

export const AGE_GATE_MESSAGE = `You must be ${MINIMUM_AGE_YEARS} or older to use Snitch.`;
