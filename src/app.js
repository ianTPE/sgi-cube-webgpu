import * as THREE from "three/webgpu";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { anaglyphPass } from "three/addons/tsl/display/AnaglyphPassNode.js";
import {
  FACE_LABELS,
  buildSGITubeGeometry,
  buildStructuralGuides,
} from "./geometry.js";
import {
  buildEnvironmentLibrary,
  createBackdropNode,
  createTSLMaterialSuite,
} from "./materials.js";
import { SHOW_SECONDS, SHOW_STILLS, createIdeasShow } from "./ideas.js";

const I18N = {
  zh: {
    kicker: "Scott Kim (1982) · SGI 3D 工作站圖騰",
    title: "一筆畫 18 段立體方塊",
    subtitle: "在三維空間走完立方體六個面的單一封閉管線；對齊 (1,1,1) 正交等角視角即化為平面六角花瓣錯覺。",
    snapBtn: "✦ 對齊等角花瓣錯覺 (I)",
    freeBtn: "↻ 轉成 3D (R)",
    pauseBtn: "⏸ 暫停翻轉 (R)",
    spinBtn: "▶ 繼續翻轉 (R)",
    ideasBtn: "▶ Ideas in Motion (M)",
    showPause: "⏸ 暫停 (Space)",
    showResume: "▶ 繼續 (Space)",
    showReplay: "↺ 再播一次 (Space)",
    showExit: "✕ 離開 (Esc)",
    showCredit: "重新演繹 SGI 工作站示範程式〈Ideas in Motion〉（約 1988 年，Thant Tessman）；場景與程式全部重新製作。",
    projSection: "視角與投影 (Projection)",
    projPersp: "透視 3D",
    projOrtho: "正交等角",
    strokeSection: "一筆畫路徑拆解 (Single-Stroke)",
    tracePlay: "▶ 播放一筆畫生長",
    tracePause: "⏸ 暫停生長",
    segClosed: "18 / 18 段 · 頭尾相接封閉迴路",
    segProgress: (s, face) => `第 ${s} / 18 段 · ${face}`,
    matSection: "TSL 材質著色器 (WebGPU TSL)",
    matIndigo: "Indigo² 靛青金屬",
    matChrome: "90s 鏡面鉻反射",
    matAnatomy: "六面 18 段拓撲色",
    matBlueprint: "IRIS 透視全息圖",
    envLabel: "環境反射貼圖 (E)",
    geoSection: "幾何截面與比例 (CAD Parameters)",
    profRound: "圓管截面",
    profChamfer: "導角方管",
    radiusLabel: "管徑 (r/B)",
    insetLabel: "內縮比 (A/B)",
    boltLabel: "閃電 (L)",
    resetGeo: "重置經典比例 (B:A:r = 6:4:1)",
    togglesSection: "經典展示開關",
    togRotate: "三軸自動翻轉 (R)",
    togGuides: "顯示 18 轉折骨架與 (1,1,1) 軸 (G)",
    togAnaglyph: "紅藍立體眼鏡模式 (A)",
    panelHide: "收合面板",
    panelShow: "展開控制",
    viewLocked: "已鎖定 (1,1,1) 正交等角錯覺視角 — 拖曳畫面可微幅偏轉看穿 3D 深度",
    viewFree: "3D 自由視角 — 拖曳旋轉、滾輪縮放，按 [I] 瞬間卡入平面六角花瓣",
    viewFreeTouch: "3D 自由視角 — 單指旋轉、雙指縮放，點下方按鈕即可卡入平面六角花瓣",
    faces: ["+X 面", "-Y 面", "+Z 面", "-X 面", "+Y 面", "-Z 面"],
    keysHint: "[I] 等角錯覺  [Space] 一筆畫  [M] 動畫  [R] 翻轉  [E] 環境光  [L] 閃電  [A] 紅藍 3D  [G] 幾何骨架",
    trademark:
      "SGI 與 SGI 方塊標誌為 Silicon Graphics / Hewlett Packard Enterprise 之商標。本專案為獨立之電腦圖學與數學幾何教育展示（程序化生成幾何，MIT 授權）。",
  },
  en: {
    kicker: "Scott Kim (1982) · SGI Workstation Emblem",
    title: "18-Segment Single-Stroke Cube",
    subtitle: "One continuous closed 3D pipe traversing all six cube faces; along the (1,1,1) orthographic axis it locks into a flat hexagonal flower.",
    snapBtn: "✦ Snap to Isometric Illusion (I)",
    freeBtn: "↻ Turn into 3D (R)",
    pauseBtn: "⏸ Pause Tumbling (R)",
    spinBtn: "▶ Resume Tumbling (R)",
    ideasBtn: "▶ Ideas in Motion (M)",
    showPause: "⏸ Pause (Space)",
    showResume: "▶ Resume (Space)",
    showReplay: "↺ Play Again (Space)",
    showExit: "✕ Exit (Esc)",
    showCredit: "A new staging of “Ideas in Motion”, an SGI workstation demo (c. 1988, Thant Tessman). Scene and code made from scratch.",
    projSection: "Camera & Projection",
    projPersp: "Perspective 3D",
    projOrtho: "Orthographic",
    strokeSection: "Single-Stroke Path (1 → 18)",
    tracePlay: "▶ Trace Single Stroke",
    tracePause: "⏸ Pause Trace",
    segClosed: "18 / 18 · Closed Continuous Loop",
    segProgress: (s, face) => `Segment ${s} / 18 · ${face}`,
    matSection: "WebGPU TSL Node Shader",
    matIndigo: "Indigo² Alloy",
    matChrome: "1993 Mirror Chrome",
    matAnatomy: "6-Face Topology",
    matBlueprint: "IRIS X-Ray Glass",
    envLabel: "Environment Map (E)",
    geoSection: "CAD Profile & Proportions",
    profRound: "Round Pipe",
    profChamfer: "Chamfered Beam",
    radiusLabel: "Tube Radius (r/B)",
    insetLabel: "Inset Ratio (A/B)",
    boltLabel: "Lightning (L)",
    resetGeo: "Reset Classic (B:A:r = 6:4:1)",
    togglesSection: "Workstation Demo Modes",
    togRotate: "3-Axis Tumbling (R)",
    togGuides: "18-Corner Skeleton & (1,1,1) Axis (G)",
    togAnaglyph: "Red/Cyan Anaglyph 3D (A)",
    panelHide: "Hide Controls",
    panelShow: "Controls",
    viewLocked: "Aligned to (1,1,1) Orthographic Illusion — drag slightly to break the 2D flower into 3D",
    viewFree: "3D Free Orbit — drag to orbit, scroll to zoom, press [I] to snap into the hexagonal flower",
    viewFreeTouch: "3D Free Orbit — drag to orbit, pinch to zoom, tap the button below to snap into the hexagonal flower",
    faces: FACE_LABELS,
    keysHint: "[I] Isometric  [Space] Trace 1→18  [M] Motion  [R] Rotate  [E] Env Map  [L] Lightning  [A] Anaglyph  [G] Guides",
    trademark:
      "SGI and the SGI cube logo are trademarks of Silicon Graphics / Hewlett Packard Enterprise. Independent educational 3D geometry & WebGPU demo (procedural math, MIT License).",
  },
};

const BASE_FOV = 38;
const MIN_DOLLY_FOV = 1.25;
const BASE_VIEW_HEIGHT = 4.65;
const ISO_DIR = new THREE.Vector3(1, 1, 1).normalize();
const INTRO_HOLD_MS = 2000;
const DEFAULT_LIGHTNING = 0.7;
const STILL_SECONDS = 3;
const SHOW_CONTROLS_MS = 2500;

export async function initSGICubeApp() {
  const $ = (id) => document.getElementById(id);
  const canvas = $("scene");
  const backendBadge = document.getElementById("backend-badge");

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  // Touch-only devices have no keyboard, so they get no shortcut hints
  const touchOnly = window.matchMedia("(hover: none) and (pointer: coarse)");

  const state = {
    lang: (navigator.language || "zh").toLowerCase().startsWith("zh") ? "zh" : "en",
    // Open on the flat emblem; the intro then turns it into the tumbling 3D view
    projection: "orthographic", // "perspective" | "orthographic"
    isometricAligned: true,
    snapReleased: false, // dragged away from the snapped view, still orthographic
    autoRotate: false,
    showGuides: false,
    anaglyph: false,
    materialKey: "chrome",
    envIndex: 0, // set from envChoice once the maps are built
    profile: "round",
    outerSize: 1.0,
    insetRatio: 4 / 6,
    tubeRadius: 1 / 6,
    bendRadius: 1 / 6,
    drawProgress: 1.0,
    tracing: false,
    viewHeight: BASE_VIEW_HEIGHT,
    show: null, // "Ideas in Motion": null | "playing" | "paused" | "ended"
    showTime: 0,
  };

  // 1. Initialize Three.js WebGPURenderer (auto falls back to WebGL 2 if WebGPU is unavailable)
  const renderer = new THREE.WebGPURenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  await renderer.init();

  const isWebGPU = renderer.backend?.isWebGPUBackend === true;
  backendBadge.textContent = isWebGPU ? "WebGPU · TSL" : "WebGL 2 Fallback · TSL";
  backendBadge.dataset.webgpu = isWebGPU ? "true" : "false";

  // 2. Scene, Studio Lighting & Procedural Environment Maps
  const scene = new THREE.Scene();
  scene.backgroundNode = createBackdropNode();

  const envs = buildEnvironmentLibrary(renderer);
  const envIndexOf = (id) => envs.findIndex((env) => env.id === id);
  const envChoice = { chrome: envIndexOf("studio"), other: envIndexOf("sgi") };
  state.envIndex = envChoice.chrome;
  scene.environment = envs[state.envIndex].texture;

  const keyLight = new THREE.DirectionalLight(0xf6f9ff, 1.45);
  keyLight.position.set(4.5, 7.0, 5.5);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x52e5ff, 0.25);
  rimLight.position.set(-6.0, -3.5, -4.5);
  scene.add(rimLight);

  const fillLight = new THREE.DirectionalLight(0x8e6bff, 0.6);
  fillLight.position.set(-3.0, 4.0, 6.0);
  scene.add(fillLight);

  // Mirror chrome shows the tinted lights as stray violet and cyan specks, so it does without
  const tintedLights = [rimLight, fillLight].map((light) => ({ light, intensity: light.intensity }));
  const lightForMaterial = (key) => {
    for (const { light, intensity } of tintedLights) {
      light.intensity = key === "chrome" ? 0 : intensity;
    }
  };
  lightForMaterial(state.materialKey);

  // 3. Cameras (Perspective + Orthographic kept strictly in visual height sync)
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  const perspCamera = new THREE.PerspectiveCamera(BASE_FOV, aspect, 0.1, 600);
  const orthoCamera = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 600);

  const getResponsiveHeight = (baseH) => {
    const a = window.innerWidth / Math.max(1, window.innerHeight);
    return a < 1 ? baseH / Math.max(0.52, a * 0.96) : baseH;
  };

  const distanceForFov = (height, fovDeg) => {
    const halfRad = THREE.MathUtils.degToRad(fovDeg * 0.5);
    return height / (2 * Math.tan(halfRad));
  };

  const syncOrthoFrustum = (height) => {
    const a = window.innerWidth / Math.max(1, window.innerHeight);
    const effH = getResponsiveHeight(height);
    orthoCamera.top = effH * 0.5;
    orthoCamera.bottom = -effH * 0.5;
    orthoCamera.left = -effH * a * 0.5;
    orthoCamera.right = effH * a * 0.5;
    orthoCamera.zoom = 1;
    orthoCamera.updateProjectionMatrix();
  };

  const initDist = distanceForFov(getResponsiveHeight(state.viewHeight), BASE_FOV);
  perspCamera.position.set(0.66, 0.52, 0.84).normalize().multiplyScalar(initDist);
  perspCamera.lookAt(0, 0, 0);
  syncOrthoFrustum(state.viewHeight);
  orthoCamera.position.copy(ISO_DIR).multiplyScalar(14);
  orthoCamera.lookAt(0, 0, 0);

  let activeCamera = orthoCamera;

  const controls = new OrbitControls(activeCamera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.enablePan = false;
  controls.minDistance = 2.2;
  controls.maxDistance = 260;

  // 4. SGI Cube Group, TSL Materials, Tracer Tip & Structural Guides
  const cubeGroup = new THREE.Group();
  scene.add(cubeGroup);

  const { lightning, materials } = createTSLMaterialSuite();

  let tubeBuild = buildSGITubeGeometry({
    outerSize: state.outerSize,
    insetRatio: state.insetRatio,
    tubeRadius: state.tubeRadius,
    bendRadius: state.bendRadius,
    profile: state.profile,
    drawProgress: state.drawProgress,
  });

  const cubeMesh = new THREE.Mesh(tubeBuild.geometry, materials[state.materialKey]);
  lightning.setPipe(tubeBuild.geometry, state.tubeRadius);
  cubeGroup.add(cubeMesh, ...lightning.meshes);

  // Glowing tip orb shown during partial single-stroke trace (progress < 1)
  const tipOrb = new THREE.Mesh(
    new THREE.SphereGeometry(state.tubeRadius * 1.28, 20, 16),
    new THREE.MeshBasicNodeMaterial({ color: 0x7efce8 })
  );
  tipOrb.visible = false;
  cubeGroup.add(tipOrb);

  let guidesGroup = buildStructuralGuides({
    outerSize: state.outerSize,
    insetRatio: state.insetRatio,
  });
  guidesGroup.visible = state.showGuides;
  cubeGroup.add(guidesGroup);

  const rebuildGeometry = (rebuildGuides = false) => {
    const next = buildSGITubeGeometry({
      outerSize: state.outerSize,
      insetRatio: state.insetRatio,
      tubeRadius: state.tubeRadius,
      bendRadius: Math.min(state.tubeRadius * 1.05, 0.24),
      profile: state.profile,
      drawProgress: state.drawProgress,
    });
    cubeMesh.geometry.dispose();
    cubeMesh.geometry = next.geometry;
    lightning.setPipe(next.geometry, state.tubeRadius);
    tubeBuild = next;

    if (!next.isClosed) {
      tipOrb.visible = true;
      tipOrb.position.copy(next.tipFrame.pos);
      const s = state.tubeRadius / (1 / 6);
      tipOrb.scale.setScalar(s);
    } else {
      tipOrb.visible = false;
    }

    if (rebuildGuides) {
      cubeGroup.remove(guidesGroup);
      guidesGroup.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
      });
      guidesGroup = buildStructuralGuides({
        outerSize: state.outerSize,
        insetRatio: state.insetRatio,
      });
      guidesGroup.visible = state.showGuides;
      cubeGroup.add(guidesGroup);
    }

    updateStrokeReadout();
  };

  // 5. Smooth Dolly-Zoom Camera Glide (Perspective 38° <-> (1,1,1) Orthographic Illusion)
  let glide = null;

  const captureCurrentBaseHeight = () => {
    if (activeCamera === perspCamera) {
      const dist = perspCamera.position.length();
      const effH = 2 * dist * Math.tan(THREE.MathUtils.degToRad(perspCamera.fov * 0.5));
      const a = window.innerWidth / Math.max(1, window.innerHeight);
      const scale = a < 1 ? 1 / Math.max(0.52, a * 0.96) : 1;
      state.viewHeight = THREE.MathUtils.clamp(effH / scale, 2.2, 12.0);
    } else {
      const effH = (orthoCamera.top - orthoCamera.bottom) / Math.max(0.1, orthoCamera.zoom);
      const a = window.innerWidth / Math.max(1, window.innerHeight);
      const scale = a < 1 ? 1 / Math.max(0.52, a * 0.96) : 1;
      state.viewHeight = THREE.MathUtils.clamp(effH / scale, 2.2, 12.0);
    }
  };

  const switchCameraImmediate = (mode, dir = null, upVec = null) => {
    captureCurrentBaseHeight();
    const targetDir = (dir || activeCamera.position.clone()).normalize();
    const targetUp = (upVec || activeCamera.up.clone()).normalize();
    const effH = getResponsiveHeight(state.viewHeight);

    if (mode === "orthographic") {
      syncOrthoFrustum(state.viewHeight);
      orthoCamera.position.copy(targetDir).multiplyScalar(14);
      orthoCamera.up.copy(targetUp);
      orthoCamera.lookAt(0, 0, 0);
      activeCamera = orthoCamera;
    } else {
      perspCamera.fov = BASE_FOV;
      perspCamera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
      perspCamera.updateProjectionMatrix();
      const d = distanceForFov(effH, BASE_FOV);
      perspCamera.position.copy(targetDir).multiplyScalar(d);
      perspCamera.up.copy(targetUp);
      perspCamera.lookAt(0, 0, 0);
      activeCamera = perspCamera;
    }

    state.projection = mode;
    state.snapReleased = false;
    controls.object = activeCamera;
    controls.target.set(0, 0, 0);
    controls.update();
    invalidateAnaglyph();
    syncUIState();
  };

  const snapToIsometricIllusion = () => {
    captureCurrentBaseHeight();
    state.autoRotate = false;

    // Glide using perspCamera with dolly-zoom (fov -> MIN_DOLLY_FOV), then lock to orthoCamera!
    const startDir = activeCamera.position.clone().normalize();
    const startFov = activeCamera === orthoCamera ? MIN_DOLLY_FOV : perspCamera.fov;
    const startUp = activeCamera.up.clone().normalize();
    const startCubeQuat = cubeGroup.quaternion.clone();

    if (activeCamera !== perspCamera) {
      perspCamera.fov = startFov;
      perspCamera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
      perspCamera.updateProjectionMatrix();
      const d = distanceForFov(getResponsiveHeight(state.viewHeight), startFov);
      perspCamera.position.copy(startDir).multiplyScalar(d);
      perspCamera.up.copy(startUp);
      perspCamera.lookAt(0, 0, 0);
      activeCamera = perspCamera;
      controls.object = perspCamera;
      invalidateAnaglyph();
    }

    glide = {
      t0: performance.now(),
      duration: reducedMotion.matches ? 0 : 760,
      startDir,
      endDir: ISO_DIR.clone(),
      startUp,
      endUp: new THREE.Vector3(0, 1, 0),
      startFov,
      endFov: MIN_DOLLY_FOV,
      startCubeQuat,
      endCubeQuat: new THREE.Quaternion(), // Identity aligns cube corners with world axes!
      finishAsOrtho: true,
    };

    state.isometricAligned = true;
    state.snapReleased = false;
    state.projection = "orthographic";
    syncUIState();
  };

  const resumeFree3D = () => {
    captureCurrentBaseHeight();
    const startDir = activeCamera.position.clone().normalize();
    const startUp = activeCamera.up.clone().normalize();
    const startFov = activeCamera === orthoCamera ? MIN_DOLLY_FOV : perspCamera.fov;

    if (activeCamera !== perspCamera) {
      perspCamera.fov = startFov;
      perspCamera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
      perspCamera.updateProjectionMatrix();
      perspCamera.position
        .copy(startDir)
        .multiplyScalar(distanceForFov(getResponsiveHeight(state.viewHeight), startFov));
      perspCamera.up.copy(startUp);
      perspCamera.lookAt(0, 0, 0);
      activeCamera = perspCamera;
      controls.object = perspCamera;
      invalidateAnaglyph();
    }

    // Slight oblique offset so 3D depth immediately pops out from the flat hexagon
    const obliqueDir = new THREE.Vector3(0.68, 0.50, 0.86).normalize();
    glide = {
      t0: performance.now(),
      duration: reducedMotion.matches ? 0 : 620,
      startDir,
      endDir: startDir.distanceTo(ISO_DIR) < 0.08 ? obliqueDir : startDir,
      startUp,
      endUp: new THREE.Vector3(0, 1, 0),
      startFov,
      endFov: BASE_FOV,
      startCubeQuat: cubeGroup.quaternion.clone(),
      endCubeQuat: cubeGroup.quaternion.clone(),
      finishAsOrtho: false,
    };

    state.isometricAligned = false;
    state.snapReleased = false;
    state.projection = "perspective";
    state.autoRotate = !reducedMotion.matches;
    syncUIState();
  };

  // R key and the on-screen button: leave the flat emblem, otherwise pause / resume tumbling
  const toggleTumbling = () => {
    if (state.isometricAligned || state.snapReleased) {
      resumeFree3D();
    } else {
      state.autoRotate = !state.autoRotate;
      syncUIState();
    }
  };

  controls.addEventListener("start", () => {
    if (glide) {
      // Grabbed mid-glide: settle on the normal 3D lens at the same apparent size, otherwise
      // the camera would stay stuck at whatever field of view the glide had reached
      glide = null;
      captureCurrentBaseHeight();
      perspCamera.fov = BASE_FOV;
      perspCamera.updateProjectionMatrix();
      perspCamera.position.setLength(distanceForFov(getResponsiveHeight(state.viewHeight), BASE_FOV));
      state.projection = "perspective";
      state.isometricAligned = false;
      syncUIState();
    } else if (state.isometricAligned) {
      state.isometricAligned = false;
      state.snapReleased = true;
      syncUIState();
    }
  });

  // Opening: hold the flat emblem for a moment, then turn it into 3D. Any input cancels it.
  let introPending = !reducedMotion.matches;
  let introHeld = 0;
  const cancelIntro = () => {
    introPending = false;
  };
  for (const type of ["pointerdown", "wheel", "keydown"]) {
    window.addEventListener(type, cancelIntro, { capture: true, passive: true, once: true });
  }

  // 6. Anaglyph 3D Stereo RenderPipeline (TSL AnaglyphPassNode, homage to Martin Steen's `A` key)
  let anaglyphPipeline = null;
  let anaglyphNode = null;
  let anaglyphCamRef = null;

  const invalidateAnaglyph = () => {
    if (anaglyphPipeline) {
      if (typeof anaglyphPipeline.dispose === "function") {
        anaglyphPipeline.dispose();
      }
      anaglyphPipeline = null;
      anaglyphNode = null;
      anaglyphCamRef = null;
    }
  };

  // 7. "Ideas in Motion" show: its own scene and camera, built the first time it is played
  let ideas = null;
  let showControlsTimer = 0;

  const showIsStills = () => reducedMotion.matches;
  const showLength = () => (showIsStills() ? SHOW_STILLS.length * STILL_SECONDS : SHOW_SECONDS);

  // The buttons step aside while the show plays; any pointer or key brings them back
  const revealShowControls = () => {
    document.body.dataset.showIdle = "false";
    clearTimeout(showControlsTimer);
    if (state.show === "playing") {
      showControlsTimer = setTimeout(() => {
        document.body.dataset.showIdle = "true";
      }, SHOW_CONTROLS_MS);
    }
  };

  const setShow = (next) => {
    state.show = next;
    controls.enabled = next === null;
    document.body.dataset.show = next ?? "off";
    revealShowControls();
    syncUIState();
  };

  const startShow = () => {
    cancelIntro();
    ideas ??= createIdeasShow(renderer, envs[envIndexOf("studio")].texture);
    state.showTime = 0;
    const fromButton = document.activeElement === $("btn-ideas");
    setShow("playing");
    if (fromButton) $("btn-show-play").focus();
  };

  const exitShow = () => {
    const fromButton = $("show-actions").contains(document.activeElement);
    setShow(null);
    if (fromButton) $("btn-ideas").focus();
  };

  const toggleShowPlayback = () => {
    if (state.show === "ended") state.showTime = 0;
    setShow(state.show === "playing" ? "paused" : "playing");
  };

  const renderShow = (dt) => {
    if (state.show === "playing") {
      state.showTime = Math.min(showLength(), state.showTime + dt);
      if (state.showTime >= showLength()) setShow("ended");
    }
    const still = Math.min(SHOW_STILLS.length - 1, Math.floor(state.showTime / STILL_SECONDS));
    ideas.seek(
      showIsStills() ? SHOW_STILLS[still] : state.showTime,
      window.innerWidth / Math.max(1, window.innerHeight)
    );
    renderer.render(ideas.scene, ideas.camera);
  };

  const renderScene = () => {
    if (state.anaglyph) {
      try {
        // Off-axis stereo projection requires a PerspectiveCamera frustum
        const stereoCam = activeCamera === perspCamera ? perspCamera : (() => {
          const effH = getResponsiveHeight(state.viewHeight);
          const d = distanceForFov(effH, BASE_FOV);
          perspCamera.fov = BASE_FOV;
          perspCamera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
          perspCamera.updateProjectionMatrix();
          perspCamera.position.copy(activeCamera.position).normalize().multiplyScalar(d);
          perspCamera.up.copy(activeCamera.up);
          perspCamera.lookAt(0, 0, 0);
          return perspCamera;
        })();

        if (!anaglyphPipeline || anaglyphCamRef !== stereoCam) {
          invalidateAnaglyph();
          const PipelineClass = THREE.RenderPipeline || THREE.PostProcessing;
          anaglyphPipeline = new PipelineClass(renderer);
          anaglyphNode = anaglyphPass(scene, stereoCam);
          anaglyphPipeline.outputNode = anaglyphNode;
          anaglyphCamRef = stereoCam;
        }
        const focusDist = Math.max(1.5, stereoCam.position.length());
        anaglyphNode.planeDistance = focusDist;
        anaglyphNode.eyeSep = focusDist * 0.036;
        anaglyphPipeline.render();
        return;
      } catch (err) {
        console.warn("Anaglyph pass unavailable, reverting to standard render:", err);
        state.anaglyph = false;
        syncUIState();
      }
    }
    renderer.render(scene, activeCamera);
  };

  // 8. UI Wiring & Bilingual Readouts
  const updateStrokeReadout = () => {
    const dict = I18N[state.lang];
    const slider = $("slider-stroke");
    const label = $("stroke-readout");
    slider.value = String(Math.round(state.drawProgress * 1000));
    if (tubeBuild.isClosed) {
      label.textContent = dict.segClosed;
    } else {
      const seg = tubeBuild.activeSegment; // 1..18
      const motifIdx = Math.floor((seg - 1) / 3);
      label.textContent = dict.segProgress(seg, dict.faces[motifIdx]);
    }
  };

  const syncUIState = () => {
    const dict = I18N[state.lang];
    const keyed = (text) => (touchOnly.matches ? text.replace(/ \((?:[A-Z]|Space|Esc)\)$/, "") : text);

    document.documentElement.lang = state.lang === "zh" ? "zh-Hant" : "en";
    $("ui-kicker").textContent = dict.kicker;
    $("ui-title").textContent = dict.title;
    $("ui-subtitle").textContent = dict.subtitle;

    $("btn-snap").textContent = keyed(dict.snapBtn);
    $("btn-snap").dataset.active = state.isometricAligned ? "true" : "false";
    $("btn-free").textContent = keyed(
      state.isometricAligned || state.snapReleased
        ? dict.freeBtn
        : state.autoRotate
          ? dict.pauseBtn
          : dict.spinBtn
    );

    $("btn-ideas").textContent = keyed(dict.ideasBtn);
    $("btn-show-play").textContent = keyed(
      { playing: dict.showPause, ended: dict.showReplay }[state.show] ?? dict.showResume
    );
    $("btn-show-exit").textContent = keyed(dict.showExit);

    $("sec-proj").textContent = dict.projSection;
    $("btn-persp").textContent = dict.projPersp;
    $("btn-persp").dataset.active = state.projection === "perspective" ? "true" : "false";
    $("btn-ortho").textContent = dict.projOrtho;
    $("btn-ortho").dataset.active = state.projection === "orthographic" ? "true" : "false";

    $("sec-stroke").textContent = dict.strokeSection;
    $("btn-trace").textContent = state.tracing ? dict.tracePause : dict.tracePlay;
    $("btn-trace").dataset.active = state.tracing ? "true" : "false";
    updateStrokeReadout();

    $("sec-mat").textContent = dict.matSection;
    $("mat-indigo").textContent = dict.matIndigo;
    $("mat-chrome").textContent = dict.matChrome;
    $("mat-anatomy").textContent = dict.matAnatomy;
    $("mat-blueprint").textContent = dict.matBlueprint;
    for (const key of ["indigo", "chrome", "anatomy", "blueprint"]) {
      $(`mat-${key}`).dataset.active = state.materialKey === key ? "true" : "false";
    }

    $("lbl-env").textContent = keyed(dict.envLabel);
    const envObj = envs[state.envIndex];
    $("btn-env").textContent = state.lang === "zh" ? envObj.labelZh : envObj.labelEn;

    $("sec-geo").textContent = dict.geoSection;
    $("prof-round").textContent = dict.profRound;
    $("prof-round").dataset.active = state.profile === "round" ? "true" : "false";
    $("prof-chamfer").textContent = dict.profChamfer;
    $("prof-chamfer").dataset.active = state.profile === "chamfer" ? "true" : "false";

    $("lbl-radius").textContent = dict.radiusLabel;
    $("val-radius").textContent = state.tubeRadius.toFixed(3);
    $("slider-radius").value = String(state.tubeRadius);

    $("lbl-inset").textContent = dict.insetLabel;
    $("val-inset").textContent = state.insetRatio.toFixed(3);
    $("slider-inset").value = String(state.insetRatio);

    $("lbl-bolt").textContent = keyed(dict.boltLabel);
    $("val-bolt").textContent = lightning.strength.value.toFixed(2);
    $("slider-bolt").value = String(lightning.strength.value);

    $("btn-reset-geo").textContent = dict.resetGeo;

    $("sec-toggles").textContent = dict.togglesSection;
    $("lbl-rotate").textContent = keyed(dict.togRotate);
    $("chk-rotate").checked = state.autoRotate;
    $("lbl-guides").textContent = keyed(dict.togGuides);
    $("chk-guides").checked = state.showGuides;
    $("lbl-anaglyph").textContent = keyed(dict.togAnaglyph);
    $("chk-anaglyph").checked = state.anaglyph;

    const panel = $("control-panel");
    const collapsed = panel.dataset.collapsed === "true";
    $("btn-collapse").textContent = collapsed ? dict.panelShow : dict.panelHide;

    $("btn-lang").textContent = state.lang === "zh" ? "EN" : "繁中";
    $("view-status").textContent = state.isometricAligned
      ? dict.viewLocked
      : touchOnly.matches
        ? dict.viewFreeTouch
        : dict.viewFree;
    $("view-status").dataset.locked = state.isometricAligned ? "true" : "false";
    $("keys-hint").textContent = dict.keysHint;
    $("trademark-note").textContent = state.show ? dict.showCredit : dict.trademark;
  };

  // Event listeners
  $("btn-snap").addEventListener("click", () => snapToIsometricIllusion());
  $("btn-free").addEventListener("click", toggleTumbling);
  $("btn-ideas").addEventListener("click", startShow);
  $("btn-show-play").addEventListener("click", toggleShowPlayback);
  $("btn-show-exit").addEventListener("click", exitShow);
  // Touch reveals the buttons on click, not on contact: otherwise the same tap that brings a
  // button back would also press it
  for (const type of ["pointermove", "click", "keydown"]) {
    window.addEventListener(type, (e) => {
      if (state.show && !(type === "pointermove" && e.pointerType === "touch")) revealShowControls();
    });
  }

  $("btn-persp").addEventListener("click", () => {
    glide = null;
    state.isometricAligned = false;
    switchCameraImmediate("perspective");
  });

  $("btn-ortho").addEventListener("click", () => {
    glide = null;
    switchCameraImmediate("orthographic");
  });

  const toggleTrace = () => {
    if (!state.tracing && state.drawProgress >= 0.999) {
      state.drawProgress = 0.005;
      rebuildGeometry(false);
    }
    state.tracing = !state.tracing;
    syncUIState();
  };

  $("btn-trace").addEventListener("click", toggleTrace);

  $("slider-stroke").addEventListener("input", (e) => {
    state.tracing = false;
    state.drawProgress = Number(e.target.value) / 1000;
    rebuildGeometry(false);
    syncUIState();
  });

  const setEnvironment = (index) => {
    state.envIndex = index;
    scene.environment = envs[index].texture;
  };

  // Mirror chrome and the other materials each remember their own environment map, so
  // switching materials brings the matching map along. E changes the one in use.
  const envGroup = () => (state.materialKey === "chrome" ? "chrome" : "other");

  const selectMaterial = (key) => {
    state.materialKey = key;
    cubeMesh.material = materials[key];
    lightForMaterial(key);
    setEnvironment(envChoice[envGroup()]);
    syncUIState();
  };

  for (const key of ["indigo", "chrome", "anatomy", "blueprint"]) {
    $(`mat-${key}`).addEventListener("click", () => selectMaterial(key));
  }

  const cycleEnv = () => {
    setEnvironment((state.envIndex + 1) % envs.length);
    envChoice[envGroup()] = state.envIndex;
    syncUIState();
  };
  $("btn-env").addEventListener("click", cycleEnv);

  $("prof-round").addEventListener("click", () => {
    state.profile = "round";
    rebuildGeometry(false);
    syncUIState();
  });
  $("prof-chamfer").addEventListener("click", () => {
    state.profile = "chamfer";
    rebuildGeometry(false);
    syncUIState();
  });

  $("slider-radius").addEventListener("input", (e) => {
    state.tubeRadius = Number(e.target.value);
    rebuildGeometry(false);
    syncUIState();
  });

  $("slider-inset").addEventListener("input", (e) => {
    state.insetRatio = Number(e.target.value);
    rebuildGeometry(true);
    syncUIState();
  });

  const setLightning = (strength) => {
    lightning.setStrength(strength);
    syncUIState();
  };
  const toggleLightning = () => setLightning(lightning.strength.value > 0 ? 0 : DEFAULT_LIGHTNING);
  $("slider-bolt").addEventListener("input", (e) => setLightning(Number(e.target.value)));

  $("btn-reset-geo").addEventListener("click", () => {
    state.tubeRadius = 1 / 6;
    state.insetRatio = 4 / 6;
    state.bendRadius = 1 / 6;
    state.profile = "round";
    state.drawProgress = 1.0;
    state.tracing = false;
    rebuildGeometry(true);
    setLightning(0);
  });

  $("chk-rotate").addEventListener("change", (e) => {
    state.autoRotate = e.target.checked;
    if (state.autoRotate && state.isometricAligned) {
      state.isometricAligned = false;
    }
    syncUIState();
  });

  $("chk-guides").addEventListener("change", (e) => {
    state.showGuides = e.target.checked;
    guidesGroup.visible = state.showGuides;
    syncUIState();
  });

  $("chk-anaglyph").addEventListener("change", (e) => {
    state.anaglyph = e.target.checked;
    syncUIState();
  });

  $("btn-collapse").addEventListener("click", () => {
    const panel = $("control-panel");
    panel.dataset.collapsed = panel.dataset.collapsed === "true" ? "false" : "true";
    syncUIState();
  });

  $("btn-lang").addEventListener("click", () => {
    state.lang = state.lang === "zh" ? "en" : "zh";
    syncUIState();
  });

  // Keyboard shortcuts (homage to Martin Steen's SGI Demo: E, A, R + I, G, Space, 1-4)
  // A control keeps focus after a mouse click. Letters and digits still work as shortcuts
  // there; Space only belongs to the control when it was reached with the keyboard.
  let focusedByPointer = false;
  window.addEventListener("pointerdown", () => (focusedByPointer = true), true);

  window.addEventListener("keydown", (e) => {
    if (e.key === "Tab") focusedByPointer = false;
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    const k = e.key.toLowerCase();
    if (state.show) {
      if (k === "escape" || k === "m") {
        e.preventDefault();
        exitShow();
        return;
      }
      // Space belongs to the show; the other shortcuts return to the cube and act there
      if (/^[ireagl1-4]$/.test(k)) exitShow();
    } else if (k === "m") {
      e.preventDefault();
      startShow();
      return;
    }

    if (k === "i") {
      e.preventDefault();
      snapToIsometricIllusion();
    } else if (k === "r") {
      e.preventDefault();
      toggleTumbling();
    } else if (k === "e") {
      e.preventDefault();
      cycleEnv();
    } else if (k === "a") {
      e.preventDefault();
      state.anaglyph = !state.anaglyph;
      syncUIState();
    } else if (k === "g") {
      e.preventDefault();
      state.showGuides = !state.showGuides;
      guidesGroup.visible = state.showGuides;
      syncUIState();
    } else if (k === "l") {
      e.preventDefault();
      toggleLightning();
    } else if (e.code === "Space") {
      const control = document.activeElement?.closest("button, input");
      if (control && !focusedByPointer) return;
      e.preventDefault();
      control?.blur(); // or the browser also clicks the control when Space is released
      if (state.show) toggleShowPlayback();
      else toggleTrace();
    } else if (["1", "2", "3", "4"].includes(k)) {
      const keys = ["indigo", "chrome", "anatomy", "blueprint"];
      selectMaterial(keys[Number(k) - 1]);
    }
  });

  // Responsive resize
  window.addEventListener("resize", () => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    renderer.setSize(w, h, false);

    perspCamera.aspect = w / h;
    perspCamera.updateProjectionMatrix();

    syncOrthoFrustum(state.viewHeight);
    invalidateAnaglyph();
  });

  reducedMotion.addEventListener("change", (e) => {
    if (!e.matches) return;
    cancelIntro();
    state.autoRotate = false;
    syncUIState();
  });
  touchOnly.addEventListener("change", () => syncUIState());

  syncUIState();

  // 9. Main Animation Loop
  let prevTime = performance.now();

  const easeInOutCubic = (x) =>
    x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;

  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.05, Math.max(0.0001, (now - prevTime) * 0.001));
    prevTime = now;

    if (state.show) {
      renderShow(dt);
      return;
    }

    if (introPending) {
      // dt is capped per frame, so the shader-compile stall on load doesn't eat the hold
      introHeld += dt * 1000;
      if (introHeld >= INTRO_HOLD_MS) {
        introPending = false;
        resumeFree3D();
      }
    }

    // Handle active dolly-zoom camera glide
    if (glide) {
      const rawT = glide.duration > 0 ? (now - glide.t0) / glide.duration : 1;
      const t = Math.min(1, Math.max(0, rawT));
      const k = easeInOutCubic(t);

      const dir = new THREE.Vector3().lerpVectors(glide.startDir, glide.endDir, k).normalize();
      const up = new THREE.Vector3().lerpVectors(glide.startUp, glide.endUp, k).normalize();
      const fov = THREE.MathUtils.lerp(glide.startFov, glide.endFov, k);
      const effH = getResponsiveHeight(state.viewHeight);
      const dist = distanceForFov(effH, fov);

      perspCamera.fov = fov;
      perspCamera.updateProjectionMatrix();
      perspCamera.position.copy(dir).multiplyScalar(dist);
      perspCamera.up.copy(up);
      perspCamera.lookAt(0, 0, 0);

      cubeGroup.quaternion.slerpQuaternions(glide.startCubeQuat, glide.endCubeQuat, k);

      if (t >= 1) {
        const finishOrtho = glide.finishAsOrtho;
        const finalDir = glide.endDir.clone();
        const finalUp = glide.endUp.clone();
        glide = null;

        if (finishOrtho) {
          syncOrthoFrustum(state.viewHeight);
          orthoCamera.position.copy(finalDir).multiplyScalar(14);
          orthoCamera.up.copy(finalUp);
          orthoCamera.lookAt(0, 0, 0);
          activeCamera = orthoCamera;
          controls.object = orthoCamera;
          controls.target.set(0, 0, 0);
          controls.update();
          invalidateAnaglyph();
        } else {
          controls.object = perspCamera;
          controls.target.set(0, 0, 0);
          controls.update();
        }
      }
    } else {
      // Gentle SGI workstation 3-axis tumbling when autoRotate is enabled
      if (state.autoRotate) {
        cubeGroup.rotation.y += dt * 0.46;
        cubeGroup.rotation.x += dt * 0.23;
        cubeGroup.rotation.z += dt * 0.11;
      }
      controls.update();
    }

    if (!reducedMotion.matches) lightning.clock.value += dt;

    // Single-stroke 1->18 growth animation
    if (state.tracing) {
      state.drawProgress += dt * 0.18;
      if (state.drawProgress >= 1.0) {
        state.drawProgress = 1.0;
        state.tracing = false;
        rebuildGeometry(false);
        syncUIState();
      } else {
        rebuildGeometry(false);
      }
    }

    renderScene();
  });

  // Expose minimal debug hooks for automated verification
  window.__sgiCubeApp = {
    state,
    renderer,
    snapToIsometricIllusion,
    resumeFree3D,
    rebuildGeometry,
    lightning,
  };
}
