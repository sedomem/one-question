import type { Env } from '../env';
import { accessToken } from './google';
import { ApiError, chunk } from './util';
import { encode, encodeFields, decodeFields, type FsFields, type FsValue } from './fsvalue';

export interface Doc<T = Record<string, any>> { id: string; path: string; data: T; updateTime?: string; createTime?: string }

export type Precondition = { exists: boolean } | { updateTime: string };
export type Write =
  | { update: { name: string; fields: FsFields }; updateMask?: { fieldPaths: string[] }; updateTransforms?: FieldTransform[]; currentDocument?: Precondition }
  | { delete: string; currentDocument?: Precondition }
  | { transform: { document: string; fieldTransforms: FieldTransform[] }; currentDocument?: Precondition };
export interface FieldTransform { fieldPath: string; increment?: FsValue; setToServerValue?: 'REQUEST_TIME'; maximum?: FsValue; minimum?: FsValue }

type Op = 'EQUAL' | 'NOT_EQUAL' | 'LESS_THAN' | 'LESS_THAN_OR_EQUAL' | 'GREATER_THAN' | 'GREATER_THAN_OR_EQUAL' | 'IN' | 'ARRAY_CONTAINS';
export interface Query {
  collection: string;
  parent?: string; // relative doc path for subcollections, e.g. users/abc
  where?: [string, Op, unknown][];
  orderBy?: [string, 'ASCENDING' | 'DESCENDING'][];
  limit?: number;
  offset?: number;
  select?: string[];
}

export class Firestore {
  readonly root: string; // projects/x/databases/(default)/documents
  readonly base = 'https://firestore.googleapis.com/v1/';
  constructor(private env: Env) {
    this.root = `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`;
  }
  name(path: string) { return `${this.root}/${path}`; }
  ref(path: string): FsValue { return { referenceValue: this.name(path) }; }

  private async call<T>(url: string, init: RequestInit = {}): Promise<T> {
    const token = await accessToken(this.env);
    const res = await fetch(this.base + url, {
      ...init,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...(init.headers || {}) },
    });
    if (res.status === 404 && (!init.method || init.method === 'GET')) return null as T;
    if (!res.ok) {
      let status = '', message = '';
      try { const j = (await res.json()) as any; status = j?.error?.status ?? ''; message = j?.error?.message ?? ''; } catch {}
      if (status === 'ALREADY_EXISTS' || status === 'FAILED_PRECONDITION' || status === 'ABORTED' || res.status === 409)
        throw new ApiError(409, 'CONFLICT', message || status);
      if (status === 'NOT_FOUND') throw new ApiError(404, 'NOT_FOUND', message);
      console.error('firestore error', res.status, status, message);
      throw new ApiError(502, 'FIRESTORE_ERROR', `${status} ${message}`.slice(0, 300));
    }
    return (await res.json()) as T;
  }

  private toDoc<T>(d: { name: string; fields?: FsFields; updateTime?: string; createTime?: string }): Doc<T> {
    const path = d.name.slice(this.root.length + 1);
    return { id: path.split('/').pop()!, path, data: decodeFields(d.fields) as T, updateTime: d.updateTime, createTime: d.createTime };
  }

  async get<T = Record<string, any>>(path: string): Promise<Doc<T> | null> {
    const d = await this.call<any>(this.name(path));
    return d ? this.toDoc<T>(d) : null;
  }

  async getMany<T = Record<string, any>>(paths: string[]): Promise<Map<string, Doc<T>>> {
    const out = new Map<string, Doc<T>>();
    for (const c of chunk([...new Set(paths)], 100)) {
      const res = await this.call<any[]>(`${this.root}:batchGet`, { method: 'POST', body: JSON.stringify({ documents: c.map((p) => this.name(p)) }) });
      for (const r of res) if (r.found) { const d = this.toDoc<T>(r.found); out.set(d.path, d); }
    }
    return out;
  }

  private structured(q: Query) {
    const filters = (q.where ?? []).map(([field, op, value]) => ({
      fieldFilter: { field: { fieldPath: field }, op, value: field === '__name__' ? this.ref(String(value)) : encode(value) },
    }));
    return {
      from: [{ collectionId: q.collection }],
      ...(filters.length === 1 ? { where: filters[0] } : filters.length ? { where: { compositeFilter: { op: 'AND', filters } } } : {}),
      ...(q.orderBy ? { orderBy: q.orderBy.map(([f, d]) => ({ field: { fieldPath: f }, direction: d })) } : {}),
      ...(q.select ? { select: { fields: q.select.map((f) => ({ fieldPath: f })) } } : {}),
      ...(q.limit ? { limit: q.limit } : {}),
      ...(q.offset ? { offset: q.offset } : {}),
    };
  }

  async query<T = Record<string, any>>(q: Query): Promise<Doc<T>[]> {
    const parent = q.parent ? this.name(q.parent) : this.root;
    const res = await this.call<any[]>(`${parent}:runQuery`, { method: 'POST', body: JSON.stringify({ structuredQuery: this.structured(q) }) });
    return res.filter((r) => r.document).map((r) => this.toDoc<T>(r.document));
  }

  async count(q: Query): Promise<number> {
    const parent = q.parent ? this.name(q.parent) : this.root;
    const res = await this.call<any[]>(`${parent}:runAggregationQuery`, {
      method: 'POST',
      body: JSON.stringify({ structuredAggregationQuery: { structuredQuery: this.structured(q), aggregations: [{ alias: 'n', count: {} }] } }),
    });
    return Number(res?.[0]?.result?.aggregateFields?.n?.integerValue ?? 0);
  }

  /** Iterate all docs of a (small/medium) query via cursor-less pagination using __name__ ordering. */
  async queryAll<T = Record<string, any>>(q: Omit<Query, 'limit' | 'offset'>, pageSize = 300, max = 20000): Promise<Doc<T>[]> {
    const out: Doc<T>[] = [];
    let last: string | null = null;
    for (;;) {
      const where = [...(q.where ?? [])];
      if (last) where.push(['__name__', 'GREATER_THAN', last]);
      const page = await this.query<T>({ ...q, where, orderBy: [['__name__', 'ASCENDING']], limit: pageSize });
      out.push(...page);
      if (page.length < pageSize || out.length >= max) return out;
      last = page[page.length - 1].path;
    }
  }

  async commit(writes: Write[]): Promise<any> {
    if (!writes.length) return null;
    if (writes.length > 500) throw new Error('commit > 500 writes');
    return this.call(`${this.root}:commit`, { method: 'POST', body: JSON.stringify({ writes }) });
  }
  /** Non-atomic: commits in chunks of 450. */
  async commitChunked(writes: Write[]): Promise<void> {
    for (const c of chunk(writes, 450)) await this.commit(c);
  }

  // ---------- write builders ----------
  /** Merge-set given fields (updateMask = top-level keys, or explicit paths). */
  set(path: string, data: Record<string, unknown>, o: { merge?: boolean; precondition?: Precondition; transforms?: FieldTransform[] } = {}): Write {
    const w: any = { update: { name: this.name(path), fields: encodeFields(data) } };
    if (o.merge !== false) w.updateMask = { fieldPaths: Object.keys(data).filter((k) => data[k] !== undefined).map(quote) };
    if (o.transforms?.length) w.updateTransforms = o.transforms;
    if (o.precondition) w.currentDocument = o.precondition;
    return w;
  }
  /** Update specific (possibly nested) field paths; values keyed by already-quoted field path. Undefined value → delete field. */
  patch(path: string, paths: Record<string, unknown>, o: { precondition?: Precondition; transforms?: FieldTransform[] } = {}): Write {
    const fields: Record<string, unknown> = {};
    for (const [fp, v] of Object.entries(paths)) if (v !== undefined) setNested(fields, splitPath(fp), v);
    const w: any = { update: { name: this.name(path), fields: encodeFields(fields) }, updateMask: { fieldPaths: Object.keys(paths) } };
    if (o.transforms?.length) w.updateTransforms = o.transforms;
    if (o.precondition) w.currentDocument = o.precondition;
    return w;
  }
  create(path: string, data: Record<string, unknown>): Write {
    return { update: { name: this.name(path), fields: encodeFields(data) }, currentDocument: { exists: false } };
  }
  del(path: string, precondition?: Precondition): Write {
    return precondition ? { delete: this.name(path), currentDocument: precondition } : { delete: this.name(path) };
  }
  transform(path: string, transforms: FieldTransform[], precondition?: Precondition): Write {
    const w: any = { transform: { document: this.name(path), fieldTransforms: transforms } };
    if (precondition) w.currentDocument = precondition;
    return w;
  }
}

export const inc = (fieldPath: string, by = 1): FieldTransform => ({ fieldPath, increment: { integerValue: String(by) } });
export const serverTime = (fieldPath: string): FieldTransform => ({ fieldPath, setToServerValue: 'REQUEST_TIME' });
const quote = (k: string) => (/^[a-zA-Z_][a-zA-Z_0-9]*$/.test(k) ? k : '`' + k.replace(/\\/g, '\\\\').replace(/`/g, '\\`') + '`');

/** Split a Firestore field path (with backtick-quoted segments) into raw segments. */
export function splitPath(fp: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < fp.length) {
    if (fp[i] === '`') {
      let s = '';
      i++;
      while (i < fp.length && fp[i] !== '`') { if (fp[i] === '\\') i++; s += fp[i++]; }
      i++; // closing `
      out.push(s);
    } else {
      let j = fp.indexOf('.', i);
      if (j < 0) j = fp.length;
      out.push(fp.slice(i, j));
      i = j;
    }
    if (fp[i] === '.') i++;
  }
  return out;
}
function setNested(o: Record<string, any>, segs: string[], v: unknown) {
  let cur = o;
  for (let i = 0; i < segs.length - 1; i++) cur = cur[segs[i]] ??= {};
  cur[segs[segs.length - 1]] = v;
}
