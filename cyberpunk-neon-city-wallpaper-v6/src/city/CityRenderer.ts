import * as THREE from 'three';
import { VERT, CITY_FRAG, SKY_FRAG, ATMOS_FRAG } from './glsl';
import { STAGE_FRAG } from './stage';
import { buildSignAtlas, WORD_LENS } from './SignAtlas';
import { Composition } from './Compositions';
import { Palette, col } from '../config/Palettes';
import type { Settings } from '../config/Settings';

const v3 = (c: THREE.Color) => new THREE.Vector3(c.r, c.g, c.b);

/**
 * Owns the full-screen shader materials of the procedural city and draws one layer into a target on demand.
 * (Layers are cheap to describe: a ShaderMaterial per layer holding its own parameters; palette uniforms are shared.)
 */
/** dev hook (?lseed=N): shifts every layer seed, to browse building arrangements while designing */
const SEED_ADD = typeof location !== 'undefined' ? Number(new URLSearchParams(location.search).get('lseed') ?? 0) || 0 : 0;

export class CityRenderer {
  readonly signs = buildSignAtlas();
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: THREE.Mesh;
  private city: THREE.ShaderMaterial[] = [];
  private sky: THREE.ShaderMaterial;
  private atmos: THREE.ShaderMaterial;
  private stage: THREE.ShaderMaterial[] = [];
  private shared = {
    uAspect: { value: 1.78 },
    uTime: { value: 0 },
    uN: { value: [0, 1, 2, 3, 4].map(() => new THREE.Vector3()) },
    uSigns: { value: this.signs as THREE.Texture },
    uWordLen: { value: WORD_LENS.map((n) => n) as number[] },
  };
  comp!: Composition;

  constructor(private renderer: THREE.WebGLRenderer) {
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    const base = { glslVersion: THREE.GLSL3, vertexShader: VERT, depthTest: false, depthWrite: false } as const;
    const cityUniforms = () => ({
      ...this.shared,
      uOff: { value: 0 },
      uA: { value: new THREE.Vector4() },
      uB: { value: new THREE.Vector4() },
      uC: { value: new THREE.Vector4() },
      uD: { value: new THREE.Vector4() },
      uF: { value: new THREE.Vector4() },
      uG: { value: new THREE.Vector4(1, 1, 1, 1) },
      uE: { value: new THREE.Vector4(-1, 0, 0, 0.1) },
      uH: { value: new THREE.Vector2() },
      uHaze: { value: new THREE.Vector3() },
      uBody: { value: new THREE.Vector3() },
      uRimL: { value: new THREE.Vector3() },
      uRimR: { value: new THREE.Vector3() },
      uWarm: { value: new THREE.Vector3() },
      uCool: { value: new THREE.Vector3() },
      uFog: { value: new THREE.Vector3() },
    });
    for (let i = 0; i < 6; i++) this.city.push(new THREE.ShaderMaterial({ ...base, fragmentShader: CITY_FRAG, uniforms: cityUniforms() }));
    this.sky = new THREE.ShaderMaterial({
      ...base,
      fragmentShader: SKY_FRAG,
      uniforms: {
        ...this.shared,
        uOff: { value: 0 },
        uS: { value: new THREE.Vector4(0.3, 0.3, 1, 1) },
        uG: { value: new THREE.Vector4(1, 1, 1, 1) },
        uE: { value: new THREE.Vector4(-1, 0, 0, 0.1) },
        uSkyTop: { value: new THREE.Vector3() },
        uSkyMid: { value: new THREE.Vector3() },
        uSkyHor: { value: new THREE.Vector3() },
        uGlow: { value: new THREE.Vector3() },
        uGround: { value: new THREE.Vector3() },
      },
    });
    this.atmos = new THREE.ShaderMaterial({
      ...base,
      fragmentShader: ATMOS_FRAG,
      uniforms: {
        ...this.shared,
        uOff: { value: 0 },
        uP: { value: new THREE.Vector4() },
        uQ: { value: new THREE.Vector4() },
        uR: { value: new THREE.Vector4() },
        uV: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
        uFog: { value: new THREE.Vector3() },
        uRain: { value: new THREE.Vector3() },
        uTintA: { value: new THREE.Vector3() },
        uTintB: { value: new THREE.Vector3() },
        uWind: { value: new THREE.Vector2() },
      },
    });
    for (let i = 0; i < 2; i++) {
      this.stage.push(
        new THREE.ShaderMaterial({
          ...base,
          fragmentShader: STAGE_FRAG,
          transparent: false,
          uniforms: {
            ...this.shared,
            uOff: { value: 0 },
            uPart: { value: i },
            uStage: { value: 0 },
            uSet: { value: new THREE.Vector4() },
            uG: { value: new THREE.Vector4(1, 1, 1, 1) },
            uBody: { value: new THREE.Vector3() },
            uRimL: { value: new THREE.Vector3() },
            uRimR: { value: new THREE.Vector3() },
            uTintA: { value: new THREE.Vector3() },
            uTintB: { value: new THREE.Vector3() },
            uGround: { value: new THREE.Vector3() },
            uWarm: { value: new THREE.Vector3() },
          },
        }),
      );
    }
  }

  /** (re)loads composition + palette + user settings into the uniforms */
  apply(comp: Composition, pal: Palette, s: Settings) {
    this.comp = comp;
    const n = this.shared.uN.value;
    pal.neon.forEach((h, i) => n[i].copy(v3(col(h))));
    const far = col(pal.bodyFar), near = col(pal.bodyNear);
    comp.layers.forEach((c, i) => {
      const m = this.city[i];
      const u = m.uniforms;
      u.uA.value.set(c.W, c.hMin, c.hMax, c.base);
      u.uB.value.set(c.gap, c.seed + SEED_ADD * (i + 1), c.shape, c.depth);
      u.uC.value.set(c.winW, Math.min(0.95, c.lit), Math.min(1, c.sign * s.signs), c.signW);
      u.uD.value.set(c.haze, c.rimW, c.rimGain, c.lift);
      u.uF.value.set(c.fog * s.fog, c.fogScale, c.fogSpeed, 0.5);
      u.uG.value.set(s.neon, s.windows, 1, 1);
      u.uE.value.set(comp.ground, 0.55 * s.reflections, 1.0, 0.2);
      u.uH.value.set(c.clearX, c.clearHalf);
      u.uHaze.value.copy(v3(col(pal.haze)));
      u.uBody.value.copy(v3(far.clone().lerp(near, Math.pow(c.depth, 0.8))));
      u.uRimL.value.copy(v3(col(pal.rimL)));
      u.uRimR.value.copy(v3(col(pal.rimR)));
      u.uWarm.value.copy(v3(col(pal.warm)));
      u.uCool.value.copy(v3(col(pal.cool)));
      u.uFog.value.copy(v3(col(pal.fog)));
    });
    const su = this.sky.uniforms;
    su.uS.value.set(comp.horizon, 0.3, 1.0 * Math.max(0.3, s.fog), 0.9 * s.traffic);
    su.uG.value.set(s.neon, 1, 1, 1);
    su.uE.value.set(comp.ground, 0.55 * s.reflections, 1.0, 0.2);
    su.uSkyTop.value.copy(v3(col(pal.skyTop)));
    su.uSkyMid.value.copy(v3(col(pal.skyMid)));
    su.uSkyHor.value.copy(v3(col(pal.skyHorizon)));
    su.uGlow.value.copy(v3(col(pal.glow)));
    su.uGround.value.copy(v3(col(pal.ground)));
    const au = this.atmos.uniforms;
    au.uP.value.set(s.rain, s.steam, s.fog, s.particles);
    au.uQ.value.set(comp.fogBase, comp.fogHeight, 0, s.neon);
    au.uR.value.set(comp.stage === 0 ? 1 - comp.hero.y + 0.007 : comp.stage === 1 ? comp.ground : -1, comp.hero.x, 0, 0);
    comp.vents.forEach((v, i) => au.uV.value[i].set(v[0], v[1], v[2], v[3]));
    au.uFog.value.copy(v3(col(pal.fog)));
    au.uRain.value.copy(v3(col(pal.rain)));
    au.uTintA.value.copy(v3(col(pal.neon[0])));
    au.uTintB.value.copy(v3(col(pal.neon[1])));
    for (const m of this.stage) {
      const t = m.uniforms;
      t.uStage.value = comp.stage;
      t.uSet.value.set(comp.ground, comp.hero.x, comp.hero.y, comp.hero.h);
      t.uG.value.set(s.neon, s.windows, s.signs, s.reflections);
      t.uBody.value.copy(v3(col(pal.bodyNear)));
      t.uRimL.value.copy(v3(col(pal.rimL)));
      t.uRimR.value.copy(v3(col(pal.rimR)));
      t.uTintA.value.copy(v3(col(pal.neon[0])));
      t.uTintB.value.copy(v3(col(pal.neon[1])));
      t.uGround.value.copy(v3(col(pal.ground)));
      t.uWarm.value.copy(v3(col(pal.warm)));
    }
  }

  private draw(mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget, time: number, off: number) {
    this.shared.uAspect.value = target.width / target.height;
    this.shared.uTime.value = time;
    if (mat.uniforms.uOff) mat.uniforms.uOff.value = off;
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.clear();
    this.renderer.render(this.scene, this.cam);
  }

  renderSky(target: THREE.WebGLRenderTarget, time: number, off: number) {
    this.draw(this.sky, target, time, off);
  }

  renderCity(i: number, target: THREE.WebGLRenderTarget, time: number, off: number) {
    this.draw(this.city[i], target, time, off);
  }

  renderAtmos(target: THREE.WebGLRenderTarget, time: number, off: number, wind: number) {
    const u = this.atmos.uniforms;
    u.uQ.value.z = wind;
    u.uWind.value.set(wind, 0);
    this.draw(this.atmos, target, time, off);
  }

  renderStage(part: 0 | 1, target: THREE.WebGLRenderTarget, time: number, off: number) {
    this.draw(this.stage[part], target, time, off);
  }

  dispose() {
    this.signs.dispose();
    [...this.city, this.sky, this.atmos, ...this.stage].forEach((m) => m.dispose());
    this.quad.geometry.dispose();
  }
}
