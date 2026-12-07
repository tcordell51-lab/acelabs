// depth.mjs : the OChem depth batch (scripts/bank/ochem-depth.json), shared by the build, the
// apply step and the tests. A depth candidate is a hidden source item queued for Thomas's
// question review. It is served only when the manifest records his approval of the exact text.
import crypto from 'node:crypto';

export const DEPTH_FILE = 'scripts/bank/ochem-depth.json';          // the manifest: candidates, fixes, approvals
export const DEPTH_BANK = 'scripts/bank/out/ochem-depth.json';      // the candidates as Thomas reviews them
export const DEPTH_SIDECAR = 'scripts/bank/out/ochem-depth-explanations-standard.json';

/** The hash of the question a student would see: stem, choices, key, explanation. */
export function depthHash(it) {
  return crypto.createHash('sha256').update(JSON.stringify([it.stem, it.choices, it.answer, it.why])).digest('hex').slice(0, 16);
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
  return !!(manifest.items && manifest.items[id] && a && a.h && a.by && a.at && a.h === depthHash(item));
}
