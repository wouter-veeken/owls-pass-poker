// Escape-by-default HTML templating.
//
//   html`<b>${userText}</b>`   -> userText is escaped
//   html`<ul>${items.map(i => html`<li>${i}</li>`)}</ul>`   -> nested templates and arrays are kept as markup
//   raw(trustedMarkup)          -> opt out of escaping for markup you control
//
// null, undefined, true and false render as nothing, so `${cond && html`...`}` works.

class SafeHtml {
  constructor(value) {
    this.value = value;
  }

  toString() {
    return this.value;
  }
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ESCAPES[ch]);
}

export function raw(value) {
  return value instanceof SafeHtml ? value : new SafeHtml(String(value ?? ''));
}

function renderValue(value) {
  if (value == null || typeof value === 'boolean') return '';
  if (value instanceof SafeHtml) return value.value;
  if (Array.isArray(value)) return value.map(renderValue).join('');
  return escapeHtml(value);
}

export function html(strings, ...values) {
  let out = strings[0];
  values.forEach((value, i) => {
    out += renderValue(value) + strings[i + 1];
  });
  return new SafeHtml(out);
}
