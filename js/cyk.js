// cyk.js — CYK algorithm with step events and backpointers
const MAX_BACKPOINTERS = 4;

export function runCYK(g, input) {
  const w = [...input], n = w.length, start = g.startSymbol;
  const order = new Map(g.nonTerminals.map((x, i) => [x, i]));
  const hasEps = g.productions.some(p => p.lhs === start && p.rhs.length === 0);
  const term = new Map(), bin = new Map();
  for (const p of g.productions) {
    if (p.rhs.length === 1) (term.get(p.rhs[0]) || term.set(p.rhs[0], []).get(p.rhs[0])).push(p);
    else if (p.rhs.length === 2) { const k = p.rhs.join(' '); (bin.get(k) || bin.set(k, []).get(k)).push(p); }
  }
  const table = Array.from({ length: n }, () => []);
  const steps = [];
  const addBack = (cell, v, bp) => {
    const arr = cell.back.get(v) || cell.back.set(v, []).get(v);
    if (arr.length < MAX_BACKPOINTERS) arr.push(bp);
  };
  for (let len = 1; len <= n; len++) {
    for (let i = 0; i + len <= n; i++) {
      const cell = { back: new Map(), set: [], step: steps.length };
      const step = { i, len, sub: w.slice(i, i + len).join(''), splits: [], terminal: null, result: [] };
      if (len === 1) {
        const rules = term.get(w[i]) || [];
        rules.forEach(p => addBack(cell, p.lhs, { rule: p, terminal: w[i] }));
        step.terminal = { symbol: w[i], rules };
      } else {
        for (let k = 1; k < len; k++) {
          const L = table[i][k], R = table[i + k][len - k];
          const split = {
            k, matches: [],
            left: { i, len: k, sub: w.slice(i, i + k).join(''), set: L.set },
            right: { i: i + k, len: len - k, sub: w.slice(i + k, i + len).join(''), set: R.set }
          };
          for (const l of L.set) for (const r of R.set)
            for (const p of bin.get(l + ' ' + r) || []) {
              split.matches.push({ rule: p, left: l, right: r });
              addBack(cell, p.lhs, { rule: p, k, left: { v: l, i, len: k }, right: { v: r, i: i + k, len: len - k } });
            }
          step.splits.push(split);
        }
      }
      cell.set = [...cell.back.keys()].sort((a, b) => order.get(a) - order.get(b));
      step.result = cell.set;
      table[i][len] = cell;
      steps.push(step);
    }
  }
  const accepted = n === 0 ? hasEps : table[0][n].back.has(start);
  return { grammar: g, input: w, n, table, steps, accepted, hasEps };
}
