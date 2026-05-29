export type Language = 'pt' | 'en';
export const DEFAULT_LANGUAGE: Language = 'pt';

export function languageDirective(lang: Language): string {
  switch (lang) {
    case 'en': return 'Write all of your output (messages, intent, criteria, evidence, reasoning) in English.';
    case 'pt':
    default:   return 'Escreva toda a sua saída (mensagens, intenção, critérios, evidências, justificativas) em português do Brasil (pt-BR).';
  }
}
