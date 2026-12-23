'use strict';
// Small validator used for every IPC message and every action input.
// The same description also produces the JSON Schema that models see for tools.

class ValidationError extends Error {
  constructor(path, message) { super(`${path || 'value'} ${message}`); this.name = 'ValidationError'; this.code = 'invalid'; }
}
const node = (kind, opts, check, json) => ({
  kind, optional: !!opts.optional, description: opts.description,
  check(value, path = '') {
    if (value === undefined || value === null) {
      if (opts.default !== undefined) return structuredClone(opts.default);
      if (opts.optional) return undefined;
      throw new ValidationError(path, 'is required');
    }
    return check(value, path);
  },
  json() { return { ...json(), ...(opts.description ? { description: opts.description } : {}) }; }
});

const s = {
  str: (opts = {}) => node('string', opts, (v, p) => {
    if (typeof v !== 'string') throw new ValidationError(p, 'must be text');
    const out = opts.trim === false ? v : v.trim();
    const max = opts.max ?? 4000;
    if (out.length > max) throw new ValidationError(p, `is too long (max ${max})`);
    if (out.length < (opts.min ?? 0)) throw new ValidationError(p, opts.min === 1 ? 'is required' : `is too short (min ${opts.min})`);
    if (opts.enum && !opts.enum.includes(out)) throw new ValidationError(p, `must be one of: ${opts.enum.join(', ')}`);
    if (opts.pattern && out && !opts.pattern.test(out)) throw new ValidationError(p, 'has the wrong format');
    return out;
  }, () => ({ type: 'string', ...(opts.enum ? { enum: opts.enum.filter(Boolean) } : {}) })), // Gemini refuses every tool when one choice is empty; leaving the field out means the same
  num: (opts = {}) => node('number', opts, (v, p) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new ValidationError(p, 'must be a number');
    if (opts.int && !Number.isInteger(v)) throw new ValidationError(p, 'must be a whole number');
    if (opts.min !== undefined && v < opts.min) throw new ValidationError(p, `must be at least ${opts.min}`);
    if (opts.max !== undefined && v > opts.max) throw new ValidationError(p, `must be at most ${opts.max}`);
    return v;
  }, () => ({ type: opts.int ? 'integer' : 'number' })),
  bool: (opts = {}) => node('boolean', opts, (v, p) => {
    if (typeof v !== 'boolean') throw new ValidationError(p, 'must be true or false');
    return v;
  }, () => ({ type: 'boolean' })),
  arr: (item, opts = {}) => node('array', opts, (v, p) => {
    if (!Array.isArray(v)) throw new ValidationError(p, 'must be a list');
    if (v.length > (opts.max ?? 200)) throw new ValidationError(p, `has too many items (max ${opts.max ?? 200})`);
    return v.map((x, i) => item.check(x, `${p}[${i}]`));
  }, () => ({ type: 'array', items: item.json() })),
  obj: (fields, opts = {}) => ({
    ...node('object', opts, (v, p) => {
      if (typeof v !== 'object' || Array.isArray(v)) throw new ValidationError(p, 'must be an object');
      for (const key of Object.keys(v)) if (!Object.hasOwn(fields, key)) throw new ValidationError(p ? `${p}.${key}` : key, 'is not expected');
      const out = {};
      for (const [key, f] of Object.entries(fields)) {
        const r = f.check(v[key], p ? `${p}.${key}` : key);
        if (r !== undefined) out[key] = r;
      }
      return out;
    }, () => ({
      type: 'object',
      properties: Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f.json()])),
      required: Object.entries(fields).filter(([, f]) => !f.optional).map(([k]) => k)
    })),
    fields
  }),
  // Free-form JSON with a size limit, for records whose shape belongs to the 2.2 modules.
  any: (opts = {}) => node('any', opts, (v, p) => {
    let text; try { text = JSON.stringify(v); } catch { throw new ValidationError(p, 'must be plain data'); }
    if (text === undefined) throw new ValidationError(p, 'must be plain data');
    if (text.length > (opts.maxJson ?? 200000)) throw new ValidationError(p, 'is too large');
    return JSON.parse(text);
  }, () => ({ type: 'object' })),
  none: () => ({ kind: 'none', optional: true, check(v) { if (v !== undefined && v !== null) throw new ValidationError('', 'takes no input'); return undefined; }, json: () => ({ type: 'object', properties: {} }) })
};
const id = (opts = {}) => s.str({ max: 80, min: 1, pattern: /^[A-Za-z0-9_.:-]+$/, ...opts });
const date = (opts = {}) => s.str({ max: 10, pattern: /^\d{4}-\d{2}-\d{2}$/, ...opts });
const time = (opts = {}) => s.str({ max: 5, pattern: /^([01]\d|2[0-3]):[0-5]\d$/, ...opts });
module.exports = { s, id, date, time, ValidationError };
