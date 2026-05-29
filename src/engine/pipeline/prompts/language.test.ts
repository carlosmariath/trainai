import { describe, it, expect } from 'vitest';
import { languageDirective, DEFAULT_LANGUAGE } from './language';

describe('languageDirective', () => {
  it('returns English directive for "en"', () => {
    expect(languageDirective('en')).toContain('English');
  });

  it('returns Portuguese directive for "pt"', () => {
    expect(languageDirective('pt')).toContain('português');
  });

  it('DEFAULT_LANGUAGE is "pt"', () => {
    expect(DEFAULT_LANGUAGE).toBe('pt');
  });
});
