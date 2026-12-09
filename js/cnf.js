// cnf.js — Chomsky Normal Form conversion and validation
import { dedupe, fmtProd } from './grammar.js';
import { findGenerating, findReachable } from './simplify.js';

export function toCNF(g) {
  const nts = new Set(g.nonTerminals), used = new Set(g.nonTerminals), added = [];
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  const fresh = () => {
    let name = letters.find(c => !used.has(c));
    if (!name) { let i = 1; while (used.has('N' + i)) i++; name = 'N' + i; }
    used.add(name); added.push(name); return name;
  };
  const report = [];
  // Step A: replace terminals inside RHS of length >= 2
  const termMap = new Map(), termRules = [];
  const stepA = g.productions.map(p => {
    if (p.rhs.length < 2) return p;
    return { lhs: p.lhs, rhs: p.rhs.map(s => {
      if (nts.has(s)) return s;
      if (!termMap.has(s)) { const h = fresh(); termMap.set(s, h); termRules.push({ lhs: h, rhs: [s] }); }
      return termMap.get(s);
    }) };
  });
  termMap.forEach((h, t) => report.push(`Step A: terminal "${t}" inside a longer right-hand side was replaced by the new variable ${h} (${h} → ${t}).`));
  stepA.push(...termRules);
  // Step B: break long RHS into binary productions
  const final = [];
  for (const p of stepA) {
    if (p.rhs.length <= 2) { final.push(p); continue; }
    let lhs = p.lhs, rest = p.rhs; const made = [];
    while (rest.length > 2) {
      const h = fresh(); made.push(h);
      final.push({ lhs, rhs: [rest[0], h] });
      lhs = h; rest = rest.slice(1);
    }
    final.push({ lhs, rhs: rest });
    report.push(`Step B: ${fmtProd(p)} was split into binary productions using helper variable(s) ${made.join(', ')}.`);
  }
  if (!report.length) report.push('The simplified grammar was already in a shape that needed no terminal replacement or splitting.');
  const grammar = { startSymbol: g.startSymbol, nonTerminals: [...g.nonTerminals, ...added], productions: dedupe(final) };
  return { grammar, report, validation: validateCNF(grammar) };
}

export function validateCNF(g) {
  const errors = [], nts = new Set(g.nonTerminals);
  if (!nts.has(g.startSymbol)) errors.push('Start symbol is not a non-terminal.');
  const startOnRhs = g.productions.some(p => p.rhs.includes(g.startSymbol));
  for (const p of g.productions) {
    const s = fmtProd(p);
    if (!nts.has(p.lhs)) errors.push(`${s}: left side is not a non-terminal.`);
    if (p.rhs.length === 0) {
      if (p.lhs !== g.startSymbol) errors.push(`${s}: ε-production on a non-start symbol.`);
      else if (startOnRhs) errors.push(`${s}: start symbol appears on a right-hand side, so ε is not permitted.`);
    } else if (p.rhs.length === 1) {
      if (nts.has(p.rhs[0])) errors.push(`${s}: unit production remains.`);
    } else if (p.rhs.length === 2) {
      if (!p.rhs.every(x => nts.has(x))) errors.push(`${s}: a binary production must have two non-terminals.`);
    } else errors.push(`${s}: right side is longer than 2 symbols.`);
  }
  const gen = findGenerating(g), reach = findReachable(g);
  g.nonTerminals.forEach(x => {
    if (!gen.has(x)) errors.push(`${x} is non-generating (useless).`);
    if (!reach.has(x)) errors.push(`${x} is unreachable (useless).`);
  });
  return { ok: errors.length === 0, errors };
}
