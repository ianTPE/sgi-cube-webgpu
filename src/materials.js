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
  normalView,
  pow,
  positionViewDirection,
  saturate,
  smoothstep,
  time,
  uniform,
  uv,
  vec3,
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
    const longitudeGrid = Math.pow(0.5 + 0.5 * Math.cos(u * Math.PI * 24), 16) * horizon;

    const r = 0.06 + 0.22 * sky + 0.55 * horizon + 0.95 * strip1 + 0.45 * strip2 + 0.25 * longitudeGrid;
    const g = 0.07 + 0.16 * sky + 0.78 * horizon + 0.95 * strip1 + 0.75 * strip2 + 0.55 * longitudeGrid + 0.06 * ground;
    const b = 0.15 + 0.52 * sky + 0.95 * horizon + 1.0 * strip1 + 0.95 * strip2 + 0.65 * longitudeGrid + 0.14 * ground;
    return [r, g, b];
  });
  const sgiRT = pmrem.fromEquirectangular(sgiEquirect);
  sgiEquirect.dispose();

  // 2: Classic 90s Chrome Desert / Copper Horizon
  const sunsetEquirect = createEquirectEnvTexture((dx, dy, dz) => {
    const horizon = Math.exp(-Math.pow((dy - 0.03) * 6.0, 2));
    const sky = Math.max(0, dy);
    const ground = Math.max(0, -dy);
    const sun = Math.pow(Math.max(0, dx * 0.6 + dy * 0.35 + dz * 0.72), 28);
    const rim = Math.pow(Math.max(0, -dx * 0.7 + dy * 0.6 - dz * 0.38), 12);

    const r = 0.12 + 0.25 * sky + 0.95 * horizon + 0.32 * ground + 1.0 * sun + 0.5 * rim;
    const g = 0.10 + 0.38 * sky + 0.62 * horizon + 0.18 * ground + 0.92 * sun + 0.55 * rim;
    const b = 0.14 + 0.68 * sky + 0.38 * horizon + 0.10 * ground + 0.78 * sun + 0.72 * rim;
    return [r, g, b];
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

/**
 * Creates 4 TSL (Three.js Shading Language) Node Materials:
 *  - indigo: SGI Indigo2 / Octane iridescent anodized alloy with subtle single-stroke TSL pulse
 *  - chrome: Mirror chrome environment reflection (Martin Steen 1990s demo homage)
 *  - anatomy: 6-Face / 18-Segment TSL topological shader showing each U-turn motif & joint
 *  - blueprint: Translucent IRIS workstation holographic Fresnel glass
 */
export function createTSLMaterialSuite() {
  const uPulse = uniform(0.35);

  // Shared TSL single-stroke traveling light wave along uv.x (0..1 around all 18 segments)
  const strokeWave = Fn(() => {
    const arcU = uv().x;
    const head = fract(time.mul(0.14));
    // Shortest wrapped distance along the closed S^1 loop
    const rawDiff = fract(arcU.sub(head).add(1.0));
    const trail = smoothstep(0.18, 0.0, rawDiff);
    return trail.mul(uPulse);
  });

  // 1. SGI Indigo2 / Crimson Iridescent Metallic (Default)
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

  // 2. Pure Mirror Chrome (1993 OpenGL Demo Homage)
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
    const segPhase = fract(uv().x.mul(18.0));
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
    const grid = smoothstep(0.92, 1.0, cos(uv().x.mul(18.0 * Math.PI * 2.0)));
    const wave = strokeWave();
    return vec3(0.12, 0.78, 0.88)
      .mul(f.mul(0.75).add(grid.mul(0.35)))
      .add(vec3(0.65, 0.45, 1.0).mul(wave.mul(0.8)));
  })();

  blueprintMat.opacityNode = Fn(() => {
    const f = fresnelNode();
    return saturate(float(0.24).add(f.mul(0.68)));
  })();

  return {
    uPulse,
    materials: {
      indigo: indigoMat,
      chrome: chromeMat,
      anatomy: anatomyMat,
      blueprint: blueprintMat,
    },
  };
}
