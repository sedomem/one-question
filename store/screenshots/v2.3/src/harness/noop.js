// Any export of a native module: callable, returns a promise of an empty object.
const fn = new Proxy(function () {}, {
  apply: () => Promise.resolve({}),
  construct: () => ({}),
  get: (t, k) => (k === 'prototype' ? t.prototype : k === 'then' || typeof k === 'symbol' ? undefined : fn),
});
module.exports = new Proxy({}, { get: (_, k) => (k === '__esModule' ? true : k === 'then' ? undefined : fn), has: () => true });
