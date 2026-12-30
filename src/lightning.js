import * as THREE from "three/webgpu";
import {
  Fn,
  If,
  abs,
  dot,
  exp,
  float,
  floor,
  fract,
  fwidth,
  hash,
  max,
  min,
  mix,
  mod,
  normalLocal,
  normalView,
  positionLocal,
  positionViewDirection,
  saturate,
  smoothstep,
  sqrt,
  uniform,
  uv,
  vec2,
  vec3,
} from "three/tsl";

/**
 * Lightning that runs along the single stroke (TSL).
 *
 * The bolt is drawn in the pipe's own unrolled surface: uv.x runs once around the 18-segment
 * loop, uv.y once around the pipe. It appears on a thin shell just off the metal, a wider shell
 * adds the glow in the air, and the pipe below picks up some of the light.
 */

const BOLTS = 2; // evenly spaced around the loop
const LAPS_PER_SECOND = 0.2;
const CRACKLES_PER_SECOND = 9; // how often the fine zigzag jumps to a new shape
const WINDINGS = 5; // turns the bolt makes around the pipe per lap
const LOOP_LENGTH = 26.71; // of the classic proportions; only sets how even the line width is

/**
 * Straight lines between random heights, periodic around the loop.
 * Returns the height (-1..1) and its slope per lap.
 */
const zigzag = Fn(([u, cells, seed]) => {
  const x = u.mul(cells);
  const cell = floor(x);
  const from = hash(mod(cell, cells).add(seed)).mul(2).sub(1);
  const to = hash(mod(cell.add(1), cells).add(seed)).mul(2).sub(1);
  return vec2(mix(from, to, fract(x)), to.sub(from).mul(cells));
});

export function createLightning() {
  const strength = uniform(0); // 0 = off
  const clock = uniform(0); // seconds; stands still for visitors who prefer reduced motion
  const girth = uniform(Math.PI / 3); // distance around the pipe

  /** Brightness along the loop: a hard front, then a tail that thins out behind it. */
  const boltAt = (u) => {
    const behind = fract(clock.mul(LAPS_PER_SECOND).sub(u).mul(BOLTS));
    const tail = float(1).sub(smoothstep(0, 0.45, behind));
    return max(tail.mul(tail), smoothstep(0.95, 1, behind).pow(2));
  };

  // Distance from this point of the surface to a line at height `line.x` with slope `line.y`
  const distanceTo = (line, v) => {
    const across = abs(fract(v.sub(line.x).add(0.5)).sub(0.5)).mul(girth);
    const steepness = line.y.mul(girth).div(LOOP_LENGTH);
    return across.div(sqrt(steepness.mul(steepness).add(1)));
  };

  /** x = distance to the main bolt, y = distance to its branches (large where there is none) */
  const distances = Fn(() => {
    const u = uv().x;
    const v = uv().y;
    const crackle = mod(floor(clock.mul(CRACKLES_PER_SECOND)), 500).mul(977);

    // The large bends drift from one shape to the next, the fine ones jump
    const drift = clock.mul(1.3);
    const shape = mod(floor(drift), 500).mul(613);
    const bends = mix(
      zigzag(u, float(40), shape),
      zigzag(u, float(40), shape.add(613)),
      fract(drift)
    );
    const main = vec2(u.mul(WINDINGS).add(clock.mul(0.12)), WINDINGS)
      .add(bends.mul(0.2))
      .add(zigzag(u, float(110), crackle.add(31)).mul(0.075))
      .add(zigzag(u, float(290), crackle.add(67)).mul(0.03))
      .toVar();

    const branch = main
      .add(zigzag(u, float(64), crackle.add(101)).mul(0.26))
      .add(zigzag(u, float(230), crackle.add(149)).mul(0.04));
    const present = hash(floor(u.mul(48)).add(crackle).add(211)).greaterThan(0.5);
    return vec2(distanceTo(main, v), present.select(distanceTo(branch, v), float(10)));
  });

  /** Light the bolt throws on the pipe itself; add it to a material's emissiveNode. */
  const glow = Fn(() => {
    const light = vec3(0).toVar();
    If(strength.greaterThan(0), () => {
      const d = distances().toVar();
      const near = exp(d.x.div(-0.04)).add(exp(d.y.div(-0.02)).mul(0.4));
      light.assign(vec3(0.12, 0.34, 1).mul(near.mul(0.8).add(0.025)).mul(boltAt(uv().x)).mul(strength));
    });
    return light;
  });

  /** A layer of light around the pipe, `lift` times its circumference off the surface. */
  const shell = (lift, colorNode) => {
    const material = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    material.positionNode = positionLocal.add(normalLocal.mul(girth.mul(lift)));
    material.colorNode = colorNode;
    return material;
  };
  const facing = saturate(dot(normalView, positionViewDirection));

  const bolt = shell(0.012, Fn(() => {
    const d = distances().toVar();
    // Never thinner than about a pixel, or the lines break up when the cube is small. The limit
    // is for the pipe's outline, where a pixel covers so much surface that it would light up whole.
    const pixel = min(fwidth(uv().y).mul(girth), 0.016);
    const core = float(1).sub(smoothstep(0, max(0.0085, pixel.mul(1.1)), d.x));
    const twig = float(1).sub(smoothstep(0, max(0.005, pixel.mul(0.9)), d.y));
    const halo = exp(d.x.div(-0.02)).add(exp(d.y.div(-0.011)).mul(0.5));
    const flicker = hash(floor(clock.mul(CRACKLES_PER_SECOND)).add(5)).mul(0.3).add(0.7);
    return vec3(0.85, 0.93, 1)
      .mul(core.mul(4).add(twig.mul(1.8)))
      .add(vec3(0.18, 0.4, 1).mul(halo.mul(0.9)))
      .mul(boltAt(uv().x))
      .mul(flicker)
      .mul(smoothstep(0, 0.3, facing)) // no hard, stair-stepped line where the shell turns away
      .mul(strength);
  })());

  // Brightest just outside the pipe's outline, and gone at the shell's own
  const aura = shell(0.07, Fn(() => {
    const d = distances().toVar();
    const rim = smoothstep(0, 0.7, facing).mul(float(1).sub(smoothstep(0.65, 1, facing)));
    return vec3(0.12, 0.32, 1)
      .mul(exp(d.x.div(-0.12)).mul(0.55))
      .mul(rim)
      .mul(boltAt(uv().x))
      .mul(strength);
  })());

  /** The bolt's layers, drawn on the pipe's geometry. */
  const meshes = [bolt, aura].map((material) => {
    const mesh = new THREE.Mesh(undefined, material);
    mesh.renderOrder = 1; // after the see-through blueprint material
    mesh.visible = false;
    return mesh;
  });

  /** Follow a change in the pipe's shape. The geometry stays the caller's to dispose of. */
  const setPipe = (geometry, radius) => {
    for (const mesh of meshes) mesh.geometry = geometry;
    girth.value = 2 * Math.PI * radius;
  };

  /** 0 turns the lightning off, 1 is full strength. */
  const setStrength = (value) => {
    strength.value = value;
    for (const mesh of meshes) mesh.visible = value > 0;
  };

  return { strength, clock, glow, meshes, setPipe, setStrength };
}
