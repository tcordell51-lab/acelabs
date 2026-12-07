// depth.mjs : the OChem depth batch (scripts/bank/ochem-depth.json), shared by the build, the
// apply step and the tests. A depth candidate is a hidden source item queued for Thomas's
// question review. It is served only when the manifest records his approval of the exact text.
// The manifest also holds new questions (manifest.new, 2026-12-07: written for the relearn pilot,
// not in the source bank). They are cards in the same review under the same rule; their drawing,
// when they have one, is part of the approved text.
import crypto from 'node:crypto';

export const DEPTH_FILE = 'scripts/bank/ochem-depth.json';          // the manifest: candidates, fixes, approvals
export const DEPTH_BANK = 'scripts/bank/out/ochem-depth.json';      // the candidates as Thomas reviews them
export const DEPTH_SIDECAR = 'scripts/bank/out/ochem-depth-explanations-standard.json';

/** The hash of the question a student would see: stem, choices, key, explanation, and the drawing
 *  when the item has one (an item without a drawing keeps the hash it always had). */
export function depthHash(it) {
  return crypto.createHash('sha256').update(JSON.stringify([it.stem, it.choices, it.answer, it.why].concat(it.img ? [it.img] : []))).digest('hex').slice(0, 16);
}
/** The manifest entry of a candidate: a hidden source item (items) or a new question (new). */
export function depthEntry(manifest, id) {
  return (manifest.items && manifest.items[id]) || (manifest.new && manifest.new[id]) || null;
}
export const NEW_FORMATS = ['words', 'predict-product', 'pick-reagent', 'mechanism-step', 'rank', 'name-assign', 'relationship', 'energy-diagram', 'multi-step', 'lab'];
/** Problems with a new question's manifest entry, [] when clean. taken: ids the source bank uses. */
export function newProblems(id, q, taken) {
  const p = [], L = 'ABCDE';
  if (!/^OC_[a-z]{2,4}\d{3}$/.test(id)) p.push('id');
  if (taken && taken.has(id)) p.push('the id is already a source-bank item');
  if (!q.topic || !q.q || !q.why) p.push('needs topic, q and why');
  if (!Array.isArray(q.opts) || q.opts.length !== 5 || new Set(q.opts).size !== 5) p.push('needs five different choices');
  if (!(Number.isInteger(q.correct) && q.correct >= 0 && q.correct < 5)) p.push('key out of range');
  else if (q.solved !== L[q.correct]) p.push('the independent answer (solved) is not the key');
  if (!q.mustKnow) p.push('no mustKnow');
  if (![1, 2, 3].includes(q.level)) p.push('level is 1, 2 or 3');
  if (!NEW_FORMATS.includes(q.format)) p.push('unknown format');
  for (let i = 0; i < 5; i++) {
    const g = (q.gaps || {})[L[i]];
    if (i === q.correct) { if (g != null) p.push('a gap on the keyed choice'); continue; }
    if (!(typeof g === 'string' && g) && !(g && typeof g.other === 'string' && g.other.split(/\s+/).length >= 2 && g.other.split(/\s+/).length <= 5)) p.push('choice ' + L[i] + ' has no gap (a must-know id, or other with a 2 to 5 word label)');
  }
  if (typeof q.needsDrawing !== 'boolean') p.push('needsDrawing is true or false');
  if (q.needsDrawing && !q.drawingNote) p.push('needsDrawing without a drawingNote');
  if (q.fig && !q.figAlt) p.push('a drawing without alt text');
  return p;
}
/** A source item with its proposed fix applied (a copy). A fix rewords; it never moves the key. */
export function withFix(q, fix) {
  if (!fix) return q;
  if ('correct' in fix) throw new Error(q.id + ': a depth fix may not change the key (key disputes go to keyDisputes)');
  const out = { ...q, opts: q.opts.slice() };
  if (fix.q) out.q = fix.q;
  for (const [i, t] of Object.entries(fix.opts || {})) {
    if (Number(i) === q.correct) throw new Error(q.id + ': a depth fix may not reword the keyed choice');
    out.opts[Number(i)] = t;
  }
  if (fix.why) out.why = fix.why;
  return out;
}
/** Approved by Thomas, for the text this item has now. */
export function depthApproved(manifest, id, item) {
  const a = (manifest.approved || {})[id];
  return !!(depthEntry(manifest, id) && a && a.h && a.by && a.at && a.h === depthHash(item));
}
