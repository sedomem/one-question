// In-memory Firestore REST endpoint: the real client code runs against it (preconditions, transforms, masks, queries).
import { decodeFields, encodeFields, decode, type FsFields } from '../../src/lib/fsvalue';
import { splitPath } from '../../src/lib/firestore';

type Row = { fields: FsFields; v: number };
const iso = (v: number) => new Date(v).toISOString();
const rel = (n: string) => n.split('/documents/')[1];
const fail = (code: number, status: string) => Response.json({ error: { status, message: status } }, { status: code });
const ORDER = (v: any) => (v instanceof Date ? v.getTime() : v);

export class MemFs {
  rows = new Map<string, Row>();
  private ver = 1;
  /** Runs before a commit is applied: lets a test slip in a competing write. */
  beforeCommit: ((writes: any[]) => void | Promise<void>) | null = null;
  commits: any[][] = [];
  reads = 0;
  other: (url: string, init: any) => Response | Promise<Response> = () => new Response('{}');
  pushes: any[] = [];

  put(path: string, data: Record<string, unknown>) { this.rows.set(path, { fields: encodeFields(data), v: this.ver++ }); }
  get(path: string): Record<string, any> | undefined { const r = this.rows.get(path); return r && decodeFields(r.fields); }
  paths(prefix: string) { return [...this.rows.keys()].filter((p) => p.startsWith(prefix)).sort(); }
  /** Increment like the Worker version before 2.3 did: straight into stats/{day}. */
  bump(path: string, deltas: Record<string, number>) {
    const d = this.get(path) ?? {};
    for (const [p, by] of Object.entries(deltas)) { const s = splitPath(p); let c = d; for (const k of s.slice(0, -1)) c = c[k] ??= {}; c[s.at(-1)!] = (c[s.at(-1)!] ?? 0) + by; }
    this.put(path, d);
  }

  private select(sq: any) {
    const col = sq.from[0].collectionId;
    const filters = sq.where ? (sq.where.compositeFilter?.filters ?? [sq.where]).map((f: any) => f.fieldFilter) : [];
    // Production has no index for these: fail loudly instead of passing here and breaking there.
    const ineq = new Set(filters.filter((f: any) => !['EQUAL', 'IN'].includes(f.op)).map((f: any) => f.field.fieldPath));
    if (ineq.size > 1 || (ineq.size === 1 && !ineq.has('__name__') && filters.some((f: any) => ['EQUAL', 'IN'].includes(f.op)))) throw new Error('needs a composite index: ' + JSON.stringify(sq));
    const val = (p: string, r: Row, f: string): any => (f === '__name__' ? p : splitPath(f).reduce((o: any, k) => o?.[k], decodeFields(r.fields)));
    const depth = (p: string) => p.split('/').length;
    let rows = [...this.rows].filter(([p]) => p.split('/').at(-2) === col && depth(p) === (this.parentDepth || 2));
    rows = rows.filter(([p, r]) => filters.every((f: any) => {
      const a = val(p, r, f.field.fieldPath);
      const b: any = f.value.referenceValue ? rel(f.value.referenceValue) : decode(f.value);
      if (a === undefined) return false;
      switch (f.op) {
        case 'EQUAL': return a === b;
        case 'IN': return b.includes(a);
        case 'LESS_THAN': return a < b;
        case 'LESS_THAN_OR_EQUAL': return a <= b;
        case 'GREATER_THAN': return a > b;
        case 'GREATER_THAN_OR_EQUAL': return a >= b;
      }
      throw new Error('op ' + f.op);
    }));
    for (const o of [...(sq.orderBy ?? [{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }])].reverse()) {
      const f = o.field.fieldPath, s = o.direction === 'DESCENDING' ? -1 : 1;
      rows = rows.filter(([p, r]) => val(p, r, f) !== undefined);
      rows.sort(([p, a], [q, b]) => { const x = ORDER(val(p, a, f)), y = ORDER(val(q, b, f)); return x === y ? 0 : (x < y ? -1 : 1) * s; });
    }
    rows = rows.slice(sq.offset ?? 0, sq.limit ? (sq.offset ?? 0) + sq.limit : undefined);
    this.reads += rows.length;
    return rows;
  }
  private parentDepth = 0;

  fetch = async (input: any, init: any = {}): Promise<Response> => {
    const u = String(input);
    if (u.includes('exp.host')) { const b = JSON.parse(init.body); this.pushes.push(...b); return Response.json({ data: b.map(() => ({ status: 'ok' })) }); }
    if (!u.startsWith('https://firestore.googleapis.com/')) return this.other(u, init);
    const body = init.body ? JSON.parse(init.body) : null;
    const wire = (p: string) => ({ name: `projects/p/databases/(default)/documents/${p}`, fields: this.rows.get(p)!.fields, updateTime: iso(this.rows.get(p)!.v) });
    if (u.endsWith(':runQuery') || u.endsWith(':runAggregationQuery')) {
      const parent = u.split('/documents')[1].split(':')[0].split('/').filter(Boolean);
      this.parentDepth = parent.length + 2;
      if (u.endsWith(':runQuery')) return Response.json(this.select(body.structuredQuery).map(([p]) => ({ document: wire(p) })));
      return Response.json([{ result: { aggregateFields: { n: { integerValue: String(this.select(body.structuredAggregationQuery.structuredQuery).length) } } } }]);
    }
    if (u.endsWith(':batchGet')) { this.reads += body.documents.length; return Response.json(body.documents.map((n: string) => (this.rows.has(rel(n)) ? { found: wire(rel(n)) } : { missing: n }))); }
    if (u.endsWith(':commit')) {
      const hook = this.beforeCommit;
      if (hook) await hook(body.writes);
      if (body.writes.length > 500) return fail(400, 'INVALID_ARGUMENT');
      for (const w of body.writes) {
        const cur = this.rows.get(rel(w.update?.name ?? w.delete ?? w.transform.document));
        const pc = w.currentDocument;
        if (pc?.exists === true && !cur) return fail(404, 'NOT_FOUND');
        if (pc?.exists === false && cur) return fail(409, 'ALREADY_EXISTS');
        if (pc?.updateTime && (!cur || iso(cur.v) !== pc.updateTime)) return fail(400, 'FAILED_PRECONDITION');
      }
      this.commits.push(body.writes);
      return Response.json({ writeResults: body.writes.map((w: any) => ({ transformResults: this.apply(w) })) });
    }
    this.reads++;
    return this.rows.has(rel(u)) ? Response.json(wire(rel(u))) : fail(404, 'NOT_FOUND');
  };
  private apply(w: any): any[] {
    const results: any[] = [];
    if (w.delete) { this.rows.delete(rel(w.delete)); return results; }
    const p = rel(w.update?.name ?? w.transform.document);
    let fields: any = structuredClone(this.rows.get(p)?.fields ?? {});
    const at = (root: any, segs: string[], create: boolean) => {
      let m = root;
      for (const s of segs.slice(0, -1)) { if (!m[s]?.mapValue) { if (!create) return null; m[s] = { mapValue: { fields: {} } }; } m = m[s].mapValue.fields ??= {}; }
      return m;
    };
    if (w.update) {
      if (!w.updateMask) fields = w.update.fields;
      else for (const fp of w.updateMask.fieldPaths) {
        const segs = splitPath(fp), k = segs.at(-1)!;
        const v = at(w.update.fields, segs, false)?.[k];
        const m = at(fields, segs, true);
        if (v === undefined) delete m[k]; else m[k] = v;
      }
    }
    for (const t of w.updateTransforms ?? w.transform?.fieldTransforms ?? []) {
      const segs = splitPath(t.fieldPath), m = at(fields, segs, true), k = segs.at(-1)!;
      m[k] = { integerValue: String(Number(m[k]?.integerValue ?? 0) + Number(t.increment.integerValue)) };
      results.push(m[k]);
    }
    this.rows.set(p, { fields, v: this.ver++ });
    return results;
  }
}

export class MemKv {
  m = new Map<string, string>();
  puts = 0;
  async get(k: string, type?: string) { const v = this.m.get(k) ?? null; return v && type === 'json' ? JSON.parse(v) : v; }
  async put(k: string, v: string) { this.puts++; this.m.set(k, v); }
}
