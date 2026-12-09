// main.js — wires the UI to the algorithm modules
import { parseGrammar, fmtGrammar, fmtProd, terminalsOf, esc } from './grammar.js';
import { simplify } from './simplify.js';
import { runCYK } from './cyk.js';
import { toCNF } from './cnf.js';
import { buildParseTree, treeLeaves, treeRules, treeAmbiguous } from './parseTree.js';
import { createStepper, renderTree } from './visualizer.js';

const $ = id => document.getElementById(id);
const SAMPLE = { g: 'S -> AB\nA -> aA | a\nB -> bB | b', s: 'S' };
const TEST = { g: 'S -> AB | ε\nA -> B\nB -> b\nU -> u', s: 'S' };
const SECS = ['sec-simplify', 'sec-cnf', 'sec-string', 'sec-cyk', 'sec-tree']; // workflow stages 2..6
let cnf = null, res = null;

const reveal = upto => SECS.forEach((id, i) => { $(id).hidden = i + 2 > upto; });
const progress = n => document.querySelectorAll('#progress li').forEach(li => {
  const k = +li.dataset.n; li.className = k < n ? 'done' : k === n ? 'active' : '';
});
const banner = (id, text, kind = 'err') => { $(id).innerHTML = text ? `<div class="msg ${kind}">${esc(text)}</div>` : ''; };
function resetAll() { cnf = null; res = null; reveal(1); progress(1); banner('grammarMsg', ''); }

const pre = g => `<pre>${esc(fmtGrammar(g))}</pre>`;
const ul = a => a.length ? `<ul>${a.map(x => `<li><code>${esc(x)}</code></li>`).join('')}</ul>` : '<p class="muted">None.</p>';
const setS = a => a.length ? `{${a.join(', ')}}` : '∅';

function renderSimplify(g, s) {
  const { epsilon: e, unit: u, useless: z } = s;
  const closures = Object.entries(u.closures).filter(([, c]) => c.length > 1).map(([a, c]) => `Unit(${a}) = {${c.join(', ')}}`);
  return `<div class="card inner"><h3>Original grammar</h3>${pre(g)}</div>
  <div class="card inner"><h3>A. Null (ε) production elimination</h3>
    <p>Nullable variables (fixed point): <b>${esc(setS(e.nullable))}</b></p>
    <p>ε-productions removed:</p>${ul(e.removed.map(fmtProd))}
    <p>Productions added by omitting nullable symbols:</p>${ul(e.added.map(fmtProd))}
    ${e.newStart ? `<p class="note">The start symbol is nullable, so a fresh start symbol <b>${esc(e.newStart)}</b> was added with ${esc(e.newStart)} → ${esc(g.startSymbol)} | ε. This keeps ε in the language and ${esc(e.newStart)} never appears on a right-hand side.</p>` : '<p class="muted">ε is not in the language, so no fresh start symbol is needed.</p>'}
    <p>Grammar after this step:</p>${pre(e.grammar)}</div>
  <div class="card inner"><h3>B. Unit production elimination</h3>
    <p>Unit closures:</p>${ul(closures)}
    <p>Unit productions removed:</p>${ul(u.removed.map(fmtProd))}
    <p>Productions added:</p>${ul(u.added.map(fmtProd))}
    <p>Grammar after this step:</p>${pre(u.grammar)}</div>
  <div class="card inner"><h3>C. Useless symbol elimination</h3>
    <p>1. Non-generating non-terminals removed: <b>${esc(setS(z.nonGenerating))}</b></p>
    <p>2. Unreachable non-terminals removed: <b>${esc(setS(z.unreachable))}</b></p>
    <p>Productions removed:</p>${ul(z.removed.map(fmtProd))}
    <p>Simplified grammar:</p>${pre(z.grammar)}</div>`;
}
function renderCnf(g, s, c) {
  const v = c.validation;
  return `<div class="two"><div class="card inner"><h3>Original grammar</h3>${pre(g)}</div>
    <div class="card inner"><h3>Final CNF grammar</h3>${pre(c.grammar)}</div></div>
    <div class="card inner"><h3>Conversion report</h3>${ul(c.report)}</div>
    <div class="msg ${v.ok ? 'ok' : 'err'}">${v.ok
      ? '✔ Valid CNF: every production is A → BC or A → a' + (c.grammar.productions.some(p => !p.rhs.length) ? ', plus the permitted ' + esc(c.grammar.startSymbol) + ' → ε.' : '.')
      : '✘ CNF validation failed:<ul>' + v.errors.map(x => `<li>${esc(x)}</li>`).join('') + '</ul>'}</div>`;
}

function convert() {
  resetAll();
  try {
    const g = parseGrammar($('grammar').value, $('start').value);
    const s = simplify(g), c = toCNF(s.grammar);
    $('simplifyOut').innerHTML = renderSimplify(g, s);
    $('cnfOut').innerHTML = renderCnf(g, s, c);
    reveal(3); progress(3);
    if (!c.validation.ok) return;
    cnf = c.grammar; reveal(4); progress(4);
    $('terminals').textContent = [...terminalsOf(cnf)].join(', ') || '—';
    banner('stringMsg', '');
  } catch (err) { banner('grammarMsg', err.message); }
}

function hideResult() {
  $('resultBox').innerHTML = '';
  $('treeOut').innerHTML = '<p class="muted">The parse tree appears after the final CYK step is reached.</p>';
  $('treeInfo').innerHTML = '';
}
const hasAlt = treeAmbiguous;
function showResult() {
  const w = res.input.join('') || 'ε';
  if (!res.accepted) {
    $('resultBox').innerHTML = `<div class="msg err">✘ "${esc(w)}" is REJECTED — ${res.n ? `${esc(res.grammar.startSymbol)} is not in the full-string cell` : 'ε is not in the language'}.</div>`;
    $('treeOut').innerHTML = '<p class="muted">No parse tree: there is no complete derivation from the start symbol for this input.</p>';
    return;
  }
  $('resultBox').innerHTML = `<div class="msg ok">✔ "${esc(w)}" is ACCEPTED — ${res.n ? `${esc(res.grammar.startSymbol)} appears in the full-string cell` : 'the grammar contains ' + esc(res.grammar.startSymbol) + ' → ε'}.</div>`;
  const tree = buildParseTree(res);
  const leaves = treeLeaves(tree).filter(x => x !== 'ε').join('');
  renderTree($('treeOut'), tree);
  $('treeInfo').innerHTML = `<p>Leaves read left to right: <b>${esc(leaves || 'ε')}</b> ${leaves === res.input.join('') ? '✔ matches the input' : '✘ MISMATCH'}.</p>
    <p>Productions used (top-down):</p>${ul(treeRules(tree).map(fmtProd))}
    ${hasAlt(tree) ? '<p class="note">This grammar gives more than one derivation for this string; one valid tree is shown.</p>' : ''}`;
}

function run() {
  if (!cnf) { banner('stringMsg', 'Convert a grammar to CNF first.'); return; }
  let s = $('inStr').value.trim();
  if (['ε', 'eps', 'epsilon'].includes(s.toLowerCase())) s = '';
  const ts = terminalsOf(cnf);
  for (const ch of s) if (!ts.has(ch)) { banner('stringMsg', `Invalid character "${ch}". Terminals of this grammar: ${[...ts].join(', ') || 'none'}.`); return; }
  if (!s && !cnf.productions.some(p => p.lhs === cnf.startSymbol && !p.rhs.length)) {
    banner('stringMsg', 'The empty string ε is not in this language (the start symbol has no ε-production).'); return;
  }
  banner('stringMsg', '');
  res = runCYK(cnf, s);
  reveal(6); hideResult();
  if (res.n === 0) {
    $('cykTable').innerHTML = ''; $('explain').innerHTML = '<p>The input is ε. It is accepted exactly when the start symbol has an ε-production, so no table is needed.</p>';
    $('counter').textContent = 'No steps'; $('prev').disabled = $('next').disabled = true;
    showResult(); progress(6); return;
  }
  createStepper({ table: $('cykTable'), explain: $('explain'), counter: $('counter'), prev: $('prev'), next: $('next') }, res,
    (step, N) => { if (step === N - 1) { showResult(); progress(6); } else { hideResult(); progress(5); } });
}

function load(t) { $('grammar').value = t.g; $('start').value = t.s; resetAll(); }
$('btnSample').onclick = () => load(SAMPLE);
$('btnTest').onclick = () => load(TEST);
$('btnConvert').onclick = convert;
$('btnRun').onclick = run;
$('inStr').addEventListener('keydown', e => { if (e.key === 'Enter') run(); });
$('grammar').addEventListener('input', resetAll);
$('start').addEventListener('input', resetAll);
document.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { $('inStr').value = b.dataset.s; run(); });
resetAll();
