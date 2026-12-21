/* Presentation only. Android compares versionCode and verifies the signed package. */
(() => {
  'use strict';
  const valid = v => typeof v === 'string' && /^\d+\.\d+\.\d+$/.test(v);
  const positive = n => Number.isSafeInteger(n) && n > 0;
  const title = v => valid(v) ? 'Ver. ' + v : '—';
  const detail = (v, code) => valid(v)
    ? v + (positive(code) ? '（Build ' + code + '）' : '')
    : '—';
  const resource = n => positive(n) ? 'V' + n : '—';
  function apply(nodes, version) {
    for (const node of nodes) {
      const launch = node.id === 'launchVersion';
      node.textContent = valid(version)
        ? (launch ? title(version) : '客户端版本 ' + version)
        : (launch ? 'WEB PREVIEW' : 'ANDROID · WEB PREVIEW');
    }
  }
  const api = Object.freeze({valid, title, detail, resource, apply});
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.AstralVersionLabels = api;
})();
