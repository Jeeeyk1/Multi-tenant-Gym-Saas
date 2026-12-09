export const ALLERGY_NOTE_MAX_LENGTH = 200;

/** One line, trimmed; blank becomes null so "no note" has one form. */
export function cleanAllergyNote(note: string | null): string | null {
  if (note === null) return null;
  const clean = note.replace(/\s+/g, ' ').trim();
  return clean === '' ? null : clean;
}
