// visualizer.js — triangular CYK table, step explanations, navigation, tree rendering
import { esc, fmtProd } from './grammar.js';

const setStr = s => s.length ? '{' + s.join(', ') + '}' : '∅';

function renderTable(el, res, cur) {
  const { n, table, steps, grammar } = res;
  const active = steps[cur], deps = new Set();
  active.splits.forEach(sp => { deps.add(`${sp.left.i},${sp.left.len}`); deps.add(`${sp.right.i},${sp.right.len}`); });
  let html = '';
  for (let len = n; len >= 1; len--) for (let i = 0; i + len <= n; i++) {
    const c = table[i][len];
    const state = c.step > cur ? 'pending' : c.step === cur ? 'active' : 'done';
    const hasStart = state !== 'pending' && c.set.includes(grammar.startSymbol);
    const dep = deps.has(`${i},${len}`) && state === 'done';
    const label = { pending: 'not computed', active: 'evaluating…', done: 'done' }[state];
    html += `<div class="cell ${state}${hasStart ? ' has-start' : ''}${dep ? ' dep' : ''}" style="grid-column:${2 * i + len} / span 2;grid-row:${n - len + 1}">
      <div class="sub">${esc(res.input.slice(i, i + len).join(''))}</div>
      <div class="vars">${state === 'pending' ? '?' : esc(setStr(c.set))}</div><div class="st">${label}</div></div>`;
  }
  el.style.gridTemplateColumns = `repeat(${2 * n}, minmax(42px, 1fr))`;
  el.style.minWidth = `${n * 92}px`;
  el.innerHTML = html;
}

function explain(res, s, idx) {
  const code = x => `<code>${esc(x)}</code>`;
  let h = `<h4>Step ${idx + 1} of ${res.steps.length}</h4>
    <p>Evaluating substring ${code(s.sub)} — length ${s.len}, positions ${s.i + 1}–${s.i + s.len}.</p>`;
  if (s.len === 1) {
    h += s.terminal.rules.length
      ? `<p>Terminal rules that produce ${code(s.terminal.symbol)}:</p><ul>${s.terminal.rules.map(p => `<li>${code(fmtProd(p))}</li>`).join('')}</ul>`
      : `<p>No rule produces ${code(s.terminal.symbol)}, so this cell stays empty.</p>`;
  } else {
    s.splits.forEach((sp, j) => {
      h += `<div class="split"><b>Split ${j + 1}:</b> ${code(sp.left.sub)} | ${code(sp.right.sub)}
        <div>Left cell (${esc(sp.left.sub)}): <b>${esc(setStr(sp.left.set))}</b></div>
        <div>Right cell (${esc(sp.right.sub)}): <b>${esc(setStr(sp.right.set))}</b></div>`;
      h += sp.matches.length
        ? sp.matches.map(m => `<div class="match">✔ ${code(fmtProd(m.rule))} matches: ${esc(m.left)} is in the left cell and ${esc(m.right)} is in the right cell, so ${esc(m.rule.lhs)} generates ${esc(s.sub)}.</div>`).join('')
        : `<div class="nomatch">No production matches this split.</div>`;
      h += '</div>';
    });
  }
  h += `<p class="res">Resulting cell: <b>${esc(setStr(s.result))}</b>${s.result.length ? '' : ' — no rule applied, so the cell remains empty.'}</p>`;
  return h;
}

export function createStepper(els, res, onStep) {
  let cur = 0;
  const N = res.steps.length;
  const render = () => {
    renderTable(els.table, res, cur);
    els.explain.innerHTML = explain(res, res.steps[cur], cur);
    els.counter.textContent = `Step ${cur + 1} of ${N}`;
    els.prev.disabled = cur === 0;
    els.next.disabled = cur === N - 1;
    onStep(cur, N);
  };
  els.prev.onclick = () => { if (cur > 0) { cur--; render(); } };
  els.next.onclick = () => { if (cur < N - 1) { cur++; render(); } };
  render();
}

export function renderTree(el, tree) {
  const node = t => t.leaf
    ? `<div class="tn"><div class="tl leaf">${esc(t.symbol)}</div></div>`
    : `<div class="tn"><div class="tl nt">${esc(t.symbol)}<small>${esc(fmtProd(t.rule))}</small></div><div class="tk">${t.children.map(node).join('')}</div></div>`;
  el.innerHTML = `<div class="tree">${node(tree)}</div>`;
}
