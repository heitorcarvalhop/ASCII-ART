import type { ScarfPose } from '../Scarf';

/**
 * Crimson sash of the layered warrior: knotted at the right-back of the waist (the painted knot is the `sash_knot` layer), the
 * two ends are Verlet/PBD cloth driven by the shared wind. Colliders are the capsules of the torso, the robe and the head
 * (figure units, same space as the sprite) so the ribbons slide over the body instead of passing through it.
 * The sprite is slimmed by tools/character/paintlib.T(): the knot sits at x ~ 559, y ~ 614.
 */
export const WARRIOR_SCARF: ScarfPose = {
  colliders: [
    { a: [500, 400], b: [504, 610], r: 82 },
    { a: [506, 650], b: [516, 900], r: 100 },
    { a: [502, 345], b: [506, 360], r: 34 },
  ],
  tails: [
    { cols: 5, rows: 36, widthRoot: 16, widthTip: 24, length: 330, rootA: [562, 600, 0], rootB: [564, 628, 0], dir: [0.55, 0.84, 0], colliderSkipRows: 9, gravity: 250, responsiveness: 0.55, damping: 0.55, seed: 1 },
    { cols: 4, rows: 24, widthRoot: 13, widthTip: 19, length: 215, rootA: [556, 608, -6], rootB: [558, 634, -6], dir: [0.4, 0.92, 0], colliderSkipRows: 10, gravity: 300, responsiveness: 0.5, damping: 0.55, seed: 2 },
  ],
};
