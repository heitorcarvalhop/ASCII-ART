/** One painted layer of the protagonist inside the atlases (rectangle in texels) and how it is deformed by the wind. */
export interface SpriteLayerDef {
  name: string;
  /** atlas rectangle */
  rx: number;
  ry: number;
  w: number;
  h: number;
  /** figure-unit position of the rectangle's top-left corner */
  ox: number;
  oy: number;
  /** 0 rigid, 1 hanging (sway grows with y), 2 streamer (hair), 3 bell (sway peaks in the middle of p0..p1) */
  mode: number;
  p0: number;
  p1: number;
  lean: number;
  amp: number;
  k: number;
  spd: number;
  phase: number;
  breath: number;
}
