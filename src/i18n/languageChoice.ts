/** Saved preferences from before the explicit-choice flag remain valid choices. */
export function hasChosenLanguage(savedLocale: string | null, savedChoice: string | null): boolean {
  return ['ko', 'en', 'es'].includes(savedLocale ?? '')
    && (savedChoice === 'true' || savedChoice === null);
}
