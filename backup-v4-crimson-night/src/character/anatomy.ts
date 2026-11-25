/**
 * Procedural anatomy of the kneeling Wuxia swordsman (v2: skeleton-driven).
 *
 * Everything is code. A small skeleton of joints (J) drives limb tubes, clothing hulls and details; every
 * region is a cubic-Bézier/spline shape (see shapes.ts) with material parameters. At start-up each region is
 * rasterised into a signed-distance field (sdf.ts) and the GPU turns it into volume, drapery, strands, metal,
 * rim light and contact shadows (FigureRenderer.ts).
 *
 * Figure space: 1000 x 1000 units, ground y = 940, the figure faces left (screen -x), near side = his left side.
 * The array order is the depth order (back -> front).
 */
import { P, smooth, tube, poly, line, ellipse, xf, lerp } from './shapes';

export enum Kind {
  Cloth = 0,
  Skin = 1,
  Hair = 2,
  Metal = 3,
  Leather = 4,
  Shadow = 5, // decal: multiplies what is below
  Glint = 6, // decal: adds light
}

export interface Material {
  kind: Kind;
  tone: number;
  puff: number;
  foldAmp: number;
  foldFreq: number;
  foldAngle: number;
  foldWarp: number;
  radial: 0 | 1;
  foldOrg: [number, number];
  spec: number;
  rim: number;
  ao: number;
  wind: number;
  /** 0..1 crimson tint (the ASCII pass maps saturated cells to the red ramp) */
  red: number;
  /** wind deformation: 0 shear sway, 1 strand flowing downwind (+x), 2 strand hanging (+y) */
  windMode: 0 | 1 | 2;
}

export interface Stroke {
  d: string;
  w: number;
}

export interface Region {
  id: string;
  group: 'body' | 'head' | 'sword';
  fill: string[];
  stroke?: Stroke[];
  /** optional clip path: the region is only drawn inside this shape (stitches on a sleeve, wraps on a shin...) */
  clip?: string;
  mat: Material;
}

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
const R = (id: string, group: Region['group'], fill: string[], mat: Material, stroke?: Stroke[], clip?: string) => {
  out.push({ id, group, fill, mat, stroke, clip });
};

/** tapered engraving-like line (fold crease / seam / embroidery): thin tube with a swelling middle. */
function crease(a: P, b: P, bend: number, w: number, mid?: P): string {
  const m: P = mid ?? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l = Math.hypot(dx, dy) || 1;
  const c: P = [m[0] + (-dy / l) * bend, m[1] + (dx / l) * bend];
  return tube([a, c, b], [0.8, w, 0.6], { step: 2 });
}
const creases = (list: [P, P, number, number][]) => list.map(([a, b, bend, w]) => crease(a, b, bend, w));

/* =============================================================== skeleton (figure units) */
const J = {
  neckBase: [464, 394] as P,
  shoulder: [474, 428] as P,
  elbow: [372, 554] as P,
  wrist: [254, 512] as P,
  hip: [548, 696] as P,
  knee: [292, 676] as P,
  ankle: [330, 904] as P,
};
const SPINE: P[] = [
  [468, 394],
  [482, 456],
  [506, 540],
  [528, 618],
  [548, 696],
];

/* head frame: bowed, facing left-down */
const HO: P = [412, 322];
const HA = -0.34;
const HS = 0.86;
const H = (x: number, y: number): P => xf([[x, y]], HO, HA, HS)[0];
const Hs = (pts: P[]): P[] => xf(pts, HO, HA, HS);

/* ====================================================================== BODY, back to front */

/* ---- far side: rear kneeling leg, pooled robe (everything on the ground to the right) */
R(
  'farBootToe',
  'body',
  [smooth([[804, 926], [836, 918], [858, 928], [856, 944], [820, 948], [800, 942]])],
  M(Kind.Leather, 0.22, 14, { spec: 0.8, rim: 1.2 }),
);
R(
  'robeUnder',
  'body',
  [
    smooth([
      [560, 700], [616, 724], [680, 780], [760, 850], [860, 906], [944, 934], [948, 946], [850, 950], [700, 952], [560, 950], [440, 948],
      [392, 940], [430, 880], [474, 800], [520, 736],
    ], { sharp: [5, 6] }),
  ],
  M(Kind.Cloth, 0.78, 46, { foldAmp: 0.4, foldFreq: 20, radial: 1, foldOrg: [548, 700], foldWarp: 0.4, wind: 0.5, ao: 0.5 }),
);
R(
  'robeBack',
  'body',
  [
    smooth([
      [556, 690], [606, 706], [668, 752], [744, 820], [834, 874], [926, 912], [936, 928], [850, 926], [760, 918], [676, 912], [596, 900],
      [520, 884], [470, 868], [462, 800], [500, 738],
    ], { sharp: [5] }),
  ],
  M(Kind.Cloth, 0.56, 70, { foldAmp: 0.5, foldFreq: 18, radial: 1, foldOrg: [548, 696], foldWarp: 0.45, wind: 0.6, ao: 0.55 }),
);
R(
  'robeBackCreases',
  'body',
  creases([
    [[566, 712], [650, 886], 10, 6],
    [[580, 706], [712, 880], 14, 5],
    [[600, 710], [780, 884], 18, 5],
    [[640, 730], [860, 904], 20, 4],
    [[534, 730], [540, 882], -8, 5],
    [[512, 744], [496, 866], -6, 4],
    [[690, 770], [900, 918], 14, 3],
  ]).map((d) => d),
  M(Kind.Shadow, 0.28, 3, { ao: 0 }),
);

/* ---- torso column (inner robe) */
R(
  'torso',
  'body',
  [tube(SPINE, [98, 142, 152, 132, 146], { capS: false })],
  M(Kind.Cloth, 0.5, 74, { foldAmp: 0.32, foldFreq: 0.11, foldAngle: 1.38, foldWarp: 0.6, ao: 0.4, wind: 0.05 }),
);
R(
  'torsoChestPlane',
  'body',
  [tube([[434, 410], [440, 470], [462, 560], [496, 640]], [18, 36, 30, 22])],
  M(Kind.Cloth, 0.78, 20, { foldAmp: 0.25, foldFreq: 0.16, foldAngle: 1.3, ao: 0.1 }),
);
R(
  'torsoCreases',
  'body',
  creases([
    [[468, 470], [520, 630], 10, 4],
    [[500, 450], [546, 600], 12, 4],
    [[452, 540], [470, 640], 6, 3],
    [[536, 520], [566, 650], 8, 4],
  ]),
  M(Kind.Shadow, 0.3, 3, { ao: 0 }),
);

/* ---- collar stack: standing inner collar + crossed lapels with embroidered trim */
R(
  'lapelUnder',
  'body',
  [tube([[432, 372], [434, 440], [452, 530], [482, 622]], [14, 16, 14, 12])],
  M(Kind.Cloth, 1.0, 8, { foldAmp: 0.2, foldFreq: 0.3, ao: 0.1 }),
);
R(
  'lapelOver',
  'body',
  [tube([[412, 376], [436, 436], [478, 534], [524, 650]], [20, 28, 26, 22])],
  M(Kind.Leather, 0.2, 12, { spec: 0.65, rim: 1.2, ao: 0.1 }),
);
R(
  'lapelEdge',
  'body',
  [],
  M(Kind.Glint, 0.8, 2, { ao: 0 }),
  [{ d: line([[404, 378], [428, 438], [470, 536], [514, 650]]), w: 1.8 }],
);
R(
  'lapelStitch',
  'body',
  [],
  M(Kind.Glint, 0.55, 2, { ao: 0 }),
  [
    { d: line([[418, 384], [440, 438], [482, 534], [526, 646]]), w: 1.2 },
  ],
);
// embroidered cloud scrolls (yunwen) along the over-lapel
const cloud = (c: P, s = 1): string => {
  const [x, y] = c;
  return `M${x} ${y} c${6 * s} ${-8 * s} ${18 * s} ${-8 * s} ${20 * s} ${2 * s} c${-6 * s} ${-4 * s} ${-10 * s} ${-2 * s} ${-12 * s} ${4 * s} c${6 * s} ${-2 * s} ${8 * s} ${4 * s} ${2 * s} ${8 * s}`;
};
R(
  'lapelEmbroidery',
  'body',
  [],
  M(Kind.Glint, 0.6, 2, { ao: 0 }),
  [
    { d: cloud([428, 446], 0.9), w: 1.1 },
    { d: cloud([446, 484], 0.9), w: 1.1 },
    { d: cloud([466, 524], 0.9), w: 1.1 },
    { d: cloud([488, 566], 0.9), w: 1.1 },
    { d: cloud([508, 606], 0.9), w: 1.1 },
  ],
);
R(
  'collarStand',
  'body',
  [tube([[424, 372], [446, 388], [472, 398]], [26, 32, 30])],
  M(Kind.Cloth, 1.0, 14, { foldAmp: 0.3, foldFreq: 0.35, foldAngle: 0.5, ao: 0.2 }),
);
R(
  'collarEdge',
  'body',
  [],
  M(Kind.Glint, 0.9, 2, { ao: 0 }),
  [{ d: line([[418, 364], [446, 376], [474, 388]]), w: 1.4 }],
);

/* ---- belt, plate, hanging sash and pouch */
R(
  'belt',
  'body',
  [tube([[454, 676], [500, 668], [548, 676], [598, 694]], [38, 42, 44, 40])],
  M(Kind.Leather, 0.2, 18, { spec: 0.7, rim: 1.2, ao: 0.1 }),
);
R(
  'beltPlate',
  'body',
  [smooth(ellipse([476, 676], 26, 22, -0.1, 16))],
  M(Kind.Metal, 0.85, 14, { spec: 1.0, rim: 1.3, ao: 0.1 }),
);
R(
  'beltJade',
  'body',
  [smooth(ellipse([476, 676], 10, 9, 0, 12))],
  M(Kind.Glint, 0.35, 8, { ao: 0 }),
);
R(
  'beltOrnament',
  'body',
  [],
  M(Kind.Shadow, 0.2, 3, { ao: 0 }),
  [
    { d: line([[452, 676], [462, 676]]), w: 2 },
    { d: line([[490, 676], [502, 676]]), w: 2 },
    { d: line([[476, 652], [476, 662]]), w: 2 },
  ],
);
R(
  'sashTail',
  'body',
  [tube([[462, 700], [458, 748], [450, 806], [446, 850]], [20, 18, 14, 9])],
  M(Kind.Cloth, 0.85, 8, { foldAmp: 0.5, foldFreq: 0.25, foldAngle: 1.45, wind: 0.8, windMode: 2, ao: 0.4 }),
);
R(
  'pouch',
  'body',
  [smooth([[500, 700], [528, 704], [534, 738], [514, 752], [494, 742]])],
  M(Kind.Leather, 0.28, 12, { spec: 0.5, ao: 0.3 }),
);

/* ---- front (near) leg: shin, boot, thigh cloth, knee */
const SHIN = tube([[304, 700], [312, 770], [326, 856], [332, 904]], [96, 86, 68, 60]);
R(
  'shin',
  'body',
  [SHIN],
  M(Kind.Cloth, 0.46, 40, { foldAmp: 0.25, foldFreq: 0.2, foldAngle: 1.45, ao: 0.4 }),
);
R(
  'shinWraps',
  'body',
  Array.from({ length: 9 }, (_, i) => crease([268, 770 + i * 17], [364, 760 + i * 17 + 12], 3, 4.2)),
  M(Kind.Shadow, 0.35, 3, { ao: 0 }),
  undefined,
  SHIN,
);
R(
  'shinWrapHi',
  'body',
  [],
  M(Kind.Glint, 0.5, 2, { ao: 0 }),
  Array.from({ length: 9 }, (_, i) => ({ d: line([[272, 764 + i * 17], [360, 758 + i * 17 + 10]]), w: 1.2 })),
  SHIN,
);
R(
  'boot',
  'body',
  [
    smooth([[294, 846], [362, 850], [368, 902], [376, 932], [372, 948], [300, 950], [244, 948], [224, 938], [230, 922], [262, 912], [290, 896]], {
      sharp: [3, 4],
    }),
  ],
  M(Kind.Leather, 0.2, 20, { spec: 0.9, rim: 1.4, ao: 0.1 }),
);
R(
  'bootCuff',
  'body',
  [tube([[292, 850], [330, 852], [366, 856]], [18, 18, 18], { capS: false, capE: false })],
  M(Kind.Metal, 0.55, 8, { spec: 0.7, rim: 1.2, ao: 0.1 }),
);
R(
  'bootSeams',
  'body',
  [],
  M(Kind.Glint, 0.45, 2, { ao: 0 }),
  [
    { d: line([[246, 940], [372, 944]]), w: 1.6 },
    { d: line([[240, 922], [262, 914], [292, 900]]), w: 1.4 },
  ],
);
// thigh with outer robe skirt, folds radiate from the hip
const THIGH = smooth(
  [
    [584, 694], [530, 656], [450, 636], [366, 626], [310, 628], [270, 650], [254, 690], [256, 744], [266, 796], [288, 826], [304, 812],
    [326, 832], [352, 806], [388, 800], [430, 770], [490, 748], [560, 736],
  ],
  { sharp: [] },
);
R(
  'thigh',
  'body',
  [THIGH],
  M(Kind.Cloth, 0.6, 60, { foldAmp: 0.45, foldFreq: 9, radial: 1, foldOrg: [560, 690], foldWarp: 0.4, ao: 0.5, wind: 0.15 }),
);
R(
  'thighCreases',
  'body',
  creases([
    [[520, 664], [314, 650], -10, 6],
    [[540, 700], [280, 722], -12, 6],
    [[500, 730], [300, 790], -6, 5],
    [[420, 700], [290, 690], -8, 4],
    [[470, 740], [340, 804], -4, 4],
    [[330, 640], [268, 700], 10, 4],
  ]),
  M(Kind.Shadow, 0.3, 3, { ao: 0 }),
  undefined,
  THIGH,
);
R(
  'kneeHighlight',
  'body',
  [],
  M(Kind.Glint, 0.7, 2, { ao: 0 }),
  [{ d: line([[270, 640], [258, 676], [256, 726]]), w: 2.2 }],
);

/* ---- near arm: sleeve bag, upper sleeve, forearm with bracer, hands */
R(
  'sleeveBag',
  'body',
  [
    smooth(
      [
        [404, 556], [414, 604], [402, 652], [376, 690], [350, 706], [326, 692], [304, 710], [280, 692], [262, 656], [252, 604], [250, 556],
      ],
      { sharp: [0, 10] },
    ),
  ],
  M(Kind.Cloth, 0.96, 44, { foldAmp: 0.5, foldFreq: 10, radial: 1, foldOrg: [384, 560], foldWarp: 0.4, ao: 0.45, wind: 0.5 }),
);
R(
  'sleeveBagCreases',
  'body',
  creases([
    [[392, 580], [366, 690], 8, 5],
    [[374, 576], [326, 696], 10, 5],
    [[350, 572], [304, 704], 8, 4],
    [[322, 566], [282, 690], 6, 4],
    [[296, 562], [264, 660], 4, 4],
  ]),
  M(Kind.Shadow, 0.28, 3, { ao: 0 }),
);
R(
  'sleeveBagHem',
  'body',
  [],
  M(Kind.Glint, 0.75, 2, { ao: 0 }),
  [{ d: line([[402, 654], [376, 690], [350, 706], [326, 692], [304, 710], [280, 692], [262, 656]]), w: 1.8 }],
);
R(
  'upperSleeve',
  'body',
  [tube([[476, 424], [434, 490], [374, 554]], [96, 100, 84], { capS: true })],
  M(Kind.Cloth, 0.98, 46, { foldAmp: 0.5, foldFreq: 11, radial: 1, foldOrg: [478, 420], foldWarp: 0.5, ao: 0.4, wind: 0.2 }),
);
R(
  'upperSleeveCreases',
  'body',
  creases([
    [[470, 450], [392, 552], 8, 5],
    [[452, 436], [372, 540], 10, 4],
    [[440, 480], [400, 570], -4, 4],
    [[488, 470], [420, 566], 8, 5],
  ]),
  M(Kind.Shadow, 0.3, 3, { ao: 0 }),
);
R(
  'elbowGather',
  'body',
  [tube([[404, 548], [380, 560], [360, 578]], [18, 22, 14])],
  M(Kind.Cloth, 0.55, 10, { foldAmp: 0.5, foldFreq: 0.3, foldAngle: 0.7, ao: 0.4 }),
);
const FOREARM = tube([[374, 556], [316, 534], [262, 510]], [52, 44, 38]);
R(
  'forearm',
  'body',
  [FOREARM],
  M(Kind.Cloth, 0.55, 22, { foldAmp: 0.2, foldFreq: 0.3, foldAngle: 0.3, ao: 0.3 }),
);
R(
  'bracer',
  'body',
  [tube([[338, 544], [300, 528], [264, 512]], [50, 42, 36], { capS: false, capE: false })],
  M(Kind.Leather, 0.3, 20, { spec: 0.95, rim: 1.4, ao: 0.2 }),
);
R(
  'bracerPlates',
  'body',
  [],
  M(Kind.Glint, 0.85, 2, { ao: 0 }),
  [
    { d: line([[330, 520], [326, 568]]), w: 2.2 },
    { d: line([[310, 514], [308, 558]]), w: 2.2 },
    { d: line([[290, 506], [288, 548]]), w: 2.2 },
    { d: line([[272, 500], [272, 540]]), w: 2.2 },
    { d: line([[338, 546], [264, 514]]), w: 1.6 },
  ],
);
R(
  'bracerStuds',
  'body',
  Array.from({ length: 4 }, (_, i) => smooth(ellipse([326 - i * 19, 540 - i * 8], 3.4, 3.4, 0, 8))),
  M(Kind.Metal, 0.95, 3, { spec: 1, ao: 0 }),
);
R(
  'handFar',
  'body',
  [
    tube([[238, 470], [222, 466]], [24, 22]),
    ...[0, 1, 2].map((i) => tube([[196, 456 + i * 10], [236, 458 + i * 10]], [12, 12])),
  ],
  M(Kind.Skin, 0.55, 8, { rim: 1.2, ao: 0.4 }),
);
R(
  'handNear',
  'body',
  [
    smooth([[262, 500], [246, 490], [228, 488], [208, 494], [198, 510], [200, 534], [214, 548], [236, 548], [254, 536], [264, 518]]),
  ],
  M(Kind.Skin, 0.78, 20, { rim: 1.35, ao: 0.3 }),
);
R(
  'fingers',
  'body',
  [0, 1, 2, 3].map((i) => tube([[196, 496 + i * 14.5], [214, 495 + i * 14.5], [232, 497 + i * 14.5]], [14, 15, 14])),
  M(Kind.Skin, 0.72, 7, { rim: 1.3, ao: 0.35 }),
);
R(
  'thumb',
  'body',
  [tube([[258, 498], [238, 484], [218, 482]], [18, 14, 11])],
  M(Kind.Skin, 0.8, 7, { rim: 1.3, ao: 0.3 }),
);
R(
  'knuckleCreases',
  'body',
  [],
  M(Kind.Shadow, 0.3, 2, { ao: 0 }),
  [
    { d: line([[198, 510], [228, 511]]), w: 1.6 },
    { d: line([[198, 524], [228, 525]]), w: 1.6 },
    { d: line([[200, 538], [226, 539]]), w: 1.6 },
    { d: line([[240, 500], [250, 526]]), w: 1.4 },
  ],
);

/* ---- shoulder armour (layered lames following the upper arm) */
const lame = (k: number): string => {
  const dir: P = [-0.62, 0.78];
  const perp: P = [0.78, 0.62];
  const c: P = [J.shoulder[0] + dir[0] * (10 + k * 26), J.shoulder[1] + dir[1] * (-6 + k * 26)];
  const half = 58 - k * 4;
  const a: P = [c[0] - perp[0] * half, c[1] - perp[1] * half];
  const b: P = [c[0] + perp[0] * half, c[1] + perp[1] * half];
  const m: P = [c[0] - dir[0] * 16, c[1] - dir[1] * 16];
  return tube([a, m, b], [20, 28, 20]);
};
for (let k = 0; k < 3; k++) {
  R(
    'lame' + k,
    'body',
    [lame(k)],
    M(Kind.Metal, 0.62 - k * 0.05, 14, { spec: 0.9, rim: 1.4, ao: 0.25 }),
  );
}
R(
  'lameEdges',
  'body',
  [],
  M(Kind.Glint, 0.85, 2, { ao: 0 }),
  [0, 1, 2].map((k) => {
    const dir: P = [-0.62, 0.78];
    const perp: P = [0.78, 0.62];
    const c: P = [J.shoulder[0] + dir[0] * (10 + k * 26), J.shoulder[1] + dir[1] * (-6 + k * 26)];
    return {
      d: line([
        [c[0] - perp[0] * 52 - dir[0] * 8, c[1] - perp[1] * 52 - dir[1] * 8],
        [c[0] - dir[0] * 22, c[1] - dir[1] * 22],
        [c[0] + perp[0] * 52 - dir[0] * 8, c[1] + perp[1] * 52 - dir[1] * 8],
      ]),
      w: 1.8,
    };
  }),
);
R(
  'lameRivets',
  'body',
  [0, 1, 2].flatMap((k) => {
    const dir: P = [-0.62, 0.78];
    const perp: P = [0.78, 0.62];
    const c: P = [J.shoulder[0] + dir[0] * (10 + k * 26), J.shoulder[1] + dir[1] * (-6 + k * 26)];
    return [-30, 0, 30].map((o) => smooth(ellipse([c[0] + perp[0] * o, c[1] + perp[1] * o], 2.6, 2.6, 0, 8)));
  }),
  M(Kind.Metal, 0.95, 3, { spec: 1, ao: 0 }),
);

/* ====================================================================== SWORD (Jian) */
const SX = 215;
R(
  'blade',
  'sword',
  [poly([[SX - 10, 566], [SX + 10, 566], [SX + 8, 900], [SX, 946], [SX - 8, 900]])],
  M(Kind.Metal, 0.95, 9, { spec: 1.0, rim: 1.3, ao: 0 }),
);
R(
  'bladeFuller',
  'sword',
  [crease([SX, 572], [SX, 930], 0, 2.8)],
  M(Kind.Shadow, 0.5, 3, { ao: 0 }),
);
R(
  'bladeGlints',
  'sword',
  [],
  M(Kind.Glint, 0.95, 2, { ao: 0 }),
  [
    { d: line([[SX - 5, 600], [SX - 5, 700]]), w: 1.8 },
    { d: line([[SX - 5, 740], [SX - 4, 820]]), w: 1.6 },
    { d: line([[SX - 4, 850], [SX - 3, 890]]), w: 1.4 },
    { d: line([[SX + 6, 580], [SX + 5, 640]]), w: 1.2 },
  ],
);
R(
  'guard',
  'sword',
  [smooth([[SX - 34, 558], [SX - 20, 548], [SX, 552], [SX + 20, 548], [SX + 34, 558], [SX + 22, 570], [SX, 574], [SX - 22, 570]], { sharp: [0, 4] })],
  M(Kind.Metal, 0.85, 9, { spec: 1.0, rim: 1.4, ao: 0.1 }),
);
R(
  'guardInlay',
  'sword',
  [smooth(ellipse([SX, 561], 5, 4, 0, 8))],
  M(Kind.Shadow, 0.2, 2, { ao: 0 }),
);
R(
  'grip',
  'sword',
  [tube([[SX, 468], [SX, 556]], [17, 17], { capS: false, capE: false })],
  M(Kind.Leather, 0.3, 8, { spec: 0.45, ao: 0.1 }),
);
R(
  'pommel',
  'sword',
  [smooth([[SX - 15, 468], [SX - 14, 456], [SX, 448], [SX + 14, 456], [SX + 15, 468]], { closed: true })],
  M(Kind.Metal, 0.9, 9, { spec: 1.0, rim: 1.4, ao: 0 }),
);
R(
  'tassel',
  'sword',
  [tube([[SX + 14, 456], [SX + 34, 480], [SX + 40, 530], [SX + 34, 580]], [6, 6, 6, 3])],
  M(Kind.Cloth, 0.7, 3, { foldAmp: 0, wind: 0.8, windMode: 2, ao: 0.2 }),
);

/* ====================================================================== HEAD, neck, face, hair */
R(
  'neck',
  'head',
  [tube([[466, 398], [446, 372], [428, 350]], [64, 58, 52])],
  M(Kind.Skin, 0.5, 26, { rim: 0.9, ao: 0.45 }),
);

// face: forehead -> brow -> nose -> lips -> chin -> jaw, then back up the cheek (local upright coords, +x = back)
const FACE: P[] = [
  [-46, -52], [-57, -34], [-61, -18], [-58, -6], [-67, 8], [-80, 25], [-71, 32], [-67, 38], [-72, 46], [-65, 51], [-68, 56], [-60, 64],
  [-62, 77], [-48, 90], [-20, 88], [14, 70], [28, 44], [34, 14], [28, -24], [10, -50],
];
R(
  'face',
  'head',
  [smooth(Hs(FACE), { sharp: [5, 8, 10, 12] })],
  M(Kind.Skin, 0.8, 36, { rim: 1.5, ao: 0.28 }),
);
R(
  'jawShadow',
  'head',
  [smooth(Hs([[-30, 62], [-6, 60], [18, 46], [24, 70], [-20, 92], [-52, 90]]))],
  M(Kind.Shadow, 0.5, 14, { ao: 0 }),
);
R(
  'cheekPlane',
  'head',
  [smooth(Hs([[-38, 8], [-12, 4], [8, 28], [4, 50], [-20, 52], [-40, 38]]))],
  M(Kind.Shadow, 0.78, 16, { ao: 0 }),
);
R(
  'eyeSocket',
  'head',
  [smooth(Hs([[-58, -10], [-44, -16], [-30, -12], [-34, 2], [-50, 6]]))],
  M(Kind.Shadow, 0.35, 8, { ao: 0 }),
);
R(
  'eyeLid',
  'head',
  [],
  M(Kind.Shadow, 0.05, 2, { ao: 0 }),
  [{ d: line(Hs([[-58, -5], [-50, -1], [-40, -2], [-33, -6]])), w: 2.2 }],
);
R(
  'eyeLash',
  'head',
  [],
  M(Kind.Shadow, 0.1, 2, { ao: 0 }),
  [{ d: line(Hs([[-56, -4], [-52, 3]])), w: 1.4 }, { d: line(Hs([[-44, 0], [-42, 5]])), w: 1.4 }],
);
R(
  'brow',
  'head',
  [tube(Hs([[-66, -22], [-48, -28], [-24, -27]]), [3, 7, 3])],
  M(Kind.Hair, 0.08, 3, { ao: 0, rim: 0.3 }),
);
R(
  'mouth',
  'head',
  [],
  M(Kind.Shadow, 0.1, 2, { ao: 0 }),
  [{ d: line(Hs([[-66, 51], [-58, 53], [-48, 50]])), w: 2 }],
);
R(
  'noseShade',
  'head',
  [],
  M(Kind.Shadow, 0.55, 2, { ao: 0 }),
  [{ d: line(Hs([[-70, 30], [-60, 34], [-52, 30]])), w: 3 }],
);
R(
  'ear',
  'head',
  [smooth(Hs([[12, -12], [24, -18], [34, -6], [32, 16], [22, 26], [12, 14]]))],
  M(Kind.Skin, 0.6, 9, { ao: 0.5, rim: 1.1 }),
);
R(
  'earShade',
  'head',
  [],
  M(Kind.Shadow, 0.25, 2, { ao: 0 }),
  [{ d: line(Hs([[16, -6], [26, -2], [24, 12]])), w: 1.6 }],
);

// hair: cranium cap, sideburn, hairline strands, topknot, guan, pin, long loose strands
const CAP: P[] = [
  [-48, -54], [-40, -80], [-8, -94], [34, -88], [62, -58], [70, -18], [60, 14], [44, 40], [30, 46], [26, 16], [24, -14], [8, -34], [-14, -44],
];
R(
  'hairCap',
  'head',
  [smooth(Hs(CAP), { sharp: [0] })],
  M(Kind.Hair, 0.2, 34, { foldAngle: 0.7, foldFreq: 0.5, foldWarp: 0.6, spec: 0.9, rim: 1.5, ao: 0.2, wind: 0.1 }),
);
R(
  'hairBand',
  'head',
  [tube(Hs([[-50, -50], [-22, -58], [14, -52], [44, -30]]), [11, 12, 12, 10])],
  M(Kind.Leather, 0.16, 6, { spec: 0.7, rim: 1.3, ao: 0.1 }),
);
R(
  'hairStrandsTop',
  'head',
  [
    tube(Hs([[-44, -60], [-10, -82], [32, -80], [62, -52]]), [3, 4, 4, 2]),
    tube(Hs([[-38, -66], [-4, -90], [38, -84], [68, -48]]), [2.6, 3.6, 3.6, 2]),
    tube(Hs([[-30, -56], [0, -76], [30, -70], [56, -44]]), [2.4, 3.2, 3, 2]),
  ],
  M(Kind.Glint, 0.62, 2, { ao: 0 }),
);
R(
  'hairStrandsBack',
  'head',
  [
    tube(Hs([[30, -66], [48, -30], [56, 6], [50, 40]]), [3, 4, 4, 2]),
    tube(Hs([[40, -70], [60, -34], [66, 0], [60, 34]]), [2.6, 3.6, 3.6, 2]),
    tube(Hs([[22, -52], [40, -20], [48, 14], [42, 44]]), [2.4, 3.2, 3, 2]),
  ],
  M(Kind.Glint, 0.5, 2, { ao: 0 }),
);
R(
  'sideLock',
  'head',
  [tube(Hs([[26, -50], [30, -14], [32, 26], [34, 60], [36, 92]]), [6, 7, 6, 4, 1.5])],
  M(Kind.Hair, 0.18, 4, { spec: 0.9, rim: 1.5, ao: 0.1, wind: 0.8, windMode: 2, foldAngle: 1.5, foldFreq: 0.9 }),
);
R(
  'frontLock',
  'head',
  [tube(Hs([[-44, -58], [-52, -30], [-56, 4], [-52, 40], [-44, 70]]), [5, 6, 5, 3.5, 1.2])],
  M(Kind.Hair, 0.2, 3.5, { spec: 0.9, rim: 1.6, ao: 0.1, wind: 0.8, windMode: 2, foldAngle: 1.5, foldFreq: 0.9 }),
);
R(
  'topknot',
  'head',
  [smooth(Hs(ellipse([24, -104], 24, 32, 0.3, 16)))],
  M(Kind.Hair, 0.22, 22, { foldAngle: 1.2, foldFreq: 0.5, foldWarp: 0.7, spec: 0.9, rim: 1.6, ao: 0.2, wind: 0.1 }),
);
R(
  'topknotStrands',
  'head',
  [
    tube(Hs([[8, -118], [20, -126], [36, -116], [44, -96]]), [2.4, 3, 3, 2]),
    tube(Hs([[10, -104], [22, -114], [38, -104], [44, -86]]), [2.2, 2.8, 2.8, 2]),
  ],
  M(Kind.Glint, 0.6, 2, { ao: 0 }),
);
R(
  'guan',
  'head',
  [smooth(Hs([[6, -86], [4, -102], [20, -112], [36, -104], [40, -88], [24, -80]]))],
  M(Kind.Metal, 0.88, 7, { spec: 1.0, rim: 1.4, ao: 0.1 }),
);
R(
  'guanInlay',
  'head',
  [],
  M(Kind.Shadow, 0.25, 2, { ao: 0 }),
  [{ d: line(Hs([[12, -94], [20, -100], [30, -96]])), w: 1.8 }],
);
R(
  'hairPin',
  'head',
  [tube(Hs([[-14, -110], [24, -100], [74, -112], [102, -128]]), [4, 4.4, 4, 2.4])],
  M(Kind.Metal, 0.92, 3, { spec: 1.0, rim: 1.3, ao: 0 }),
);
R(
  'pinFinial',
  'head',
  [smooth(Hs(ellipse([-16, -110], 5.5, 5.5, 0, 10)))],
  M(Kind.Metal, 0.95, 5, { spec: 1.0, ao: 0 }),
);
const PONY: [P[], number][] = [
  [[[44, -108], [88, -96], [140, -80], [200, -70], [262, -76]], 11],
  [[[44, -104], [92, -86], [150, -62], [214, -46], [280, -44]], 10],
  [[[44, -100], [90, -78], [142, -48], [206, -22], [266, -10]], 10],
  [[[46, -98], [96, -70], [152, -34], [212, -4], [262, 20]], 9],
  [[[44, -112], [86, -104], [136, -94], [190, -92], [240, -104]], 8],
  [[[46, -94], [94, -60], [140, -18], [190, 22], [226, 56]], 8],
  [[[44, -106], [100, -92], [160, -72], [236, -60], [300, -64]], 7],
  [[[46, -102], [98, -82], [158, -54], [244, -34], [318, -30]], 6],
];
PONY.forEach(([pts, w], i) => {
  R(
    'ponytail' + i,
    'head',
    [tube(Hs(pts), [w, w * 1.25, w * 1.1, w * 0.6, 1.4])],
    M(Kind.Hair, 0.2 + (i % 3) * 0.03, w * 0.6, { foldAngle: -0.3, foldFreq: 0.9, foldWarp: 0.8, spec: 0.9, rim: 1.5, ao: 0.2, wind: 1, windMode: 1 }),
  );
});
R(
  'ponytailHighlights',
  'head',
  [],
  M(Kind.Glint, 0.55, 2, { ao: 0 }),
  PONY.map(([pts], i) => ({ d: line(Hs(pts.map(([x, y]) => [x, y - 3] as P))), w: 1.0 + (i % 2) * 0.4 })),
);
R(
  'scarfWrap',
  'head',
  [tube([[432, 374], [452, 390], [476, 398], [492, 402]], [28, 34, 32, 26])],
  M(Kind.Cloth, 0.9, 14, { foldAmp: 0.5, foldFreq: 0.4, foldAngle: 0.4, ao: 0.3, red: 1 }),
);
R(
  'scarfKnot',
  'head',
  [smooth(ellipse([484, 400], 15, 13, 0.4, 12))],
  M(Kind.Cloth, 0.75, 12, { foldAmp: 0.6, foldFreq: 0.5, foldAngle: 1.0, ao: 0.4, red: 1 }),
);

export const REGIONS: Region[] = out;
// keep helpers referenced for tree-shaking friendliness
void lerp;
