#!/usr/bin/env node
/**
 * Builds the app map's 3D station, a white box with a black screen on top: apps/mobile/assets/map/station.glb,
 * and the plain box drawn tiny for stations close together: station-tiny.glb.
 *
 *   node apps/mobile/scripts/build-station-box.mjs
 *
 * (The website's box comes from scripts/build-station-models.mjs.)
 * Units are metres in glTF's y-up frame, origin at the centre of the base; the map scales
 * the model with zoom, so only proportions matter here.
 *
 * Colours are emissive only (black base colour), and the map draws the layer at full
 * emissive strength, so the box keeps its colour whatever the map's light. The shading
 * is baked in instead: the top is brightest and the ±x sides darkest, blending around
 * the edges in SHADE_STEPS steps.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), "../assets/map");

const BOX_COLOR = "#FFFFFF";
// Sides as a share of the top: just enough for the three faces to read as a cube.
const SHADE_Z = 0.86;
const SHADE_X = 0.7;

/** sRGB hex → linear RGB, which is what glTF colour factors are in. */
function linearRgb(hex) {
  return [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
}
const SHADE_STEPS = 16;
const BOX = { w: 1, h: 0.92, d: 0.95, r: 0.025 };
const EDGE_SEGMENTS = 6; // smoothness of the rounded edges
/**
 * The station's tablet, on top and facing +z: `z` is its bottom front edge, `lean` the
 * degrees it leans back, `t` its thickness. The grey frame keeps the black screen visible
 * against the dark map.
 */
const TABLET = { w: 0.86, h: 0.62, t: 0.05, z: 0.36, lean: 35, bezel: 0.04 };
const FRAME_COLOR = "#9A9A9F";
const SCREEN_COLOR = "#000000";
const LIFT = 0.004; // how far the screen floats off the frame, so they don't flicker

const add = (a, b) => a.map((v, i) => v + b[i]);
const scale = (a, s) => a.map((v) => v * s);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(...a);
const norm = (a) => scale(a, 1 / len(a));

/**
 * A box with rounded edges and corners: each face is a grid, densest in the edge band,
 * whose points are pulled onto a radius-r rounding around the inner box.
 */
function roundedBox(half, r, segments = EDGE_SEGMENTS) {
  // Grid coordinates along one axis: the edge band split into EDGE_SEGMENTS, then the flat middle.
  const coords = (h) => {
    const band = [];
    for (let k = 0; k <= segments; k++) {
      const a = (k / segments) * (Math.PI / 2);
      band.push(-h + r - r * Math.cos(a));
    }
    return [...band, ...band.slice(0, -1).reverse().map((v) => -v)];
  };
  const tris = []; // [p0, p1, p2] with per-vertex normals
  const faces = [
    { axis: 0, sign: 1 }, { axis: 0, sign: -1 },
    { axis: 1, sign: 1 }, // no bottom: it stands on the ground
    { axis: 2, sign: 1 }, { axis: 2, sign: -1 },
  ];
  for (const { axis, sign } of faces) {
    const [ua, va] = [0, 1, 2].filter((a) => a !== axis);
    const us = coords(half[ua]);
    const vs = coords(half[va]);
    const grid = us.map((u) =>
      vs.map((v) => {
        const p = [0, 0, 0];
        p[axis] = sign * half[axis];
        p[ua] = u;
        p[va] = v;
        const inner = p.map((c, i) => Math.max(-(half[i] - r), Math.min(half[i] - r, c)));
        const d = p.map((c, i) => c - inner[i]);
        let n;
        if (len(d) < 1e-9) {
          n = [0, 0, 0];
          n[axis] = sign;
        } else n = norm(d);
        return { p: add(inner, scale(n, r)), n };
      })
    );
    // Keep triangles wound outward: (u, v) is right-handed for +axis except on the y axis.
    const flip = (sign < 0) !== (axis === 1);
    for (let i = 0; i < us.length - 1; i++) {
      for (let j = 0; j < vs.length - 1; j++) {
        const a = grid[i][j], b = grid[i + 1][j], c = grid[i + 1][j + 1], d = grid[i][j + 1];
        if (flip) tris.push([a, c, b], [a, d, c]);
        else tris.push([a, b, c], [a, c, d]);
      }
    }
  }
  return tris;
}

/**
 * A flat rounded rectangle as a fan of triangles facing along right × up, centred on
 * `center` and `w` × `h` along the two unit vectors.
 */
function roundedRect(center, right, up, w, h, r) {
  const at = (u, v) => add(center, add(scale(right, u), scale(up, v)));
  const outline = [];
  for (let corner = 0; corner < 4; corner++) {
    const cu = (corner === 0 || corner === 3 ? 1 : -1) * (w / 2 - r);
    const cv = (corner < 2 ? 1 : -1) * (h / 2 - r);
    for (let k = 0; k <= 8; k++) {
      const a = ((corner + k / 8) * Math.PI) / 2;
      outline.push(at(cu + r * Math.cos(a), cv + r * Math.sin(a)));
    }
  }
  const n = cross(right, up);
  return outline.map((p, i) => [
    { p: center, n },
    { p, n },
    { p: outline[(i + 1) % outline.length], n },
  ]);
}

/** A solid of width `w` along x, from a convex outline of points at x = 0. */
function prism(outline, w) {
  const side = (x) => outline.map(([, y, z]) => [x, y, z]);
  const [left, right] = [side(-w / 2), side(w / 2)];
  const middle = scale(outline.reduce(add), 1 / outline.length);
  const polygons = [left, right, ...outline.map((_, i) => {
    const j = (i + 1) % outline.length;
    return [left[i], left[j], right[j], right[i]];
  })];
  return polygons.flatMap((points) => {
    const towards = add(points[0], scale(middle, -1));
    let n = norm(cross(add(points[1], scale(points[0], -1)), add(points[2], scale(points[0], -1))));
    // Wound outward, as back faces aren't drawn.
    if (n.reduce((sum, v, i) => sum + v * towards[i], 0) < 0) {
      points = [...points].reverse();
      n = scale(n, -1);
    }
    return points.slice(2).map((p, i) => [points[0], points[i + 1], p].map((q) => ({ p: q, n })));
  });
}

/** Brightness of a face: 1 facing up, SHADE_Z or SHADE_X sideways, blended on the edges in SHADE_STEPS steps. */
function shade(tri) {
  const n = norm(tri.reduce((s, { n }) => add(s, n), [0, 0, 0]));
  const k = 1 - n[2] * n[2] * (1 - SHADE_Z) - n[0] * n[0] * (1 - SHADE_X);
  const step = (1 - SHADE_X) / SHADE_STEPS;
  return 1 - Math.round((1 - k) / step) * step;
}

function paintTablet(paint) {
  // The tablet leans back from its bottom front edge; `at` goes `along` it and `behind` its face.
  const lean = (TABLET.lean * Math.PI) / 180;
  const up = [0, Math.cos(lean), -Math.sin(lean)];
  const out = [0, Math.sin(lean), Math.cos(lean)];
  const at = (along, behind) => add([0, BOX.h, TABLET.z], add(scale(up, along), scale(out, -behind)));
  const { w, h, t, bezel } = TABLET;
  paint(FRAME_COLOR, prism([at(0, 0), at(h, 0), at(h, t), at(0, t)], w));
  paint(FRAME_COLOR, prism([at(0, t), at(h * 0.85, t), [0, BOX.h, -TABLET.z]], w * 0.6));
  const face = add(at(h / 2, 0), scale(out, LIFT));
  paint(SCREEN_COLOR, roundedRect(face, [1, 0, 0], up, w - 2 * bezel, h - 2 * bezel, 0.03), true);
}

function buildGlb({ tablet }) {
  const groups = new Map(); // material name → { color, tris }
  // Adds triangles in one colour, split by how bright each one's direction is.
  const paint = (hex, tris, flat = false) => {
    for (const tri of tris) {
      const k = flat ? 1 : shade(tri);
      const name = `${hex}-${k.toFixed(3)}`;
      if (!groups.has(name)) groups.set(name, { color: linearRgb(hex).map((c) => c * k), tris: [] });
      groups.get(name).tris.push(tri);
    }
  };

  const box = roundedBox([BOX.w / 2, BOX.h / 2, BOX.d / 2], BOX.r);
  paint(BOX_COLOR, box.map((tri) => tri.map(({ p, n }) => ({ p: add(p, [0, BOX.h / 2, 0]), n }))));

  if (tablet) paintTablet(paint);

  const chunks = [];
  const bufferViews = [];
  const accessors = [];
  const primitives = [];
  const materials = [];
  let offset = 0;
  const addView = (typed, target) => {
    const bytes = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    const pad = (4 - (bytes.length % 4)) % 4;
    chunks.push(bytes, Buffer.alloc(pad));
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target });
    offset += bytes.length + pad;
    return bufferViews.length - 1;
  };

  for (const [name, { color, tris }] of groups) {
    // Share vertices between triangles (same position and normal) through an index buffer.
    const seen = new Map();
    const posList = [];
    const nrmList = [];
    const idxList = [];
    for (const tri of tris) {
      for (const { p, n } of tri) {
        const key = [...p, ...n].map((x) => x.toFixed(5)).join(",");
        let i = seen.get(key);
        if (i === undefined) {
          i = posList.length / 3;
          seen.set(key, i);
          posList.push(...p);
          nrmList.push(...n);
        }
        idxList.push(i);
      }
    }
    const pos = new Float32Array(posList);
    const nrm = new Float32Array(nrmList);
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], pos[i + k]);
        max[k] = Math.max(max[k], pos[i + k]);
      }
    }
    const count = pos.length / 3;
    const posAcc = accessors.push({ bufferView: addView(pos, 34962), componentType: 5126, count, type: "VEC3", min, max }) - 1;
    const nrmAcc = accessors.push({ bufferView: addView(nrm, 34962), componentType: 5126, count, type: "VEC3" }) - 1;
    const material = materials.push({
      name,
      // Black base, colour only in emissive: unlit, so the map's light can't tint it.
      pbrMetallicRoughness: { baseColorFactor: [0, 0, 0, 1], metallicFactor: 0, roughnessFactor: 1 },
      emissiveFactor: color,
    }) - 1;
    const idx = new Uint16Array(idxList);
    const idxAcc = accessors.push({ bufferView: addView(idx, 34963), componentType: 5123, count: idx.length, type: "SCALAR" }) - 1;
    primitives.push({ attributes: { POSITION: posAcc, NORMAL: nrmAcc }, indices: idxAcc, material });
  }

  const bin = Buffer.concat(chunks);
  const gltf = {
    asset: { version: "2.0", generator: "cuub build-station-box" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: "station" }],
    meshes: [{ primitives }],
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: bin.length }],
  };

  let json = Buffer.from(JSON.stringify(gltf));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // "glTF"
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8);
  const chunkHeader = (length, type) => {
    const b = Buffer.alloc(8);
    b.writeUInt32LE(length, 0);
    b.writeUInt32LE(type, 4);
    return b;
  };
  return Buffer.concat([header, chunkHeader(json.length, 0x4e4f534a), json, chunkHeader(bin.length, 0x004e4942), bin]);
}

mkdirSync(OUT_DIR, { recursive: true });
for (const [name, tablet] of [["station", true], ["station-tiny", false]]) {
  const file = join(OUT_DIR, `${name}.glb`);
  writeFileSync(file, buildGlb({ tablet }));
  console.log("wrote", file);
}
