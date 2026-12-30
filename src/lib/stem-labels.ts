type LabelledStem = { role: string; name: string | null };

/** Anzeigenamen der Spuren; gleiche werden durchnummeriert ("Gitarre", "Gitarre 2"). */
export function stemLabels(stems: LabelledStem[], roleLabel: (role: string) => string) {
  const seen = new Map<string, number>();
  return stems.map((stem) => {
    const label = stem.name || roleLabel(stem.role);
    const count = (seen.get(label) ?? 0) + 1;
    seen.set(label, count);
    return count === 1 ? label : `${label} ${count}`;
  });
}
