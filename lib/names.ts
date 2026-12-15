/**
 * Player-name display helpers, shared by every page that shows a short name (selectors, legends, headlines, initials).
 * Client-safe: no data imports.
 */

const SUFFIX = /^(jr|sr|ii|iii|iv|v)\.?,?$/i;
/** Surname prefixes that belong to the surname ("Nick Van Exel" -> "Van Exel"). */
const PARTICLE = /^(van|von|der|den|de|da|di|del|della|la|le|du|st\.?)$/i;

/**
 * The surname to show on its own: generational suffixes are dropped and surname particles kept.
 *   "Kelly Oubre Jr." -> "Oubre" · "Marvin Bagley III" -> "Bagley" · "Shai Gilgeous-Alexander" -> "Gilgeous-Alexander"
 *   "Nick Van Exel" -> "Van Exel" · "Luc Mbah a Moute" -> "Mbah a Moute" · "Nenê" -> "Nenê"
 */
export function surname(full: string): string {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  while (parts.length > 1 && SUFFIX.test(parts[parts.length - 1])) parts.pop();
  if (parts.length <= 1) return parts[0] ?? full;
  let i = parts.length - 1;
  // Walk back over particles, never taking the first name. A lowercase connector ("a" in Mbah a Moute) joins the
  // word before it too.
  while (i > 1 && (PARTICLE.test(parts[i - 1]) || /^[a-z]+$/.test(parts[i - 1]))) {
    i--;
    if (!PARTICLE.test(parts[i]) && i > 1) i--;
  }
  return parts.slice(i).join(" ");
}

/** Two-letter initials from the first name and the surname ("Kelly Oubre Jr." -> "KO"). */
export function initials(full: string): string {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return (parts[0] ?? "").slice(0, 2).toUpperCase();
  return (parts[0][0] + surname(full)[0]).toUpperCase();
}
