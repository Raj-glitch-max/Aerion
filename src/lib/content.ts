/**
 * Content helpers. `content/*.json` stores a few small formatters as source strings
 * ("[fn] (d, day, t) => \"Confirmed ✓ \" + day + …"). They are never evaluated: this parses
 * the concatenation into a template with {name} holes, so the copy still comes from the JSON.
 */
export function fnTemplate(src: string): string {
  const m = /^\[fn\]\s*\(([^)]*)\)\s*=>\s*([\s\S]+)$/.exec(src.trim());
  if (!m) throw new Error(`not a [fn] template: ${src.slice(0, 40)}`);
  const params = (m[1] ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const body = m[2] ?? '';
  let out = '';
  let i = 0;
  const skip = () => {
    while (i < body.length && /[\s+]/.test(body[i] ?? '')) i++;
  };
  skip();
  while (i < body.length) {
    if (body[i] === '"') {
      let j = i + 1;
      while (j < body.length && body[j] !== '"') j += body[j] === '\\' ? 2 : 1;
      out += JSON.parse(body.slice(i, j + 1)) as string;
      i = j + 1;
    } else {
      const id = /^[A-Za-z_$][\w$]*/.exec(body.slice(i))?.[0];
      if (!id || !params.includes(id))
        throw new Error(`unexpected token in [fn]: ${body.slice(i, i + 20)}`);
      i += id.length;
      // array access `a[1]` becomes the hole {a1}
      const at = /^\[(\d+)\]/.exec(body.slice(i));
      out += at ? `{${id}${at[1] ?? ''}}` : `{${id}}`;
      i += at ? at[0].length : 0;
    }
    skip();
  }
  return out;
}

/** Fill a template made by fnTemplate. */
export const fill = (tpl: string, vals: Record<string, string>): string =>
  tpl.replace(/\{(\w+)\}/g, (_, k: string) => vals[k] ?? '');
