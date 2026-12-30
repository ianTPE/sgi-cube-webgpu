import * as THREE from "three/webgpu";
import { color, float, mix, mx_noise_float, output, positionLocal, texture, uniform, vec3, vec4 } from "three/tsl";
import { buildCenterlineFrames, buildSGITubeGeometry } from "./geometry.js";
import { softLimitOutput } from "./materials.js";

/**
 * "Ideas in Motion" — a new staging of the SGI workstation demo of that name (c. 1988).
 *
 * The story follows the original: a lamp lights a page on a desk, a solid emblem breaks through
 * the one printed on it, and the desk fades until only the emblem and the words are left. Models, lettering, lighting and camera work here are all made for this page;
 * none of the original source or data is used.
 *
 * Units: the page is 1.5 x 2.2, the tabletop is y = 0, and the emblem is centered on the origin.
 */

export const SHOW_SECONDS = 24;

/** Moments shown one after another as stills when the visitor prefers reduced motion. */
export const SHOW_STILLS = [3.4, 7.6, 9.6, 13, 16.5, SHOW_SECONDS];

const PAGE = { width: 1.5, height: 2.2, centerZ: -0.35 };
const PIPE_RADIUS = 1 / 6;
const LOGO_SCALE = 0.3;
// Half the cube's thickness along its (1,1,1) axis: it is hidden with its center this far below the page
const LOGO_HALF_DEPTH = 0.455;
const LETTERING_FONT =
  "https://cdn.jsdelivr.net/npm/@fontsource/tangerine@6.0.0/files/tangerine-latin-700-normal.woff2";

/**
 * Smooth curve through keys of the form [seconds, ...values]. It never overshoots a key, so
 * the camera cannot dip through the table between two of them.
 */
function track(keys) {
  const slopes = keys.map((key, i) =>
    key.slice(1).map((value, c) => {
      const prev = keys[i - 1];
      const next = keys[i + 1];
      if (!prev || !next) return 0;
      const before = (value - prev[c + 1]) / (key[0] - prev[0]);
      const after = (next[c + 1] - value) / (next[0] - key[0]);
      return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
    })
  );

  return (time) => {
    const t = THREE.MathUtils.clamp(time, keys[0][0], keys[keys.length - 1][0]);
    const i = Math.min(
      keys.length - 2,
      Math.max(0, keys.findLastIndex((key) => key[0] <= t))
    );
    const span = keys[i + 1][0] - keys[i][0];
    const s = (t - keys[i][0]) / span;
    const s2 = s * s;
    const s3 = s2 * s;
    return slopes[i].map(
      (slope, c) =>
        (2 * s3 - 3 * s2 + 1) * keys[i][c + 1] +
        (s3 - 2 * s2 + s) * span * slope +
        (3 * s2 - 2 * s3) * keys[i + 1][c + 1] +
        (s3 - s2) * span * slopes[i + 1][c]
    );
  };
}

// The camera orbits a target: azimuth and elevation in degrees, then the height of the visible
// area at the target, the target itself, and the field of view.
const cameraTrack = track([
  [0.0, -52, -3, 3.2, 0, 0.8, 0, 40],
  [1.4, -48, 1, 3.2, 0, 0.8, 0, 40],
  [3.6, -30, 17, 3.1, 0, 0.6, 0, 40],
  [6.2, -3, 56, 2.5, 0, 0, -0.3, 40],
  [8.4, 3, 58, 2.3, 0, 0.05, -0.28, 40],
  [10.6, 16, 34, 2.0, 0, 0.42, -0.05, 40],
  [13.2, 44, 19, 2.3, 0, 0.66, 0, 40],
  [16.6, -34, 27, 2.6, 0, 0.6, 0, 38],
  [19.6, -12, 62, 2.7, 0, 0.3, -0.15, 30],
  [22.6, 0, 90, 2.5, 0, 0, -0.22, 14],
  [SHOW_SECONDS, 0, 90, 2.5, 0, 0, -0.22, 14],
]);

const lampTrack = track([
  [0.0, 0.3, 2.0, -0.5],
  [8.2, 0.1, 1.95, -0.45],
  [11.0, 0.7, 1.95, 0.35],
  [13.2, 1.15, 1.9, -0.55],
  [15.2, 0.1, 1.95, -1.2],
  [17.0, -1.25, 2.0, -0.35],
  [18.8, -1.7, 3.0, 0.9],
  [21.4, -7.0, 8.0, 3.0],
]);

// Height of the cube's center. It comes up through the page, and turns once it is clear of it.
const RISE_START = 8.3;
const riseTrack = track([[RISE_START, -LOGO_HALF_DEPTH - 0.01], [11.2, 0.62], [12.8, 0.82]]);

// Turns away from the printed pose, in degrees. It ends on whole turns: back in that pose.
const spinTrack = track([
  [10.9, 0, 0],
  [13.4, 95, 170],
  [16.6, 265, 480],
  [20.8, 360, 720],
]);

const lampPower = track([[0.7, 0], [1.1, 1]]);
const roomLevel = track([[17.6, 1], [20.6, 0]]);
const stageLight = track([[17.4, 0], [21.0, 1]]);
const wordsGlow = track([[18.8, 0], [21.4, 1]]);

/** Orientation in which the cube, seen from straight above, is the flat emblem. */
function printedPose() {
  const toward = new THREE.Vector3(1, 1, 1).normalize();
  const up = new THREE.Vector3(0, 1, 0).addScaledVector(toward, -toward.y).normalize();
  const right = new THREE.Vector3().crossVectors(up, toward);
  const cubeToView = new THREE.Matrix4().makeBasis(right, up, toward).transpose();
  const viewToWorld = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
  return {
    right,
    up,
    quaternion: new THREE.Quaternion().setFromRotationMatrix(viewToWorld.multiply(cubeToView)),
  };
}

/** The printed page as two masks: the emblem in red, the words in green. */
function printPage(pose) {
  const scale = 1024 / PAGE.width;
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = Math.round(PAGE.height * scale);
  const ctx = canvas.getContext("2d");
  const centerX = canvas.width / 2;
  const emblemY = (PAGE.height / 2 - PAGE.centerZ) * scale;

  const draw = () => {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // A round pipe seen from any side covers its projected centerline, one pipe-width wide
    ctx.strokeStyle = "#f00";
    ctx.lineWidth = 2 * PIPE_RADIUS * LOGO_SCALE * scale;
    ctx.lineJoin = "round";
    ctx.beginPath();
    for (const frame of buildCenterlineFrames().frames) {
      ctx.lineTo(
        centerX + frame.pos.dot(pose.right) * LOGO_SCALE * scale,
        emblemY - frame.pos.dot(pose.up) * LOGO_SCALE * scale
      );
    }
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = "#0f0";
    ctx.textAlign = "center";
    // Sized by width, since the script and its fallbacks differ a lot at the same point size
    const lettering = (px) => `700 ${px}px Tangerine, "Apple Chancery", Georgia, serif`;
    ctx.font = lettering(100);
    ctx.font = lettering((100 * 0.95 * scale) / ctx.measureText("ideas in").width);
    ctx.fillText("ideas in", centerX, emblemY - 0.9 * scale);
    ctx.fillText("motion", centerX, emblemY - 0.61 * scale);
  };
  draw();

  const page = new THREE.CanvasTexture(canvas);
  page.anisotropy = 8;

  // The show opens in the dark, so it doesn't wait for the lettering: reprint when it arrives
  new FontFace("Tangerine", `url(${LETTERING_FONT}) format("woff2")`, { weight: "700" })
    .load()
    .then((face) => {
      document.fonts.add(face);
      draw();
      page.needsUpdate = true;
    })
    .catch((err) => console.warn("Lettering font unavailable, using a system font:", err));
  return page;
}

function buildLamp(uPower) {
  const shape = [
    [0.0, 0.2], [0.035, 0.2], [0.04, 0.15], [0.075, 0.135], [0.12, 0.1], [0.155, 0.045],
    [0.175, -0.02], [0.185, -0.05],
  ].map(([radius, y]) => new THREE.Vector2(radius, y));
  const shade = new THREE.LatheGeometry(new THREE.SplineCurve(shape).getPoints(40), 48);

  const enamel = new THREE.MeshPhysicalNodeMaterial({
    color: 0xb01522,
    roughness: 0.35,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
  });
  enamel.emissiveNode = color(0x5a0a10).mul(uPower.mul(0.35)); // light leaking through the shade
  enamel.outputNode = softLimitOutput();

  const lining = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide });
  lining.colorNode = color(0xffdfae).mul(uPower.mul(0.45));
  const glass = new THREE.MeshBasicNodeMaterial();
  glass.colorNode = color(0xfff3d8).mul(uPower.mul(1.5));

  const lamp = new THREE.Group();
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 24, 16), glass);
  const inside = new THREE.Mesh(shade, lining);
  inside.scale.setScalar(0.975); // clear of the enamel, or it shows through along the rim
  lamp.add(new THREE.Mesh(shade, enamel), inside, bulb);
  // LatheGeometry faces inward when its profile runs from top to bottom
  enamel.side = THREE.BackSide;
  lining.side = THREE.FrontSide;
  return lamp;
}

/**
 * Builds the show. `seek(seconds, aspect)` poses everything for one moment, so the same call
 * serves playback, pausing and stills.
 */
export function createIdeasShow(renderer, environment) {
  renderer.shadowMap.enabled = true;

  const uPower = uniform(0); // lamp
  const uRoom = uniform(1); // desk and page
  const uInk = uniform(1); // printed emblem
  const uWords = uniform(0); // words lighting up at the end

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  scene.environment = environment;
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
  const pose = printedPose();

  // Desk
  const wood = new THREE.MeshStandardNodeMaterial({ roughness: 0.55 });
  const grain = mx_noise_float(vec3(positionLocal.x.mul(0.9), positionLocal.z.mul(16), 0))
    .add(mx_noise_float(vec3(positionLocal.x.mul(3), positionLocal.z.mul(70), 4)).mul(0.45))
    .mul(0.5)
    .add(0.5);
  wood.colorNode = mix(color(0x3a2a22), color(0x6b5040), grain);
  wood.outputNode = vec4(output.rgb.mul(uRoom), 1);
  const desk = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.14, 4.8), wood);
  desk.position.y = -0.07;
  desk.rotation.y = 0.16;
  desk.receiveShadow = true;
  scene.add(desk);

  // Page
  const print = texture(printPage(pose));
  const paper = new THREE.MeshStandardNodeMaterial({ roughness: 0.9 });
  paper.colorNode = mix(
    mix(color(0x928b70), color(0x4b3e8e), print.r.mul(uInk)),
    color(0x17120f),
    print.g
  );
  paper.outputNode = vec4(output.rgb.mul(uRoom).add(vec3(print.g.mul(uWords).mul(1.8))), 1);
  const page = new THREE.Mesh(new THREE.PlaneGeometry(PAGE.width, PAGE.height), paper);
  page.rotation.x = -Math.PI / 2;
  page.position.set(0, 0.004, PAGE.centerZ);
  page.receiveShadow = true;
  scene.add(page);

  // Emblem
  const violet = new THREE.MeshPhysicalNodeMaterial({
    color: 0x705ab8,
    metalness: 0.25,
    roughness: 0.32,
    clearcoat: 0.9,
    clearcoatRoughness: 0.14,
    shadowSide: THREE.FrontSide, // keeps the shadow attached where the pipes meet the page
  });
  violet.outputNode = softLimitOutput();
  const cube = new THREE.Mesh(
    buildSGITubeGeometry({ tubeRadius: PIPE_RADIUS, radialSegments: 40 }).geometry,
    violet
  );
  cube.castShadow = true;
  cube.receiveShadow = true;
  scene.add(cube);

  // Lights
  const lamp = buildLamp(uPower);
  scene.add(lamp);
  const spot = new THREE.SpotLight(0xfff0da, 0, 0, 0.92, 1, 2);
  spot.castShadow = true;
  spot.shadow.mapSize.set(2048, 2048);
  spot.shadow.focus = 0.7; // only the emblem casts a shadow, so spend the map on it
  spot.shadow.camera.near = 0.3;
  spot.shadow.camera.far = 14;
  spot.shadow.radius = 5;
  spot.shadow.bias = -0.0006;
  spot.shadow.normalBias = 0.012;
  scene.add(spot, spot.target);

  // Light the page throws back up, plus a little cool light from the room
  const bounce = new THREE.HemisphereLight(0x5a6c9c, 0xffdca8, 0);
  const stage = new THREE.DirectionalLight(0xffffff, 0);
  stage.position.set(-1.4, 2.2, -1.5);
  scene.add(bounce, stage);

  const spin = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const back = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const target = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  const DOWN = new THREE.Vector3(0, -1, 0);

  const placeCamera = (time, aspect) => {
    const [azimuth, elevation, height, x, y, z, fov] = cameraTrack(time);
    // Narrow screens get both a wider lens and more distance, so the page still fits
    const narrow = Math.max(1, 1 / aspect);
    const halfTan = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * Math.sqrt(narrow);
    const distance = (height * narrow) / (2 * halfTan);

    // Built from the angles instead of lookAt(), which has no "up" when looking straight down
    const az = THREE.MathUtils.degToRad(azimuth);
    const el = THREE.MathUtils.degToRad(elevation);
    back.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    right.set(Math.cos(az), 0, -Math.sin(az));
    up.crossVectors(back, right);
    camera.quaternion.setFromRotationMatrix(basis.makeBasis(right, up, back));
    camera.position.set(x, y, z).addScaledVector(back, distance);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(halfTan));
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  };

  const seek = (time, aspect) => {
    placeCamera(time, aspect);

    // The desk and page hide whatever is still below them. Until the cube starts to rise it waits
    // shrunk inside the desk, so it can't be seen underneath and its shader is ready in time.
    const rising = time > RISE_START;
    const [height] = riseTrack(time);
    cube.scale.setScalar(rising ? LOGO_SCALE : LOGO_SCALE * 0.01);
    cube.position.y = rising ? height : -0.07;
    // The print gives way while the cube comes through it
    uInk.value = 1 - THREE.MathUtils.smoothstep(height, -0.36, 0.1);

    const [tilt, turn] = spinTrack(time);
    euler.set(THREE.MathUtils.degToRad(tilt), THREE.MathUtils.degToRad(turn), 0);
    cube.quaternion.copy(pose.quaternion).premultiply(spin.setFromEuler(euler));

    const [power] = lampPower(time);
    const [room] = roomLevel(time);
    const [staged] = stageLight(time);
    uPower.value = power;
    uRoom.value = room;
    uWords.value = wordsGlow(time)[0];

    lamp.position.fromArray(lampTrack(time));
    const clear = THREE.MathUtils.smoothstep(height, 0, 0.6);
    target.set(0, 0.45 * clear, -0.2 * (1 - clear));
    lamp.quaternion.setFromUnitVectors(DOWN, back.subVectors(target, lamp.position).normalize());
    spot.position.copy(lamp.position);
    spot.target.position.copy(target);
    spot.intensity = 9.5 * power * room;
    bounce.intensity = 0.4 * power * room;
    stage.intensity = 1.9 * staged;
    scene.environmentIntensity = power * THREE.MathUtils.lerp(0.09, 0.12, staged);
  };

  return { scene, camera, seek };
}
