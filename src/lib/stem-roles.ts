/** Instrumente getrennter Spuren. Ohne Server-Importe, auch fuer Client-Komponenten. */
export const STEM_ROLES = ["vocals", "drums", "bass", "guitar", "piano", "other"] as const;
export type StemRole = (typeof STEM_ROLES)[number];

/** Lautstaerke der eigenen Spur beim Oeffnen des Uebungsmodus (User.ownStemLevel). */
export const OWN_STEM_LEVELS = ["NORMAL", "QUIETER", "MUTED"] as const;
export type OwnStemLevel = (typeof OWN_STEM_LEVELS)[number];

export const MAX_STEMS = 12;
export const MAX_STEM_NAME_LENGTH = 40;

export function toStemRole(value: unknown): StemRole | null {
  return STEM_ROLES.find((r) => r === value) ?? null;
}

export function toOwnStemLevel(value: unknown): OwnStemLevel {
  return OWN_STEM_LEVELS.find((l) => l === value) ?? "QUIETER";
}

/**
 * Spuren eines Songs, die zu den Bandrollen einer Person gehoeren. Ohne eigene
 * Gitarren- bzw. Klavierspur stecken diese Instrumente in "other".
 */
export function ownStemRoles(assigned: (string | null)[], available: string[]) {
  const roles = assigned.flatMap((role) => {
    if (!role) return [];
    if (!available.includes(role) && (role === "guitar" || role === "piano")) return ["other"];
    return [role];
  });
  return [...new Set(roles)];
}

const NAME_HINTS: [StemRole, RegExp][] = [
  ["vocals", /vocal|vox|voice|sing|gesang|stimme|chor|choir|chant|voix|sång/i],
  ["drums", /drum|perc|schlagzeug|batterie|trumm|kick|snare/i],
  ["bass", /bass|basse/i],
  ["guitar", /guit|gitar|git\b|gtr/i],
  ["piano", /piano|klavier|key|synth|organ|orgel|clavier/i],
];

/** Instrument aus einem Dateinamen wie "Song (Vocals).wav". Ohne Treffer: "other". */
export function guessStemRole(filename: string): StemRole {
  return NAME_HINTS.find(([, pattern]) => pattern.test(filename))?.[0] ?? "other";
}
