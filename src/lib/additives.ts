// Additive names from the Open Food Facts list, in the app's languages.
// Loaded the first time a scanned product needs one, not at app start.
let names: Record<string, Record<string, string>> | null = null;

/** "E341" -> "Calcium phosphates", in the app's language when known. */
export function additiveName(code: string, language: string): string | undefined {
  if (!names) names = require('../data/additiveNames.json') as Record<string, Record<string, string>>;
  const row = names[code.toLowerCase()];
  return row ? row[language] ?? row.en : undefined;
}
