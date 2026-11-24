/**
 * The standing Wuxia swordsman (v3): a small, elegant, backlit silhouette that faces left into the wind (towards the
 * sun), seen in profile from slightly behind. Conical bamboo hat (douli), long layered robe whose hem and back panel
 * stream downwind, a crimson sash, a Jian worn at the left hip, hair strands and a scarf in the wind.
 *
 * Same authoring language as anatomy.ts (regions rasterised to SDFs, shaded by FigureRenderer). Figure space is
 * 1000 x 1000 units with the ground at y = 940; the figure is ~850 units tall and is scaled down by the layout.
 * Array order is depth order (back -> front).
 */
import { P, smooth, tube, ellipse, line } from './shapes';
import { Kind, Material, Region } from './anatomy';
import type { ScarfPose } from './Scarf';

const M = (kind: Kind, tone: number, puff: number, o: Partial<Material> = {}): Material => ({
  kind,
  tone,
  puff,
  foldAmp: 0,
  foldFreq: 0.1,
  foldAngle: 1.5708,
  foldWarp: 0.2,
  radial: 0,
  foldOrg: [500, 500],
  spec: 0,
  rim: 1,
  ao: 0.35,
  wind: 0,
  red: 0,
  windMode: 0,
  ...o,
});

const out: Region[] = [];
const R = (id: string, group: Region['group'], fill: string[], mat: Material, stroke?: { d: string; w: number }[], clip?: string) => {
  // backlit against the sun: plain cloth stays dark so the silhouette reads against the glow (light trim stays light)
  if (mat.kind === Kind.Cloth && mat.red === 0 && mat.tone < 0.9) mat = { ...mat, tone: mat.tone * 0.45 };
  out.push({ id, group, fill, mat, stroke, clip });
};

/** tapered engraving-like line (fold crease / seam) */
function crease(a: P, b: P, bend: number, w: number): string {
  const m: P = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l = Math.hypot(dx, dy) || 1;
  const c: P = [m[0] + (-dy / l) * bend, m[1] + (dx / l) * bend];
  return tube([a, c, b], [0.8, w, 0.6], { step: 2 });
}
const creases = (list: [P, P, number, number][]) => list.map(([a, b, bend, w]) => crease(a, b, bend, w));

/* ================================================================================== back layer */

// long outer coat, back panel: swept downwind, ragged hem
R(
  'coatBack',
  'body',
  [
    smooth(
      [
        [470, 292], [540, 296], [598, 326], [646, 408], [706, 520], [776, 650], [858, 790], [926, 900], [944, 934],
        [880, 922], [842, 944], [790, 916], [742, 940], [684, 910], [628, 936], [566, 916], [500, 938], [440, 924],
        [428, 840], [436, 700], [446, 540], [454, 400],
      ],
      { sharp: [8, 10, 12, 14] },
    ),
  ],
  M(Kind.Cloth, 0.30, 52, { foldAmp: 0.55, foldFreq: 17, radial: 1, foldOrg: [500, 330], foldWarp: 0.5, wind: 0.75, ao: 0.55 }),
);
R(
  'coatBackFolds',
  'body',
  creases([
    [[560, 330], [700, 690], 14, 6],
    [[540, 340], [650, 760], 16, 5],
    [[580, 340], [790, 800], 20, 5],
    [[510, 360], [560, 900], 12, 5],
    [[620, 380], [880, 900], 22, 4],
    [[500, 420], [490, 900], -8, 4],
  ]),
  M(Kind.Shadow, 0.34, 3, { ao: 0 }),
);

// torn cloak tails streaming downwind (long, thin, ragged): the silhouette's main gesture
const tails: [P[], number[], number][] = [
  [[[546, 330], [640, 410], [752, 506], [872, 596], [968, 676]], [34, 40, 34, 20, 5], 0],
  [[[522, 420], [622, 548], [730, 668], [836, 790], [912, 884]], [38, 46, 36, 20, 5], 1],
  [[[500, 540], [568, 690], [650, 820], [724, 904], [772, 944]], [36, 44, 30, 16, 4], 2],
  [[[560, 360], [700, 400], [850, 440], [990, 478]], [24, 28, 18, 4], 3],
];
tails.forEach(([pts, w, i]) =>
  R('cloakTail' + i, 'body', [tube(pts, w)], M(Kind.Cloth, 0.34, 40, { foldAmp: 0.5, foldFreq: 15, foldAngle: -0.55, foldWarp: 0.6, wind: 1, windMode: 1, ao: 0.5 })),
);

// far leg boot (behind)
R(
  'bootFar',
  'body',
  [smooth([[566, 896], [610, 892], [640, 920], [650, 942], [556, 946]])],
  M(Kind.Leather, 0.16, 12, { spec: 0.7, rim: 1.1 }),
);

// hair streaming downwind (behind the neck)
const hair: [P[], number][] = [
  [[[548, 238], [610, 252], [690, 276], [780, 316], [880, 372]], 15],
  [[[544, 246], [604, 270], [676, 304], [752, 356], [840, 428]], 12],
  [[[540, 232], [606, 238], [694, 250], [796, 272], [906, 312]], 10],
  [[[546, 252], [598, 286], [654, 336], [710, 404], [770, 482]], 9],
];
hair.forEach(([pts, w], i) =>
  R(
    'hair' + i,
    'head',
    [tube(pts, [w, w * 1.2, w * 0.9, w * 0.5, 1.6])],
    M(Kind.Hair, 0.12 + (i % 3) * 0.03, w * 0.55, { foldAngle: -0.25, foldFreq: 0.9, foldWarp: 0.8, spec: 0.9, rim: 1.6, ao: 0.2, wind: 1, windMode: 1 }),
  ),
);

/* ================================================================================== body */

// main robe (near layer): straight, long, slightly flared
R(
  'robe',
  'body',
  [
    smooth(
      [
        [452, 296], [520, 294], [540, 380], [548, 500], [566, 640], [604, 780], [622, 900], [624, 930],
        [570, 942], [500, 934], [440, 944], [420, 900], [424, 780], [432, 640], [438, 500], [440, 380],
      ],
      { sharp: [7, 8, 10] },
    ),
  ],
  M(Kind.Cloth, 0.42, 62, { foldAmp: 0.42, foldFreq: 0.1, foldAngle: 1.45, foldWarp: 0.55, wind: 0.3, ao: 0.5 }),
);
R(
  'robeFolds',
  'body',
  creases([
    [[476, 400], [470, 930], -6, 6],
    [[500, 420], [520, 934], 6, 5],
    [[524, 440], [566, 930], 10, 5],
    [[452, 600], [440, 920], -4, 4],
    [[540, 580], [600, 920], 8, 4],
  ]),
  M(Kind.Shadow, 0.3, 3, { ao: 0 }),
);
// flared hem layer, tips streaming downwind
R(
  'hem',
  'body',
  [
    smooth(
      [
        [430, 820], [520, 810], [600, 830], [676, 860], [760, 904], [800, 936],
        [740, 926], [708, 946], [650, 924], [596, 944], [540, 928], [480, 946], [428, 932],
      ],
      { sharp: [5, 7, 9, 11] },
    ),
  ],
  M(Kind.Cloth, 0.52, 40, { foldAmp: 0.5, foldFreq: 20, radial: 1, foldOrg: [480, 780], foldWarp: 0.4, wind: 0.9, ao: 0.45 }),
);
R(
  'hemEdge',
  'body',
  [],
  M(Kind.Glint, 0.5, 2, { ao: 0 }),
  [{ d: line([[430, 822], [520, 812], [600, 832], [676, 862], [758, 904]]), w: 1.6 }],
);

// shoulder mantle
R(
  'mantle',
  'body',
  [smooth([[440, 300], [500, 284], [558, 300], [572, 352], [520, 380], [444, 366]])],
  M(Kind.Cloth, 0.60, 36, { foldAmp: 0.4, foldFreq: 0.22, foldAngle: 0.7, wind: 0.5, ao: 0.4 }),
);
R(
  'collar',
  'body',
  [tube([[452, 296], [480, 312], [510, 330]], [22, 24, 20])],
  M(Kind.Cloth, 0.95, 12, { foldAmp: 0.3, foldFreq: 0.4, ao: 0.2 }),
);
R(
  'collarEdge',
  'body',
  [],
  M(Kind.Glint, 0.8, 2, { ao: 0 }),
  [{ d: line([[446, 292], [480, 306], [514, 326]]), w: 1.5 }, { d: line([[436, 304], [456, 400], [474, 520]]), w: 1.3 }],
);

// neck and chin (mostly in the hat's shadow)
R('neck', 'head', [tube([[498, 262], [500, 300]], [38, 42])], M(Kind.Skin, 0.30, 16, { ao: 0.6 }));
R('chin', 'head', [smooth(ellipse([492, 246], 32, 38, 0, 14))], M(Kind.Skin, 0.34, 18, { rim: 1.5, ao: 0.5 }));
R('hairBun', 'head', [smooth(ellipse([540, 238], 34, 38, 0, 14))], M(Kind.Hair, 0.12, 12, { spec: 0.9, rim: 1.5, ao: 0.2 }));

/* ---- sword (Jian) worn on the left hip, hilt forward, scabbard trailing behind */
R(
  'scabbard',
  'sword',
  [tube([[514, 556], [590, 586], [670, 624], [750, 668], [820, 708]], [26, 25, 24, 22, 18])],
  M(Kind.Leather, 0.14, 14, { spec: 0.9, rim: 1.5, ao: 0.2 }),
);
R(
  'scabbardTrim',
  'sword',
  [],
  M(Kind.Glint, 0.7, 2, { ao: 0 }),
  [{ d: line([[520, 546], [596, 574], [676, 612], [756, 656], [818, 696]]), w: 1.6 }],
);
R(
  'scabbardBands',
  'sword',
  [
    tube([[560, 556], [566, 596]], [4, 4]),
    tube([[640, 594], [648, 636]], [4, 4]),
    tube([[730, 640], [740, 682]], [4, 4]),
  ],
  M(Kind.Metal, 0.8, 6, { spec: 1.0, rim: 1.3, ao: 0 }),
);
R(
  'chape',
  'sword',
  [tube([[800, 696], [826, 712]], [20, 16])],
  M(Kind.Metal, 0.9, 8, { spec: 1.0, rim: 1.5, ao: 0 }),
);
R(
  'guard',
  'sword',
  [tube([[492, 530], [500, 578]], [10, 10])],
  M(Kind.Metal, 0.9, 8, { spec: 1.0, rim: 1.5, ao: 0 }),
);
R(
  'grip',
  'sword',
  [tube([[492, 552], [450, 542], [424, 536]], [13, 12, 12])],
  M(Kind.Leather, 0.30, 10, { spec: 0.6, rim: 1.2, ao: 0.2 }),
);
R(
  'pommel',
  'sword',
  [smooth(ellipse([414, 534], 10, 10, 0, 10))],
  M(Kind.Metal, 0.95, 8, { spec: 1.0, rim: 1.5, ao: 0 }),
);
R(
  'tassel',
  'sword',
  [tube([[412, 540], [410, 600], [404, 668], [400, 740]], [7, 7, 6, 3])],
  M(Kind.Cloth, 0.80, 3, { foldAmp: 0, wind: 0.9, windMode: 2, red: 1, ao: 0.2 }),
);

// near sleeve + forearm resting on the hilt
R(
  'sleeve',
  'body',
  [tube([[462, 316], [446, 420], [440, 500], [468, 548]], [62, 72, 66, 46])],
  M(Kind.Cloth, 0.56, 52, { foldAmp: 0.5, foldFreq: 0.2, foldAngle: 1.2, foldWarp: 0.5, wind: 0.35, ao: 0.45 }),
);
R(
  'sleeveFolds',
  'body',
  creases([
    [[458, 350], [452, 500], -6, 5],
    [[474, 360], [480, 520], 5, 4],
    [[446, 420], [430, 500], -5, 4],
  ]),
  M(Kind.Shadow, 0.3, 3, { ao: 0 }),
);
R(
  'cuff',
  'body',
  [tube([[452, 536], [474, 548], [490, 562]], [42, 40, 30])],
  M(Kind.Cloth, 0.95, 16, { foldAmp: 0.3, foldFreq: 0.4, ao: 0.2 }),
);
R('hand', 'body', [smooth(ellipse([480, 566], 17, 14, 0.3, 12))], M(Kind.Skin, 0.46, 12, { rim: 1.3, ao: 0.4 }));

// belt / sash in crimson, knot at the hip, tails streaming
R(
  'sash',
  'body',
  [tube([[428, 512], [486, 528], [546, 524], [606, 530]], [34, 38, 38, 34])],
  M(Kind.Cloth, 0.62, 22, { foldAmp: 0.45, foldFreq: 0.25, foldAngle: 0.3, red: 1, ao: 0.3 }),
);
R(
  'sashKnot',
  'body',
  [smooth(ellipse([560, 534], 22, 20, 0.2, 12))],
  M(Kind.Cloth, 0.7, 20, { foldAmp: 0.6, foldFreq: 0.3, foldAngle: 0.8, red: 1, ao: 0.3 }),
);
(
  [
    [[[566, 540], [640, 568], [720, 600], [800, 646], [884, 704]], [26, 24, 20, 15, 8]],
    [[[560, 546], [622, 596], [690, 650], [756, 716], [820, 790]], [22, 20, 17, 12, 6]],
  ] as [P[], number[]][]
).forEach(([pts, w], i) =>
  R(
    'sashTail' + i,
    'body',
    [tube(pts, w)],
    M(Kind.Cloth, 0.68 - i * 0.08, 8, { foldAmp: 0.5, foldFreq: 0.25, foldAngle: 0.4, wind: 1, windMode: 1, red: 1, ao: 0.3 }),
  ),
);
R(
  'sashHang',
  'body',
  [tube([[546, 548], [552, 640], [556, 730], [558, 800]], [18, 16, 12, 6])],
  M(Kind.Cloth, 0.66, 8, { foldAmp: 0.4, foldFreq: 0.3, foldAngle: 1.45, wind: 0.8, windMode: 2, red: 1, ao: 0.3 }),
);

// near boot
R(
  'boot',
  'body',
  [smooth([[466, 896], [534, 892], [556, 922], [562, 944], [454, 948], [448, 922]])],
  M(Kind.Leather, 0.20, 14, { spec: 0.8, rim: 1.2, ao: 0.3 }),
);

/* ---- conical bamboo hat (douli) */
R(
  'hat',
  'head',
  [
    smooth(
      [[500, 90], [566, 128], [644, 184], [662, 204], [600, 216], [500, 226], [396, 216], [340, 204], [358, 184], [434, 128]],
      { sharp: [0, 3, 7] },
    ),
  ],
  M(Kind.Leather, 0.66, 30, { foldAmp: 0.55, foldFreq: 26, radial: 1, foldOrg: [500, 88], foldWarp: 0.12, spec: 0.5, rim: 1.4, ao: 0.4 }),
);
R(
  'hatWeave',
  'head',
  [],
  M(Kind.Shadow, 0.26, 3, { ao: 0 }),
  [
    { d: line([[430, 142], [500, 160], [572, 142]]), w: 1.2 },
    { d: line([[392, 176], [500, 198], [606, 176]]), w: 1.2 },
    { d: line([[366, 196], [500, 216], [634, 196]]), w: 1.2 },
  ],
  smooth([[500, 90], [566, 128], [644, 184], [662, 204], [600, 216], [500, 226], [396, 216], [340, 204], [358, 184], [434, 128]], { sharp: [0, 3, 7] }),
);
R(
  'hatRim',
  'head',
  [],
  M(Kind.Glint, 0.7, 2, { ao: 0 }),
  [{ d: line([[342, 204], [396, 216], [500, 226], [600, 216], [660, 204]]), w: 1.8 }],
);
// chin strap and tassels
R(
  'strap',
  'head',
  [tube([[438, 214], [450, 252], [470, 284], [492, 296]], [3, 3, 3, 3])],
  M(Kind.Cloth, 0.8, 2, { red: 1, ao: 0.2 }),
);
R(
  'hatTassel',
  'head',
  [tube([[560, 222], [566, 262], [566, 306], [562, 350]], [5, 5, 4, 2])],
  M(Kind.Cloth, 0.85, 3, { wind: 0.9, windMode: 2, red: 1, ao: 0.2 }),
);

export const STANDING_REGIONS: Region[] = out;

/* ================================================================================== scarf pose */

/** crimson scarf at the nape, two tails streaming downwind */
export const STANDING_SCARF: ScarfPose = {
  colliders: [
    { a: [498, 300], b: [510, 560], r: 54 },
    { a: [496, 244], b: [506, 250], r: 44 },
    { a: [520, 640], b: [560, 900], r: 60 },
  ],
  tails: [
    { cols: 5, rows: 44, widthRoot: 20, widthTip: 32, length: 520, rootA: [520, 286, 0], rootB: [522, 314, 0], dir: [1, 0.06, 0], colliderSkipRows: 9, gravity: 70, seed: 1 },
    { cols: 4, rows: 28, widthRoot: 17, widthTip: 26, length: 330, rootA: [514, 292, -6], rootB: [516, 318, -6], dir: [0.97, 0.22, 0], colliderSkipRows: 11, gravity: 100, damping: 0.58, seed: 2 },
  ],
};
