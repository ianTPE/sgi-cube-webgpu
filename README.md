# sgi-cube-webgpu

**English** · [繁體中文](README.zh-TW.md)

**Live demo:** <https://iantpe.github.io/sgi-cube-webgpu/>

An interactive, zero-build **Three.js + WebGPU (TSL)** recreation of **Scott Kim's 1982 18-segment single-stroke 3D cube** — the geometric sculpture and optical illusion famous from the golden era of 3D graphics workstations (1982–1999).

---

## Why This Geometry Works

At first glance, the classic emblem looks like a flat 2D optical illusion — a stylized six-petal hexagonal flower fused with a Necker cube. In fact, Scott Kim designed a **valid, non-self-intersecting 3D space curve**:

1. **A Single Closed 18-Segment Loop:** The centerline traces 3 orthogonal segments (a U-turn motif) on each of the cube's 6 faces ($6 \times 3 = 18$ straight segments connected by eighteen $90^\circ$ quarter-torus elbows) and closes back onto itself without knots or intersections.
2. **$D_{3d}$ ($S_6$) Rotoinversion Symmetry & Zero Holonomy:** Two opposite corners of the bounding cube, $(-B, -B, -B)$ and $(+B, +B, +B)$, are left untouched and define the threefold optical axis $\langle 1, 1, 1 \rangle$. Parallel-transporting a Bishop frame around all 18 orthogonal $90^\circ$ turns yields **exact $0^\circ$ holonomy twist**, allowing both round pipes and cube-aligned chamfered square beams to close seamlessly.
3. **Exact Clearance Theorem:** With outer centerline half-extent $B$ and inner inset coordinate $A$ (classic ratio $B : A : r = 6 : 4 : 1$), the minimum distance between non-adjacent centerlines in 3D space is:
   $$d_{\min} = (B - A)\sqrt{2}$$
   For $B = 6, A = 4, r = 1$, $d_{\min} = 2\sqrt{2} \approx 2.828 > 2r = 2.0$, so the pipe never touches itself. In the orthographic projection along $\langle 1, 1, 1 \rangle$, the **side-by-side parallel pipes** keep that same spacing, leaving six crisp negative-space channels of width $2\sqrt{2} - 2 \approx 0.828$ that outline the hexagonal flower petals. Other pipes do overlap in that view: the rear ones pass behind the front ones.

---

## Features

- **WebGPU + TSL (`Three.js Shading Language`)**: Built on `THREE.WebGPURenderer` (`three@0.188.0`) with automatic graceful fallback to WebGL 2 when WebGPU is unavailable.
- **Opens on the Emblem:** Holds the flat $\langle 1, 1, 1 \rangle$ view for about 2 seconds, then turns into the tumbling 3D view. Any input cancels the intro. With "reduce motion" enabled in the system settings, it stays on the flat view and does not tumble.
- **Dolly-Zoom Isometric Illusion Snap (`I`)**: Smoothly collapses perspective foreshortening (`38° → Orthographic`) while slerping the cube upright onto the $\langle 1, 1, 1 \rangle$ diagonal so the tumbling 3D pipe locks into the flat hexagonal flower right before your eyes.
- **Single-Stroke Path Growth (`Space`)**: Animates (at constant speed along the real pipe length) or scrubs the continuous pipe from segment `1 / 18` to `18 / 18` to reveal how one unbroken path traverses all six cube faces.
- **"Ideas in Motion" (`M`)**: A 24-second show after the SGI workstation demo of that name. A lamp lights a page on a desk, a solid emblem breaks through the one printed on it and turns while the lamp circles it, and the desk fades until only the emblem and the words are left. `Space` pauses, `Esc` leaves. With "reduce motion" enabled, it is shown as a series of stills.
- **Lightning (`L`)**: Jagged, branching bolts race along the single stroke, winding around the pipe and lighting the metal under them. Drawn entirely in TSL on the pipe's own surface coordinates, with any material. Off by default; a slider sets the strength. With "reduce motion" enabled, the bolts stand still.
- **4 TSL Node Materials (`1`–`4`)**:
  1. **Indigo² Alloy** — Iridescent violet-teal anodized metallic shader.
  2. **1993 Mirror Chrome** — Pure mirror environment reflection paying homage to classic IRIS GL / OpenGL workstation demos. **The default**, lit by the "Neutral Softbox" environment map. Chrome and the other materials each remember their own map, so switching materials switches the map too.
  3. **6-Face Topology** — Colors each of the 6 three-segment face motifs distinctly with segment boundary ticks.
  4. **IRIS X-Ray Glass** — Double-sided holographic Fresnel shader revealing overlapping front and back tubes.
- **Workstation Demo Homage Controls**: Switchable procedural PMREM environment maps (`E`), Red/Cyan stereo **Anaglyph 3D** post-processing via TSL `AnaglyphPassNode` (`A`), 3-axis workstation tumbling (`R`), and 18-corner skeleton + $\langle 1, 1, 1 \rangle$ axis guides (`G`).
- **Live CAD Parameter Sliders**: Adjust tube radius ($r/B$), inset ratio ($A/B$), and round vs. chamfered-beam cross-sections in real time.

---

## Running Locally & Deploying

No bundler or `npm install` is required (uses standard browser ES Modules + `importmap`, ready for GitHub Pages with `.nojekyll`):

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000/> in Chrome, Edge, Firefox, or Safari.

---

## Keyboard Shortcuts

| Key | Action |
|---|---|
| `I` | Snap to `(1, 1, 1)` Orthographic Isometric Flower Illusion |
| `R` | Toggle 3-axis workstation tumbling (or resume 3D perspective from isometric lock) |
| `Space` | Play / pause single-stroke growth (`Segment 1 → 18`) |
| `M` | Play / leave "Ideas in Motion" (`Space` pauses, `Esc` leaves) |
| `L` | Turn the lightning on / off |
| `E` | Cycle procedural reflection environment maps |
| `A` | Toggle Red/Cyan stereo Anaglyph 3D mode |
| `G` | Toggle bounding ghost cube, 18-corner skeleton, and `(1, 1, 1)` optical axis |
| `1` – `4` | Switch TSL Node Material shader |

---

## References & Trademark Notice

- Geometric inspiration: Scott Kim's 1982 3D Cube design and [Martin Steen's OpenGL SGI Logo Demo](https://www.martin-steen.de/sgi/cube.html).
- "Ideas in Motion" is a new staging of an SGI demo from about 1988, credited to Thant Tessman; the original runs at [sgi-demos](https://sgi-demos.org/sgi-demos/demos/ideas/web/). It follows the original's story, but the models, lighting, camera work and code are made for this page. None of the original source or data is included. The lettering is [Tangerine](https://fontsource.org/fonts/tangerine) by Toshi Omagari (SIL Open Font License), loaded from jsDelivr.
- **Trademark disclaimer:** *SGI and the SGI cube logo are trademarks / historical marks of Silicon Graphics, Inc. / Hewlett Packard Enterprise. This repository is an independent educational computer-graphics and 3D geometry demonstration; all meshes and textures are generated procedurally from mathematical equations.*
- Source code in this repository is released under the [MIT License](LICENSE).
