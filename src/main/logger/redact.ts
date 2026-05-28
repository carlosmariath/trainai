const REDACTED = '«redacted»';
const ALWAYS_STRIP_KEYS = new Set(['authorization', 'cookie', 'set-cookie', 'proxy-authorization']);

export function redactSecrets(value: unknown, secrets: string[]): unknown {
  const sx = secrets.filter(s => s && s.length >= 3);
  return walk(value, sx);
}

function redactString(v: string, sx: string[]): string {
  let s = v;
  for (const sec of sx) {
    if (s.includes(sec)) s = s.split(sec).join(REDACTED);
  }
  return s;
}

function walk(v: unknown, sx: string[]): unknown {
  if (v == null) return v;
  if (typeof v === 'string') return redactString(v, sx);
  if (Array.isArray(v)) return v.map(item => walk(item, sx));
  if (typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (ALWAYS_STRIP_KEYS.has(k.toLowerCase())) {
        // Apply substring redaction first; fall back to full redaction if unchanged
        if (typeof val === 'string' && sx.length > 0) {
          const walked = redactString(val, sx);
          out[k] = walked !== val ? walked : REDACTED;
        } else {
          out[k] = REDACTED;
        }
      } else {
        out[k] = walk(val, sx);
      }
    }
    return out;
  }
  return v;
}
