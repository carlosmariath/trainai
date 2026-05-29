export type TemplateContext = Record<string, unknown>;

const PLACEHOLDER =
  /(?<quoted>"\s*\{\{\s*(?<sname>[a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}\s*")|(?<unq>\{\{\s*(?<uname>[a-zA-Z_][a-zA-Z0-9_]*)\s*\}\})/g;

export function renderTemplate(template: string, ctx: TemplateContext): string {
  return template.replace(
    PLACEHOLDER,
    (_match, _q, _sname, _u, _uname, _offset, _str, groups: Record<string, string | undefined>) => {
      const name: string = (groups['sname'] ?? groups['uname']) as string;
      if (!(name in ctx)) throw new Error(`Unknown placeholder: ${name}`);
      const value = ctx[name];

      if (groups['sname'] !== undefined) {
        // quoted string position: JSON-escape the value (JSON.stringify includes surrounding quotes)
        const s = typeof value === 'string' ? value : String(value);
        return JSON.stringify(s);
      }
      // unquoted position: strings render as-is (e.g. headers), objects/arrays as JSON
      if (typeof value === 'string') return value;
      return JSON.stringify(value);
    },
  );
}

export function validatePlaceholders(
  template: string,
  allowed: ReadonlySet<string>,
): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const m of template.matchAll(PLACEHOLDER)) {
    const name = (m.groups?.['sname'] ?? m.groups?.['uname']) as string;
    if (!seen.has(name) && !allowed.has(name)) {
      errors.push(`Unknown placeholder: ${name}`);
      seen.add(name);
    }
  }
  return errors;
}
