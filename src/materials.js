import * as THREE from "three/webgpu";
import {
  Fn,
  attribute,
  color,
  cos,
  dot,
  float,
  fract,
  mix,
  exp,
  max,
  normalView,
  output,
  pow,
  positionViewDirection,
  saturate,
  screenUV,
  smoothstep,
  time,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

/**
 * Procedural Equirectangular Environment Maps + TSL (Three.js Shading Language)
 * WebGPU Node Materials paying homage to 1990s Silicon Graphics workstations.
 */

function createEquirectEnvTexture(painter, width = 512, height = 256) {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    // v = 0 at bottom, 1 at top (DataTexture row 0 is bottom in UV)
    const v = (y + 0.5) / height;
    const theta = (1 - v) * Math.PI; // 0 = zenith (+Y), pi = nadir (-Y)
    const dy = Math.cos(theta);
    const sinTheta = Math.sin(theta);

    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const phi = u * Math.PI * 2;
      const dx = sinTheta * Math.cos(phi);
      const dz = sinTheta * Math.sin(phi);

      const [r, g, b] = painter(dx, dy, dz, u, v);
      const idx = (y * width + x) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(r * 255)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Two low side fills with a darker gap between them, so shaded pipes still read as round. */
function lowSideFill(dx, dy, dz) {
  return (
    Math.pow(Math.max(0, dx * 0.85 - dy * 0.35 - dz * 0.4), 3) +
    Math.pow(Math.max(0, -dx * 0.4 - dy * 0.35 + dz * 0.85), 3)
  );
}

/**
 * Generates 3 switchable PMREM environment maps (homage to Martin Steen's `E` key):
 * 0: Studio Softbox (RoomEnvironment)
 * 1: SGI 1993 Indigo/Crimson Cyber Horizon (chrome reflection bands + neon grid glow)
 * 2: Warm Desert / Chrome Horizon (classic 90s raytracing / IRIS GL chrome demo sky)
 */
export function buildEnvironmentLibrary(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);

  // 0: Clean Neutral Studio Softbox
  const roomScene = new RoomEnvironment();
  // Dim the walls but not the softboxes: with three's default white walls, mirror chrome reflects
  // white from every side and its highlights disappear
  roomScene.traverse((obj) => {
    if (obj.isPointLight) obj.intensity *= 0.42;
  });
  const studioRT = pmrem.fromScene(roomScene, 0.035);
  roomScene.dispose();

  // 1: SGI 1993 Indigo / Teals / Soft Key Strips
  const sgiEquirect = createEquirectEnvTexture((dx, dy, dz, u) => {
    const horizon = Math.exp(-Math.pow(dy * 7.5, 2));
    const sky = Math.max(0, dy);
    const ground = Math.max(0, -dy);

    // Overhead studio softbox strips for crisp pipe highlights
    const strip1 = Math.pow(Math.max(0, dx * 0.55 + dy * 0.72 + dz * 0.42), 14);
    const strip2 = Math.pow(Math.max(0, -dx * 0.65 + dy * 0.55 - dz * 0.52), 18);
    const fill = lowSideFill(dx, dy, dz);
    const longitudeGrid = Math.pow(0.5 + 0.5 * Math.cos(u * Math.PI * 24), 16) * horizon;

    // The base level is what the shaded side of the pipes reflects: keep it well above black
    const r = 0.36 + 0.10 * sky + 0.42 * horizon + 0.95 * strip1 + 0.45 * strip2 + 0.18 * longitudeGrid + 0.42 * fill;
    const g = 0.36 + 0.08 * sky + 0.52 * horizon + 0.95 * strip1 + 0.75 * strip2 + 0.55 * longitudeGrid + 0.38 * fill;
    const b = 0.50 + 0.26 * sky + 0.44 * horizon + 1.0 * strip1 + 0.95 * strip2 + 0.65 * longitudeGrid + 0.36 * fill;
    return [r, g, b];
  });
  const sgiRT = pmrem.fromEquirectangular(sgiEquirect);
  sgiEquirect.dispose();

  // 2: Classic 90s Chrome Desert / Copper Horizon
  // Chrome needs contrast: blue sky fading to a white horizon, then a hard dark ground line
  // that lifts toward the nadir, so the undersides stay readable.
  const mixRGB = (from, to, t) => from.map((c, i) => c + (to[i] - c) * t);
  const sunsetEquirect = createEquirectEnvTexture((dx, dy, dz) => {
    const sky = mixRGB([0.97, 0.97, 1.0], [0.16, 0.34, 0.68], Math.pow(Math.max(0, dy), 0.55));
    const ground = mixRGB([0.13, 0.1, 0.1], [0.44, 0.39, 0.37], Math.pow(Math.max(0, -dy), 0.7));
    const base = mixRGB(ground, sky, THREE.MathUtils.smoothstep(dy, -0.025, 0.015));

    const sun = Math.pow(Math.max(0, dx * 0.6 + dy * 0.35 + dz * 0.72), 28);
    const rim = Math.pow(Math.max(0, -dx * 0.7 + dy * 0.6 - dz * 0.38), 12);
    // Low side reflectors on either side of the ground keep vertical pipes round
    const fill = dy < 0 ? lowSideFill(dx, dy, dz) : 0;
    return [
      base[0] + 0.5 * sun + 0.4 * rim + 0.5 * fill,
      base[1] + 0.46 * sun + 0.44 * rim + 0.5 * fill,
      base[2] + 0.4 * sun + 0.5 * rim + 0.52 * fill,
    ];
  });
  const sunsetRT = pmrem.fromEquirectangular(sunsetEquirect);
  sunsetEquirect.dispose();

  pmrem.dispose();

  return [
    { id: "sgi", labelEn: "SGI Cyber Studio", labelZh: "SGI 靛青攝影棚", texture: sgiRT.texture },
    { id: "studio", labelEn: "Neutral Softbox", labelZh: "純白柔光棚", texture: studioRT.texture },
    { id: "chrome93", labelEn: "1993 Horizon Chrome", labelZh: "90 年代鉻面地平線", texture: sunsetRT.texture },
  ];
}

/** Soft indigo studio backdrop, bright enough that the shaded side of the pipes stands out. */
export function createBackdropNode() {
  const d = screenUV.sub(vec2(0.5, 0.48)).length();
  return mix(color(0x333d58), color(0x111622), smoothstep(0.0, 0.8, d));
}

/**
 * Output node that rolls off very bright reflections before the 4x MSAA resolve. Without it,
 * one HDR sample on a silhouette outweighs the other three and the edge turns into white
 * stair-steps.
 */
export const softLimitOutput = Fn(() => {
  const knee = 0.6;
  const ceiling = 1.15;
  const peak = max(max(output.r, output.g), max(output.b, 1e-4));
  const rolled = float(knee).add(
    float(ceiling - knee).mul(float(1.0).sub(exp(peak.sub(knee).negate().div(ceiling - knee))))
  );
  const scale = peak.greaterThan(knee).select(rolled.div(peak), float(1.0));
  return vec4(output.rgb.mul(scale), output.a);
});

/**
 * Creates 4 TSL (Three.js Shading Language) Node Materials:
 *  - indigo: SGI Indigo2 / Octane iridescent anodized alloy
 *  - chrome: Mirror chrome environment reflection (Martin Steen 1990s demo homage)
 *  - anatomy: 6-Face / 18-Segment TSL topological shader showing each U-turn motif & joint
 *  - blueprint: Translucent IRIS workstation holographic Fresnel glass
 */
export function createTSLMaterialSuite() {
  const uPulse = uniform(0); // strength of the traveling light below; off until the slider is raised

  // Shared TSL single-stroke traveling light wave along uv.x (0..1 around all 18 segments)
  const strokeWave = Fn(() => {
    const arcU = uv().x;
    const head = fract(time.mul(0.14));
    // Distance behind the moving head, wrapped around the closed loop (0 = at the head)
    const behind = fract(head.sub(arcU).add(1.0));
    const tail = pow(float(1.0).sub(smoothstep(0.0, 0.2, behind)), 1.6);
    // Short ramp just ahead of the head, so the leading edge is soft as well
    const lead = smoothstep(0.982, 1.0, behind);
    // Fade toward the silhouette so the glow keeps the pipe looking round
    const ndv = saturate(dot(normalView, positionViewDirection));
    return max(tail, lead).mul(mix(float(0.25), float(1.0), ndv.mul(ndv))).mul(uPulse);
  });

  // 1. SGI Indigo2 / Crimson Iridescent Metallic
  const fresnelNode = Fn(() => {
    const ndv = saturate(dot(normalView, positionViewDirection));
    return pow(float(1.0).sub(ndv), 2.4);
  });

  const indigoMat = new THREE.MeshPhysicalNodeMaterial({
    metalness: 0.88,
    roughness: 0.17,
    clearcoat: 0.65,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.35,
  });

  indigoMat.colorNode = Fn(() => {
    const f = fresnelNode();
    // Classic SGI Indigo2 deep violet-blue shifting toward teal/silver at grazing angles
    const coreCol = color(0x4b46b8);
    const midCol = color(0x2396b5);
    const rimCol = color(0xa8f5ea);
    const base = mix(coreCol, midCol, smoothstep(0.05, 0.55, f));
    return mix(base, rimCol, smoothstep(0.5, 0.98, f));
  })();

  indigoMat.emissiveNode = Fn(() => {
    const wave = strokeWave();
    return vec3(0.14, 0.72, 0.82).mul(wave.mul(0.55));
  })();

  // 2. Pure Mirror Chrome (1993 OpenGL Demo Homage, default)
  const chromeMat = new THREE.MeshPhysicalNodeMaterial({
    metalness: 1.0,
    roughness: 0.045,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.65,
  });
  chromeMat.colorNode = Fn(() => {
    const f = fresnelNode();
    return mix(color(0xd8e2ec), color(0xffffff), f);
  })();
  chromeMat.emissiveNode = Fn(() => {
    const wave = strokeWave();
    return vec3(0.35, 0.65, 0.95).mul(wave.mul(0.22));
  })();

  // 3. 6-Face / 18-Segment Topological Anatomy Shader (TSL)
  // Colors each of the 6 cube-face U-turn motifs (3 segments each) distinctly,
  // with crisp ring ticks at the 18 segment transitions!
  const anatomyMat = new THREE.MeshStandardNodeMaterial({
    metalness: 0.32,
    roughness: 0.28,
    envMapIntensity: 1.0,
  });

  anatomyMat.colorNode = Fn(() => {
    const segData = attribute("aSegment", "vec2");
    const motifPhase = segData.y.mul(Math.PI * 2.0); // 0..2pi across 6 cube faces

    // Harmonious cosine palette across the 6 faces
    const pal = vec3(
      float(0.55).add(float(0.42).mul(cos(motifPhase.add(0.0)))),
      float(0.55).add(float(0.42).mul(cos(motifPhase.add(2.094)))),
      float(0.58).add(float(0.40).mul(cos(motifPhase.add(4.188))))
    );

    // Subtle dark ring divider at each of the 18 segment boundaries
    const segPhase = fract(segData.x);
    const tick = smoothstep(0.0, 0.045, segPhase).mul(smoothstep(1.0, 0.955, segPhase));
    return mix(vec3(0.08, 0.1, 0.14), pal, float(0.35).add(tick.mul(0.65)));
  })();

  anatomyMat.emissiveNode = Fn(() => {
    const wave = strokeWave();
    return vec3(0.95, 0.98, 1.0).mul(wave.mul(0.45));
  })();

  // 4. IRIS Workstation Holographic Blueprint (X-Ray Fresnel)
  const blueprintMat = new THREE.MeshPhysicalNodeMaterial({
    metalness: 0.1,
    roughness: 0.15,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  blueprintMat.colorNode = Fn(() => {
    const f = fresnelNode();
    return mix(color(0x0b253c), color(0x4bf2e0), f);
  })();

  blueprintMat.emissiveNode = Fn(() => {
    const f = fresnelNode();
    const grid = smoothstep(0.92, 1.0, cos(attribute("aSegment", "vec2").x.mul(Math.PI * 2.0)));
    const wave = strokeWave();
    return vec3(0.12, 0.78, 0.88)
      .mul(f.mul(0.75).add(grid.mul(0.35)))
      .add(vec3(0.65, 0.45, 1.0).mul(wave.mul(0.8)));
  })();

  blueprintMat.opacityNode = Fn(() => {
    const f = fresnelNode();
    return saturate(float(0.24).add(f.mul(0.68)));
  })();

  const materials = {
    indigo: indigoMat,
    chrome: chromeMat,
    anatomy: anatomyMat,
    blueprint: blueprintMat,
  };
  for (const mat of Object.values(materials)) mat.outputNode = softLimitOutput();

  return { uPulse, materials };
}
