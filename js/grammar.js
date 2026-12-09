// grammar.js — parsing, validation, tokenizing and formatting helpers
export const EPS = 'ε';
const EPS_WORDS = new Set(['ε', 'epsilon', 'eps']);

export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const prodKey = p => p.lhs + '\u0001' + p.rhs.join('\u0001');
export function dedupe(prods) {
  const seen = new Set();
  return prods.filter(p => !seen.has(prodKey(p)) && seen.add(prodKey(p)));
}
export function terminalsOf(g) {
  const nts = new Set(g.nonTerminals), ts = new Set();
  g.productions.forEach(p => p.rhs.forEach(s => { if (!nts.has(s)) ts.add(s); }));
  return ts;
}
export const fmtRhs = rhs => !rhs.length ? EPS : rhs.every(s => s.length === 1) ? rhs.join('') : rhs.join(' ');
export const fmtProd = p => `${p.lhs} → ${fmtRhs(p.rhs)}`;
export function fmtGrammar(g) {
  return g.nonTerminals
    .map(nt => [nt, g.productions.filter(p => p.lhs === nt).map(p => fmtRhs(p.rhs))])
    .filter(([, alts]) => alts.length)
    .map(([nt, alts]) => `${nt} → ${alts.join(' | ')}`).join('\n');
}

function tokenize(alt, sortedNTs, line) {
  const words = alt.split(/\s+/);
  if (words.length === 1 && EPS_WORDS.has(words[0].toLowerCase())) return [];
  const out = [];
  for (const w of words) {
    let i = 0;
    while (i < w.length) {
      const nt = sortedNTs.find(x => w.startsWith(x, i)); // longest known non-terminal first
      if (nt) { out.push(nt); i += nt.length; continue; }
      const ch = w[i];
      if (/[A-Z]/.test(ch)) throw new Error(`Line ${line}: "${ch}" in "${alt}" looks like a non-terminal but has no production (undefined non-terminal).`);
      if (ch === 'ε') throw new Error(`Line ${line}: ε must stand alone, e.g. "A -> ε".`);
      out.push(ch); i++;
    }
  }
  return out;
}

export function parseGrammar(text, startSymbol) {
  const lines = text.split(/\r?\n/).map((t, i) => ({ t: t.trim(), n: i + 1 })).filter(l => l.t);
  if (!lines.length) throw new Error('The grammar is empty. Enter at least one production.');
  const raw = [], nts = [];
  for (const { t, n } of lines) {
    const m = t.match(/^([^\s\-→]+)\s*(?:->|→)(.*)$/);
    if (!m) throw new Error(`Line ${n}: malformed production "${t}". Use the form  A -> aB | b.`);
    const lhs = m[1];
    if (!/^[A-Z][A-Za-z0-9_']*$/.test(lhs)) throw new Error(`Line ${n}: left side "${lhs}" must be a non-terminal starting with an uppercase letter.`);
    if (!nts.includes(lhs)) nts.push(lhs);
    for (const alt of m[2].split('|').map(s => s.trim())) {
      if (!alt) throw new Error(`Line ${n}: empty alternative. Write ε for the empty string.`);
      raw.push({ lhs, alt, n });
    }
  }
  const start = (startSymbol || '').trim();
  if (!start) throw new Error('Please enter a start symbol.');
  if (!nts.includes(start)) throw new Error(`Start symbol "${start}" is not defined on the left side of any production.`);
  const sorted = [...nts].sort((a, b) => b.length - a.length);
  const productions = dedupe(raw.map(r => ({ lhs: r.lhs, rhs: tokenize(r.alt, sorted, r.n) })));
  return { startSymbol: start, nonTerminals: nts, productions };
}
