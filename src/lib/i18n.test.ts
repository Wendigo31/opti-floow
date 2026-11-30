import { describe, expect, it as test } from 'vitest';
import { __setLangForTests, t } from './i18n';

describe('traductions', () => {
  test('français par défaut, valeurs insérées', () => {
    __setLangForTests('fr');
    expect(t('Bonjour {0}', 'Marc')).toBe('Bonjour Marc');
  });
  test('texte absent du dictionnaire : reste en français', () => {
    __setLangForTests('en');
    expect(t('Texte qui n’existe pas dans le dictionnaire')).toBe('Texte qui n’existe pas dans le dictionnaire');
    expect(t('Langue')).toBe('Language');
    __setLangForTests('fr');
  });
});
