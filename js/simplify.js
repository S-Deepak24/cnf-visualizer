// simplify.js — ε-elimination, unit-elimination, useless-symbol removal
import { dedupe, prodKey } from './grammar.js';
 
export function findNullable(g) {
  const nullable = new Set();
  let changed = true;
  while (changed) {
    changed = false;
    for (const p of g.productions)
      if (!nullable.has(p.lhs) && p.rhs.every(s => nullable.has(s))) { nullable.add(p.lhs); changed = true; }
  }
  return nullable;
}
export function findGenerating(g) {
  const nts = new Set(g.nonTerminals), gen = new Set();
  let changed = true;
  while (changed) {
    changed = false;
    for (const p of g.productions)
      if (!gen.has(p.lhs) && p.rhs.every(s => !nts.has(s) || gen.has(s))) { gen.add(p.lhs); changed = true; }
  }
  return gen;
}
export function findReachable(g) {
  const nts = new Set(g.nonTerminals), reach = new Set([g.startSymbol]), q = [g.startSymbol];
  while (q.length) {
    const x = q.pop();
    for (const p of g.productions) if (p.lhs === x)
      for (const s of p.rhs) if (nts.has(s) && !reach.has(s)) { reach.add(s); q.push(s); }
  }
  return reach;
}
const newOnes = (after, before) => { const k = new Set(before.map(prodKey)); return after.filter(p => !k.has(prodKey(p))); };
 
export function eliminateEpsilon(g) {
  const nullable = findNullable(g);
  const out = [];
  for (const p of g.productions) {
    if (!p.rhs.length) continue;
    let variants = [[]];
    for (const sym of p.rhs) {
      const next = [];
      for (const v of variants) { next.push([...v, sym]); if (nullable.has(sym)) next.push(v); }
      variants = next;
    }
    variants.filter(v => v.length).forEach(v => out.push({ lhs: p.lhs, rhs: v }));
  }
  let nts = [...g.nonTerminals], start = g.startSymbol, newStart = null;
  if (nullable.has(start)) {
    const used = new Set(nts); let i = 0;
    while (used.has(start + i)) i++;
    newStart = start + i; // fresh start symbol, never on a RHS
    out.unshift({ lhs: newStart, rhs: [start] }, { lhs: newStart, rhs: [] });
    nts.unshift(newStart); start = newStart;
  }
  const productions = dedupe(out);
  return {
    grammar: { startSymbol: start, nonTerminals: nts, productions },
    nullable: g.nonTerminals.filter(x => nullable.has(x)),
    removed: g.productions.filter(p => !p.rhs.length),
    added: newOnes(productions, g.productions), newStart
  };
}
 
export function eliminateUnit(g) {
  const nts = new Set(g.nonTerminals);
  const isUnit = p => p.rhs.length === 1 && nts.has(p.rhs[0]);
  const closures = {};
  for (const A of g.nonTerminals) {
    const seen = [A];
    for (let i = 0; i < seen.length; i++)
      for (const p of g.productions) if (p.lhs === seen[i] && isUnit(p) && !seen.includes(p.rhs[0])) seen.push(p.rhs[0]);
    closures[A] = seen;
  }
  const out = [];
  for (const A of g.nonTerminals)
    for (const B of closures[A])
      for (const p of g.productions) if (p.lhs === B && !isUnit(p)) out.push({ lhs: A, rhs: p.rhs });
  const productions = dedupe(out);
  return {
    grammar: { ...g, productions }, closures,
    removed: g.productions.filter(isUnit), added: newOnes(productions, g.productions)
  };
}
 
export function removeUseless(g) {
  const gen = findGenerating(g);
  if (!gen.has(g.startSymbol))
    throw new Error('The start symbol cannot derive any terminal string, so the language is empty. Check your grammar.');
  const nts = new Set(g.nonTerminals);
  const nonGenerating = g.nonTerminals.filter(x => !gen.has(x));
  const g1 = {
    startSymbol: g.startSymbol, nonTerminals: g.nonTerminals.filter(x => gen.has(x)),
    productions: g.productions.filter(p => gen.has(p.lhs) && p.rhs.every(s => !nts.has(s) || gen.has(s)))
  };
  const reach = findReachable(g1);
  const unreachable = g1.nonTerminals.filter(x => !reach.has(x));
  const g2 = {
    startSymbol: g.startSymbol, nonTerminals: g1.nonTerminals.filter(x => reach.has(x)),
    productions: g1.productions.filter(p => reach.has(p.lhs))
  };
  return { grammar: g2, nonGenerating, unreachable, removed: newOnes(g.productions, g2.productions) };
}
 
export function simplify(g) {
  const epsilon = eliminateEpsilon(g);
  const unit = eliminateUnit(epsilon.grammar);
  const useless = removeUseless(unit.grammar);
  return { epsilon, unit, useless, grammar: useless.grammar };
}
