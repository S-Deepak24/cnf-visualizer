// parseTree.js — rebuild a parse tree from CYK backpointers
export function buildParseTree(res) {
  if (!res.accepted) return null;
  const start = res.grammar.startSymbol;
  if (res.n === 0)
    return { symbol: start, rule: { lhs: start, rhs: [] }, alternatives: 1, children: [{ symbol: 'ε', leaf: true }] };
  const build = (v, i, len) => {
    const bps = res.table[i][len].back.get(v), bp = bps[0];
    if ('terminal' in bp)
      return { symbol: v, rule: bp.rule, alternatives: bps.length, children: [{ symbol: bp.terminal, leaf: true }] };
    return { symbol: v, rule: bp.rule, alternatives: bps.length,
      children: [build(bp.left.v, bp.left.i, bp.left.len), build(bp.right.v, bp.right.i, bp.right.len)] };
  };
  return build(start, 0, res.n);
}
export const treeLeaves = t => t.leaf ? [t.symbol] : t.children.flatMap(treeLeaves);
export const treeRules = t => t.leaf ? [] : [t.rule, ...t.children.flatMap(treeRules)];
export const treeAmbiguous = t => !t.leaf && (t.alternatives > 1 || t.children.some(treeAmbiguous));
