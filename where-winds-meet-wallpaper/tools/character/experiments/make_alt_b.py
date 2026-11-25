"""
Alternative B (the previous V4 protagonist) as a dev-only sprite module, so it can be rendered next to A and the new character
under the same scene/light for the comparison sheets. Run after `python export_sprite.py --v4 experiments/v4_data.ts`.
"""
import json, re
s = open('experiments/v4_data.ts', encoding='utf-8').read()
atlasA = re.search(r'WARRIOR_ATLAS_A = "([^"]+)"', s).group(1)
atlasB = re.search(r'WARRIOR_ATLAS_B = "([^"]+)"', s).group(1)
size = json.loads(re.search(r'WARRIOR_ATLAS_SIZE = (\[[^\]]+\])', s).group(1))
layers = json.loads(re.search(r'WARRIOR_LAYERS: SpriteLayerDef\[\] = (\[.*\]);', s, re.S).group(1))
pose = dict(colliders=[dict(a=[500, 400], b=[504, 610], r=82), dict(a=[506, 650], b=[516, 900], r=100), dict(a=[502, 345], b=[506, 360], r=34)],
            tails=[dict(cols=5, rows=36, widthRoot=16, widthTip=24, length=330, rootA=[562, 600, 0], rootB=[564, 628, 0], dir=[0.55, 0.84, 0], colliderSkipRows=9, gravity=250, responsiveness=0.55, damping=0.55, seed=1),
                   dict(cols=4, rows=24, widthRoot=13, widthTip=19, length=215, rootA=[556, 608, -6], rootB=[558, 634, -6], dir=[0.4, 0.92, 0], colliderSkipRows=10, gravity=300, responsiveness=0.5, damping=0.55, seed=2)])
open('experiments/altB.js', 'w').write('export const SOURCE = ' + json.dumps(dict(atlasA=atlasA, atlasB=atlasB, size=size, layers=layers)) + ';\nexport const POSE = ' + json.dumps(pose) + ';\n')
print('altB', len(layers), 'layers')
