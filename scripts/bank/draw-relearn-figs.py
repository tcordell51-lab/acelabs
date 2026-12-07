#!/usr/bin/env python3
"""draw-relearn-figs.py : the drawings for the relearn draft questions (scripts/bank/ochem-depth.json,
"new"), as black skeletal structures from RDKit, the way build-oc-3d.py draws the 3D lab's.

    python3 scripts/bank/draw-relearn-figs.py            write scripts/bank/relearn-figs/<id>.svg
    python3 scripts/bank/draw-relearn-figs.py --check    exit 1 when a file on disk differs

One figure per question, attached to the stem (the question screen has no drawn choices): the
structures a chemist would draw, each with the choice letter or its role under it. Stereo labels
are checked with RDKit's CIP labeler before anything is drawn, never typed by hand.
"""
import os
import re
import sys

from rdkit import Chem
from rdkit.Chem import rdCIPLabeler
from rdkit.Chem.Draw import rdMolDraw2D

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'scripts', 'bank', 'relearn-figs')

# id -> (columns, [(SMILES, label under it)])
FIGS = {
    'OC_rl001': (2, [('BrCC(C)CC', 'A'), ('CCC(C)(C)Br', 'B'), ('CC(Br)C(C)C', 'C'), ('BrCC(C)(C)C', 'D'), ('BrCC1CCCCC1', 'E')]),
    'OC_rl002': (1, [('CC(C)CBr', '1-bromo-2-methylpropane')]),
    'OC_rl003': (2, [('ClCCC(C)C', 'Starting material'), ('CCC(C)(C)I', 'A'), ('CC(I)C(C)C', 'B'), ('C=CC(C)C', 'C'), ('ICCC(C)C', 'D'), ('ICC(C)CC', 'E')]),
    'OC_rl005': (1, [('CCCCBr', '1-bromobutane'), ('CCC(C)Br', '2-bromobutane'), ('CC(C)(C)Br', '2-bromo-2-methylpropane')]),
    'OC_rl006': (2, [('CCC(C)(C)Br', 'Starting material'), ('C=C(C)CC', 'Target alkene')]),
    'OC_rl009': (2, [('C[C@@H]1CCCC[C@H]1Br', 'Starting material'), ('CC1=CCCCC1', 'A'), ('CC1C=CCCC1', 'B'), ('C=C1CCCCC1', 'C'), ('CC1CCC=CC1', 'D'), ('CCO[C@H]1CCCC[C@H]1C', 'E')]),
}
# stereo that must hold before drawing: SMILES -> the set of CIP labels on its two ring centers
# (a 1,2-disubstituted cyclohexane with Br or OR on C1 and CH3 on C2 is trans when the two
# labels match, R,R or S,S, and cis when they differ)
STEREO = {'C[C@@H]1CCCC[C@H]1Br': 'trans', 'CCO[C@H]1CCCC[C@H]1C': 'cis'}


def labels(mol):
    rdCIPLabeler.AssignCIPLabels(mol)
    return [a.GetProp('_CIPCode') for a in mol.GetAtoms() if a.HasProp('_CIPCode')]


def draw(cols, cells):
    # 340 px wide in all: a 390 px phone shows it at its natural size, so the labels stay readable
    w, h = (170, 140) if cols == 2 else (340, 130)
    rows = (len(cells) + cols - 1) // cols
    d = rdMolDraw2D.MolDraw2DSVG(w * cols, h * rows, w, h)
    o = d.drawOptions()
    o.useBWAtomPalette()
    o.bondLineWidth = 1.8
    o.fixedBondLength = 24
    o.fixedFontSize = 15
    o.legendFontSize = 16
    o.legendFraction = 0.2
    o.padding = 0.08
    o.clearBackground = True
    mols = []
    for smi, _ in cells:
        m = Chem.MolFromSmiles(smi)
        if m is None:
            raise SystemExit('bad SMILES ' + smi)
        if smi in STEREO:
            got = labels(m)
            kind = 'trans' if len(got) == 2 and got[0] == got[1] else 'cis'
            if kind != STEREO[smi]:
                raise SystemExit('%s is %s, wanted %s (%s)' % (smi, kind, STEREO[smi], got))
        mols.append(rdMolDraw2D.PrepareMolForDrawing(m))
    d.DrawMolecules(mols, legends=[c[1] for c in cells])
    d.FinishDrawing()
    svg = d.GetDrawingText()
    svg = re.sub(r"<\?xml[^>]*\?>\s*", '', svg)
    svg = re.sub(r'\s+\n', '\n', svg).strip() + '\n'
    return svg


def main():
    check = '--check' in sys.argv
    os.makedirs(OUT, exist_ok=True)
    stale = 0
    for fid, (cols, cells) in sorted(FIGS.items()):
        svg = draw(cols, cells)
        f = os.path.join(OUT, fid + '.svg')
        if check:
            if not os.path.exists(f) or open(f).read() != svg:
                stale += 1
                print('stale: ' + os.path.relpath(f, ROOT))
        else:
            open(f, 'w').write(svg)
            print('%s: %d structure(s), %d bytes' % (fid, len(cells), len(svg)))
    if stale:
        sys.exit(1)


if __name__ == '__main__':
    main()
