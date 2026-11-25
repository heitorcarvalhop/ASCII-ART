import type { ScarfPose } from '../Scarf';

/**
 * Crimson sash of the layered warrior (V4.2, built from the selected sketch). The sash is a slim band across the waist knotted at the
 * back-left (the painted knot is the `sash_knot` layer at x ~ 432, y ~ 646 + 35); its two ends are Verlet/PBD cloth driven by the
 * shared wind. Colliders are the capsules of the torso, the robe and the head in figure units (the sprite was exported with a +35
 * vertical shift so that the hem sits just above the scene's ground line (y = 940), where the front grass hides the last units), so the ribbons slide over the body instead of through it.
 */
const DY = 35;

export const WARRIOR_SCARF: ScarfPose = {
  colliders: [
    { a: [500, 360 + DY], b: [500, 640 + DY], r: 92 },
    { a: [470, 670 + DY], b: [470, 840 + DY], r: 125 },
    { a: [510, 310 + DY], b: [512, 322 + DY], r: 38 },
  ],
  tails: [
    { cols: 4, rows: 36, widthRoot: 12, widthTip: 21, length: 290, rootA: [430, 640 + DY, 0], rootB: [432, 658 + DY, 0], dir: [-0.12, 0.99, 0], colliderSkipRows: 8, gravity: 260, responsiveness: 0.55, damping: 0.55, seed: 1 },
    { cols: 3, rows: 26, widthRoot: 9, widthTip: 16, length: 200, rootA: [424, 646 + DY, -5], rootB: [426, 662 + DY, -5], dir: [-0.3, 0.95, 0], colliderSkipRows: 8, gravity: 300, responsiveness: 0.5, damping: 0.55, seed: 2 },
  ],
};
