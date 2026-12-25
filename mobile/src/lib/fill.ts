export type Vars = Record<string, string | number>;
const num = (v: unknown) => Number(String(v ?? '').replace(/[^\d.-]/g, ''));
/** `{n}` inserts a var; `{n|one|other}` picks the singular form when the var equals 1. */
export const fill = (s: string, vars?: Vars) =>
  vars
    ? s
        .replace(/\{(\w+)\|([^|}]*)\|([^}]*)\}/g, (_, k, one, other) => (num(vars[k]) === 1 ? one : other))
        // “{x}” loses its marks when the value brings its own, e.g. the option “Sana güveniyorum”.
        .replace(/(["“]?)\{(\w+)\}(["”]?)/g, (_, open, k, close) => {
          const v = String(vars[k] ?? '');
          return open && close && /["“”]/.test(v) ? v : open + v + close;
        })
    : s;
