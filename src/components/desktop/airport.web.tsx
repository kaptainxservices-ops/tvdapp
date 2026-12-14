/**
 * The live airport behind the desktop dashboard.
 *
 * Hybrid on purpose: the airfield itself (grass, asphalt, concrete, paint, signs) is one
 * still image painted once into a canvas; buildings, vehicles and every aircraft are real
 * 3D models lit by the same dusk light, so they cast shadows onto that image.
 * Each aircraft is one deal: parked = waiting, taxiing = in progress, on the runway = late
 * stage or just completed.
 */
import React, { useEffect, useRef } from 'react';
import { View } from 'react-native';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

import { airportBus, TONE, type AirportProps, type Flight, type Highlight, type Insets, type Side } from './airport-types';

// ───────────────────────── layout (1 unit ≈ 5 m) ─────────────────────────
const TX0 = -170, TZ0 = -130, TW = 340, TH = 200; // area painted into the ground image
const S = 12; // pixels per unit in that image
const RUNWAY = { z: 40, w: 10, x0: -168, x1: 168 };
const TAXI = { z: 24, w: 7, x0: -128, x1: 130 };
const SALES = { x0: -104, x1: -15, z0: -27, z1: 14 };
const PURCH = { x0: -8, x1: 100, z0: -29, z1: 14 };
const ROAD_Z = -32;
const STAND_A = 0.62; // parked noses swing ~35° east of north
const NOSE = new THREE.Vector2(Math.sin(STAND_A), -Math.cos(STAND_A));
const SALES_STANDS = Array.from({ length: 7 }, (_, i) => new THREE.Vector2(-90 + i * 11.6, -8));
const PURCH_STANDS = Array.from({ length: 8 }, (_, i) => new THREE.Vector2(6 + i * 11.6, -10));
const SALES_LOOP: [number, number][] = [[-96, 7], [-58, 7], [-22, 7], [-11, 15], [-22, 24], [-58, 24], [-96, 24], [-106, 15]];
const PURCH_LOOP: [number, number][] = [[2, 7], [46, 7], [90, 7], [101, 15], [90, 24], [46, 24], [2, 24], [-7, 15]];
const PLANE_K = 1.35; // aircraft drawn a little larger than life so they read at dashboard size
const GEAR_Y = 0.86 * PLANE_K; // fuselage centre height when the wheels are on the ground

const GRASS = '#1C271F';
const ASPHALT = '#2A2F35';
const CONCRETE = '#4C535B';
const PAINT_W = 'rgba(228,233,238,0.86)';
const PAINT_Y = 'rgba(214,176,74,0.9)';
const FONT_UI = "Inter_500Medium, Inter, -apple-system, 'Segoe UI', system-ui, sans-serif";
const FONT_UI_R = "Inter_400Regular, Inter, -apple-system, 'Segoe UI', system-ui, sans-serif";

// deterministic noise so the airfield looks the same on every visit
function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

function loopCurve(pts: [number, number][]) {
  return new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
}

// ───────────────────────── the still image ─────────────────────────
function paintGround(): HTMLCanvasElement {
  const r = rng(7);
  const c = document.createElement('canvas');
  c.width = TW * S; c.height = TH * S;
  const g = c.getContext('2d')!;
  const world = () => g.setTransform(S, 0, 0, S, -TX0 * S, -TZ0 * S);
  world();

  // grass with soft mottling and faint mowing bands
  g.fillStyle = GRASS; g.fillRect(TX0, TZ0, TW, TH);
  for (let i = 0; i < 320; i++) {
    const x = TX0 + r() * TW, z = TZ0 + r() * TH, rad = 5 + r() * 24;
    const gr = g.createRadialGradient(x, z, 0, x, z, rad);
    gr.addColorStop(0, r() > 0.5 ? 'rgba(74,96,66,0.20)' : 'rgba(6,12,8,0.30)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - rad, z - rad, rad * 2, rad * 2);
  }
  for (let z = RUNWAY.z - 22; z < RUNWAY.z + 30; z += 6) { g.fillStyle = 'rgba(90,110,80,0.06)'; g.fillRect(TX0, z, TW, 3); }

  // asphalt: runway, parallel taxiway, deal taxi loops, exits, service road
  const band = (pts: [number, number][], w: number, colour: string, closed = false) => {
    g.strokeStyle = colour; g.lineWidth = w; g.lineJoin = 'round'; g.lineCap = 'round';
    g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); if (closed) g.closePath(); g.stroke();
  };
  const curvePts = (pts: [number, number][]) => loopCurve(pts).getSpacedPoints(160).map((v) => [v.x, v.z] as [number, number]);
  g.fillStyle = '#30353B'; g.fillRect(RUNWAY.x0, RUNWAY.z - RUNWAY.w / 2 - 1.4, RUNWAY.x1 - RUNWAY.x0, RUNWAY.w + 2.8); // shoulders
  g.fillStyle = ASPHALT; g.fillRect(RUNWAY.x0, RUNWAY.z - RUNWAY.w / 2, RUNWAY.x1 - RUNWAY.x0, RUNWAY.w);
  g.fillRect(TAXI.x0, TAXI.z - TAXI.w / 2, TAXI.x1 - TAXI.x0, TAXI.w);
  const exits: [number, number][][] = [[[-124, TAXI.z], [-124, RUNWAY.z]], [[126, TAXI.z], [126, RUNWAY.z]], [[-62, RUNWAY.z], [-42, TAXI.z]], [[22, RUNWAY.z], [42, TAXI.z]]];
  exits.forEach((e) => band(e, 6, ASPHALT));
  band(curvePts(SALES_LOOP), 6, ASPHALT, true);
  band(curvePts(PURCH_LOOP), 6, ASPHALT, true);
  g.fillStyle = '#2E3339'; g.fillRect(-114, ROAD_Z - 1.9, 230, 3.8);
  band([[-114, ROAD_Z], [-122, ROAD_Z + 6], [-124, TAXI.z - 4]], 3.6, '#2E3339');

  // concrete aprons with slab joints and stains
  const apron = (a: typeof SALES) => {
    g.fillStyle = CONCRETE; g.fillRect(a.x0, a.z0, a.x1 - a.x0, a.z1 - a.z0);
    g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 0.07;
    for (let x = a.x0; x <= a.x1; x += 3.6) { g.beginPath(); g.moveTo(x, a.z0); g.lineTo(x, a.z1); g.stroke(); }
    for (let z = a.z0; z <= a.z1; z += 3.6) { g.beginPath(); g.moveTo(a.x0, z); g.lineTo(a.x1, z); g.stroke(); }
    for (let i = 0; i < 70; i++) {
      const x = a.x0 + r() * (a.x1 - a.x0), z = a.z0 + r() * (a.z1 - a.z0), rad = 0.8 + r() * 3.5;
      const gr = g.createRadialGradient(x, z, 0, x, z, rad);
      gr.addColorStop(0, r() > 0.35 ? 'rgba(20,22,26,0.22)' : 'rgba(255,255,255,0.06)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - rad, z - rad, rad * 2, rad * 2);
    }
    g.strokeStyle = PAINT_Y; g.lineWidth = 0.16; g.strokeRect(a.x0 + 0.4, a.z0 + 0.4, a.x1 - a.x0 - 0.8, a.z1 - a.z0 - 0.8);
  };
  apron(SALES); apron(PURCH);
  // building pads
  g.fillStyle = '#3E454D'; g.fillRect(-106, -58, 94, 22); g.fillRect(-2, -62, 98, 26);

  // runway paint
  g.fillStyle = PAINT_W;
  const rz = RUNWAY.z, half = RUNWAY.w / 2;
  g.fillRect(RUNWAY.x0 + 1, rz - half + 0.35, RUNWAY.x1 - RUNWAY.x0 - 2, 0.24);
  g.fillRect(RUNWAY.x0 + 1, rz + half - 0.59, RUNWAY.x1 - RUNWAY.x0 - 2, 0.24);
  for (let x = RUNWAY.x0 + 24; x < RUNWAY.x1 - 26; x += 8.5) g.fillRect(x, rz - 0.16, 4.6, 0.32);
  for (const [x0, dir] of [[RUNWAY.x0 + 1.5, 1], [RUNWAY.x1 - 1.5, -1]] as const) {
    for (let k = 0; k < 8; k++) {
      const zz = rz - half + 0.9 + k * 0.52 + (k >= 4 ? 1.3 : 0);
      g.fillRect(dir > 0 ? x0 : x0 - 7, zz, 7, 0.3);
    }
    // aiming point and touchdown bars
    const ax = dir > 0 ? x0 + 34 : x0 - 42;
    g.fillRect(ax, rz - 2.9, 8, 1.1); g.fillRect(ax, rz + 1.8, 8, 1.1);
    for (const off of [18, 50, 62]) { const bx = dir > 0 ? x0 + off : x0 - off - 4; g.fillRect(bx, rz - 2.6, 4, 0.45); g.fillRect(bx, rz + 2.15, 4, 0.45); }
    g.save(); g.translate(dir > 0 ? x0 + 12 : x0 - 12, rz); g.rotate(dir > 0 ? Math.PI / 2 : -Math.PI / 2);
    g.font = "bold 4.2px 'Arial Narrow', 'Helvetica Neue', Arial, sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(dir > 0 ? '09' : '27', 0, 0); g.restore();
  }
  // tyre marks in the touchdown zone
  for (let i = 0; i < 140; i++) {
    const x = RUNWAY.x0 + 26 + r() * 46, z = rz + (r() > 0.5 ? 1 : -1) * (0.8 + r() * 1.2), len = 3 + r() * 9;
    g.fillStyle = `rgba(8,9,11,${0.05 + r() * 0.08})`; g.fillRect(x, z, len, 0.14 + r() * 0.12);
  }

  // taxiway paint: centre lines, double edge lines, holding points
  const line = (pts: [number, number][], w: number, colour: string, closed = false, dash?: number[]) => {
    g.strokeStyle = colour; g.lineWidth = w; g.lineJoin = 'round'; g.lineCap = 'butt'; g.setLineDash(dash ?? []);
    g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); if (closed) g.closePath(); g.stroke(); g.setLineDash([]);
  };
  line([[TAXI.x0, TAXI.z], [TAXI.x1, TAXI.z]], 0.22, PAINT_Y);
  for (const e of [-1, 1]) { line([[TAXI.x0, TAXI.z + e * 3.1], [TAXI.x1, TAXI.z + e * 3.1]], 0.1, PAINT_Y); line([[TAXI.x0, TAXI.z + e * 3.35], [TAXI.x1, TAXI.z + e * 3.35]], 0.1, PAINT_Y); }
  exits.forEach((e) => line(e, 0.22, PAINT_Y));
  line(curvePts(SALES_LOOP), 0.22, PAINT_Y, true);
  line(curvePts(PURCH_LOOP), 0.22, PAINT_Y, true);
  for (const e of exits) {
    const [[ax, az], [bx, bz]] = e; const t = (RUNWAY.z - 8 - az) / (bz - az); const hx = ax + (bx - ax) * t;
    for (let k = 0; k < 4; k++) line([[hx - 3, RUNWAY.z - 8 - k * 0.45], [hx + 3, RUNWAY.z - 8 - k * 0.45]], 0.14, PAINT_Y, false, k < 2 ? [] : [0.6, 0.4]);
  }
  line([[-114, ROAD_Z], [116, ROAD_Z]], 0.12, 'rgba(230,234,238,0.55)', false, [1.6, 1.4]);

  // stands: lead-in lines, stop bars, safety lines, numbers
  const stand = (c: THREE.Vector2, label: string) => {
    const back = c.clone().addScaledVector(NOSE, -18.5), stop = c.clone().addScaledVector(NOSE, 4.3);
    line([[back.x, back.y], [stop.x, stop.y]], 0.2, PAINT_Y);
    const side = new THREE.Vector2(-NOSE.y, NOSE.x);
    const a = stop.clone().addScaledVector(side, 0.9), b = stop.clone().addScaledVector(side, -0.9);
    line([[a.x, a.y], [b.x, b.y]], 0.32, PAINT_W);
    for (const s of [-5.6, 5.6]) {
      const p0 = c.clone().addScaledVector(side, s).addScaledVector(NOSE, -5), p1 = c.clone().addScaledVector(side, s).addScaledVector(NOSE, 5.5);
      line([[p0.x, p0.y], [p1.x, p1.y]], 0.1, 'rgba(225,90,80,0.55)', false, [0.8, 0.6]);
    }
    const n = c.clone().addScaledVector(NOSE, 6.2);
    g.save(); g.translate(n.x, n.y); g.rotate(STAND_A);
    g.font = "bold 1.5px 'Arial Narrow', 'Helvetica Neue', Arial, sans-serif"; g.fillStyle = PAINT_W; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(label, 0, 0); g.restore();
  };
  SALES_STANDS.forEach((c, i) => stand(c, `S${i + 1}`));
  PURCH_STANDS.forEach((c, i) => stand(c, `P${i + 1}`));

  // painted names
  const sign = (text: string, x: number, z: number, size: number, box = false) => {
    g.save(); g.translate(x, z);
    g.font = `bold ${size}px 'Arial Narrow', 'Helvetica Neue', Arial, sans-serif`; g.textBaseline = 'middle';
    const w = g.measureText(text).width;
    if (box) { g.strokeStyle = PAINT_W; g.lineWidth = 0.14; g.strokeRect(-0.8, -size * 0.85, w + 1.6, size * 1.7); }
    g.fillStyle = PAINT_W; g.fillText(text, 0, 0); g.restore();
  };
  sign('SALES TERMINAL', SALES.x0 + 3, SALES.z1 - 3.2, 2.2, true);
  sign('PURCHASE TERMINAL', PURCH.x1 - 33, PURCH.z1 - 3.2, 2.2, true);
  sign('SALES TAXIWAY', -74, TAXI.z - 1.7, 1.6);
  sign('PURCHASE TAXIWAY', 30, TAXI.z - 1.7, 1.6);
  sign('RWY 09 – 27', -8, RUNWAY.z - 6.8, 1.5);

  // fine grain over everything so nothing reads as flat vector paint
  g.setTransform(1, 0, 0, 1, 0, 0);
  const n = document.createElement('canvas'); n.width = n.height = 256;
  const nx = n.getContext('2d')!; const img = nx.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) { const v = 128 + (r() - 0.5) * 120; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
  nx.putImageData(img, 0, 0);
  g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.28;
  g.fillStyle = g.createPattern(n, 'repeat')!; g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  return c;
}

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!; const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,0.85)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function windowsTexture(w: number, h: number, seed: number, warm = true) {
  const r = rng(seed);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#121A24'; g.fillRect(0, 0, w, h);
  const cols = Math.floor(w / 10), rows = Math.max(2, Math.floor(h / 22));
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const lit = r();
    g.fillStyle = lit > 0.42 ? (warm && r() > 0.3 ? `rgba(255,${200 + r() * 30},${140 + r() * 40},${0.55 + r() * 0.45})` : `rgba(190,220,255,${0.4 + r() * 0.4})`) : 'rgba(40,55,70,0.8)';
    g.fillRect(x * 10 + 2, y * (h / rows) + 4, 6, h / rows - 8);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ───────────────────────── aircraft ─────────────────────────
interface Livery { body: string; belly: string; stripe: string; tail: string }
const LIVERIES: Record<Side, Livery[]> = {
  sales: [
    { body: '#F3F6F9', belly: '#1E4C86', stripe: '#43ABE2', tail: '#1E4C86' },
    { body: '#EEF3F7', belly: '#9CC6E6', stripe: '#59C1E6', tail: '#3E9ED6' },
    { body: '#203A5E', belly: '#152A45', stripe: '#7FD3EA', tail: '#7FD3EA' },
    { body: '#F6F7F8', belly: '#2C3E57', stripe: '#8FB6DA', tail: '#2C3E57' },
  ],
  purchase: [
    { body: '#F2F1ED', belly: '#7E6948', stripe: '#D3B07A', tail: '#B08C52' },
    { body: '#D6DADF', belly: '#555F6B', stripe: '#C9A46A', tail: '#394350' },
    { body: '#F4F3F0', belly: '#3A4553', stripe: '#E1C48F', tail: '#C9A46A' },
  ],
};

function liveryTexture(l: Livery) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 1024;
  const g = c.getContext('2d')!;
  // x = around the body (0 belly → .25 side → .5 roof → .75 other side), y = along it (top row = nose)
  g.fillStyle = l.body; g.fillRect(0, 0, 256, 1024);
  const around = (u0: number, u1: number, v0 = 0, v1 = 1) => g.fillRect(u0 * 256, (1 - v1) * 1024, (u1 - u0) * 256, (v1 - v0) * 1024);
  g.fillStyle = l.belly; around(0, 0.17); around(0.83, 1);
  g.fillStyle = l.stripe; around(0.19, 0.205, 0.08, 0.97); around(0.795, 0.81, 0.08, 0.97);
  g.fillStyle = l.tail; around(0.3, 0.7, 0, 0.1);
  g.fillStyle = '#18212C';
  for (const u of [0.3, 0.7]) for (let v = 0.2; v < 0.85; v += 0.0105) {
    if (Math.abs(v - 0.31) < 0.012 || Math.abs(v - 0.64) < 0.012) continue;
    g.fillRect(u * 256 - 2.5, (1 - v) * 1024 - 2, 5, 4);
  }
  for (const u of [0.36, 0.64]) g.fillRect(u * 256 - 9, (1 - 0.958) * 1024 - 6, 18, 12); // cockpit
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

class Fleet {
  geo: Record<string, THREE.BufferGeometry> = {};
  wing = new THREE.MeshStandardMaterial({ color: '#C7CDD5', metalness: 0.55, roughness: 0.34 });
  dark = new THREE.MeshStandardMaterial({ color: '#232A32', metalness: 0.3, roughness: 0.55 });
  nacelle = new THREE.MeshStandardMaterial({ color: '#D9DEE3', metalness: 0.5, roughness: 0.3 });
  pick = new THREE.MeshBasicMaterial({ visible: false });
  ring = new THREE.MeshBasicMaterial({ color: '#7FD3EA', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  liveries = new Map<string, { body: THREE.MeshStandardMaterial; tail: THREE.MeshStandardMaterial }>();

  constructor() {
    const L = 7.6;
    const prof: [number, number][] = [[0.001, 0], [0.05, 0.12], [0.12, 0.38], [0.2, 0.75], [0.27, 1.15], [0.33, 1.65], [0.37, 2.15], [0.38, 2.7], [0.38, 5.9], [0.37, 6.3], [0.34, 6.7], [0.29, 7.0], [0.22, 7.26], [0.13, 7.46], [0.001, 7.6]];
    const fus = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 28);
    fus.rotateX(Math.PI / 2); fus.translate(0, 0, -L / 2);
    const pos = fus.attributes.position, uv = fus.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const t = (pos.getZ(i) + L / 2) / L;
      if (t < 0.32) pos.setY(i, pos.getY(i) + (0.32 - t) * 1.05); // upswept tail
      uv.setY(i, t);
    }
    fus.computeVertexNormals();
    this.geo.fus = fus;

    const flat = (pts: [number, number][], thick: number) => {
      const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
      const gg = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false });
      gg.rotateX(Math.PI / 2); gg.translate(0, thick / 2, 0); return gg;
    };
    const wingR = flat([[0.2, 1.0], [3.75, -1.2], [3.75, -1.68], [0.2, -0.78]], 0.09); wingR.rotateZ(0.085);
    const wingL = flat([[-0.2, 1.0], [-0.2, -0.78], [-3.75, -1.68], [-3.75, -1.2]], 0.09); wingL.rotateZ(-0.085);
    const stabR = flat([[0.1, -2.55], [1.5, -3.3], [1.5, -3.66], [0.1, -3.36]], 0.06);
    const stabL = flat([[-0.1, -2.55], [-0.1, -3.36], [-1.5, -3.66], [-1.5, -3.3]], 0.06);
    this.geo.wingR = wingR; this.geo.wingL = wingL; this.geo.stabR = stabR; this.geo.stabL = stabL;
    const finSh = new THREE.Shape([new THREE.Vector2(-2.25, 0.25), new THREE.Vector2(-3.2, 2.1), new THREE.Vector2(-3.68, 2.1), new THREE.Vector2(-3.78, 0.25)]);
    const fin = new THREE.ExtrudeGeometry(finSh, { depth: 0.08, bevelEnabled: false });
    fin.rotateY(-Math.PI / 2); fin.translate(0.04, 0, 0);
    this.geo.fin = fin;
    const eng = new THREE.CylinderGeometry(0.22, 0.17, 1.25, 20); eng.rotateX(Math.PI / 2); this.geo.eng = eng;
    this.geo.inlet = new THREE.CircleGeometry(0.18, 20);
    this.geo.pylon = new THREE.BoxGeometry(0.07, 0.24, 0.85);
    this.geo.wheelN = new THREE.BoxGeometry(0.1, 0.46, 0.16);
    this.geo.wheelM = new THREE.BoxGeometry(0.2, 0.46, 0.3);
    this.geo.wlet = new THREE.BoxGeometry(0.05, 0.55, 0.42);
    const ring = new THREE.RingGeometry(4.7, 5.05, 64); ring.rotateX(-Math.PI / 2); this.geo.ring = ring;
    this.geo.pick = new THREE.BoxGeometry(7.6, 2.4, 7.8);
  }

  livery(l: Livery) {
    const key = l.body + l.tail;
    let m = this.liveries.get(key);
    if (!m) {
      m = {
        body: new THREE.MeshStandardMaterial({ map: liveryTexture(l), metalness: 0.28, roughness: 0.36 }),
        tail: new THREE.MeshStandardMaterial({ color: l.tail, metalness: 0.3, roughness: 0.42 }),
      };
      this.liveries.set(key, m);
    }
    return m;
  }

  build(l: Livery) {
    const m = this.livery(l), G = this.geo;
    const root = new THREE.Group();
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
      const mesh = new THREE.Mesh(geo, mat); mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; root.add(mesh); return mesh;
    };
    add(G.fus, m.body);
    add(G.wingR, this.wing, 0, -0.2, 0); add(G.wingL, this.wing, 0, -0.2, 0);
    add(G.stabR, this.wing, 0, 0.26, 0); add(G.stabL, this.wing, 0, 0.26, 0);
    add(G.fin, m.tail);
    add(G.wlet, m.tail, 3.77, 0.17, -1.5); add(G.wlet, m.tail, -3.77, 0.17, -1.5);
    for (const sx of [1.35, -1.35]) {
      add(G.eng, this.nacelle, sx, -0.43, 0.62);
      add(G.inlet, this.dark, sx, -0.43, 1.26).castShadow = false;
      add(G.pylon, this.wing, sx, -0.25, 0.4);
    }
    add(G.wheelN, this.dark, 0, -0.62, 2.9); add(G.wheelM, this.dark, 0.6, -0.62, -0.15); add(G.wheelM, this.dark, -0.6, -0.62, -0.15);
    const ring = new THREE.Mesh(G.ring, this.ring); ring.position.y = -GEAR_Y / PLANE_K + 0.05; ring.visible = false; ring.renderOrder = 2; root.add(ring);
    const pick = new THREE.Mesh(G.pick, this.pick); root.add(pick);
    root.scale.setScalar(PLANE_K);
    return { root, ring, pick };
  }

  dispose() {
    Object.values(this.geo).forEach((g) => g.dispose());
    this.liveries.forEach((m) => { m.body.map?.dispose(); m.body.dispose(); m.tail.dispose(); });
    [this.wing, this.dark, this.nacelle, this.pick, this.ring].forEach((m) => m.dispose());
  }
}

// ───────────────────────── labels ─────────────────────────
interface Tag { el: HTMLDivElement; detail: HTMLDivElement; shown: boolean; rich: boolean }
const div = (css: string) => { const d = document.createElement('div'); d.style.cssText = css; return d; };
function makeTag(layer: HTMLDivElement, f: Flight): Tag {
  const tone = TONE[f.tone];
  const el = div('position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;pointer-events:none;opacity:0;transition:opacity .28s ease;will-change:transform');
  const box = div('padding:5px 9px 6px;border-radius:8px;background:rgba(12,19,28,0.8);border:1px solid rgba(255,255,255,0.14);box-shadow:0 8px 22px rgba(0,0,0,0.35);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);text-align:center;white-space:nowrap');
  const ref = div(`font:500 10.5px/13px ${FONT_UI};letter-spacing:.06em;color:#F1F5F9`); ref.textContent = f.ref;
  const state = div(`font:500 9px/12px ${FONT_UI};letter-spacing:.09em;color:${tone}`); state.textContent = f.label;
  const detail = div(`font:400 10.5px/14px ${FONT_UI_R};color:#B4C2D1;margin-top:3px;display:none;text-align:left`);
  const a = document.createElement('div'); a.textContent = f.title; a.style.color = '#E8EEF5';
  const b = document.createElement('div'); b.textContent = f.detail;
  detail.append(a, b);
  if (f.next) { const c = document.createElement('div'); c.textContent = `Next: ${f.next}`; c.style.color = tone; detail.append(c); }
  box.append(ref, state, detail);
  const stem = div('width:1px;height:16px;background:linear-gradient(rgba(255,255,255,.6),rgba(255,255,255,.08))');
  const dot = div(`width:5px;height:5px;border-radius:3px;background:${tone};box-shadow:0 0 10px ${tone}`);
  el.append(box, stem, dot);
  layer.append(el);
  return { el, detail, shown: false, rich: false };
}

// ───────────────────────── the engine ─────────────────────────
type Mode = 'stand' | 'taxi' | 'runway';
interface Plane {
  f: Flight; mode: Mode; root: THREE.Group; ring: THREE.Mesh; pick: THREE.Mesh; tag: Tag;
  loop?: { curve: THREE.CatmullRomCurve3; len: number; at: number };
  lights: THREE.Sprite[];
  extras: THREE.Object3D[];
}
interface Runway { kind: 'dep' | 'arr'; plane: Plane; t: number }

class Engine {
  host: HTMLDivElement;
  canvas: HTMLCanvasElement;
  layer: HTMLDivElement;
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(33, 1, 1, 2000);
  clock = new THREE.Clock();
  fleet = new Fleet();
  glow = glowTexture();
  owned: { dispose: () => void }[] = [];
  planes: Plane[] = [];
  runway: Runway | null = null;
  runwayQueue: { dep: Flight[]; arr: Flight[]; i: number; wait: number } = { dep: [], arr: [], i: 0, wait: 1.5 };
  drivers: { obj: THREE.Object3D; speed: number; z: number }[] = [];
  beacon = [0, 1].map(() => new THREE.SpriteMaterial({ map: this.glow, color: '#FF4A3D', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  strobe = new THREE.SpriteMaterial({ map: this.glow, color: '#FFFFFF', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  navR = new THREE.SpriteMaterial({ map: this.glow, color: '#FF5245', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.9 });
  navG = new THREE.SpriteMaterial({ map: this.glow, color: '#43F08A', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.9 });
  landing = new THREE.SpriteMaterial({ map: this.glow, color: '#FFF4DC', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  hovered: Plane | null = null;
  highlight: Highlight = null;
  ray = new THREE.Raycaster();
  pointer = new THREE.Vector2(9, 9);
  pointerDirty = false;
  parallax = new THREE.Vector2();
  parallaxTo = new THREE.Vector2();
  insets: Insets = { left: 0, right: 0, top: 0, bottom: 0 };
  size = { w: 1, h: 1 };
  raf = 0;
  active = true;
  sleepAt = 0;
  onOpen: (id: string) => void = () => {};
  /** Where the camera hovers: distance, the point it looks at, heading and tilt. */
  cam = { r: 150, x: -8, z: 4, yaw: -0.42, pitch: 0.6 };
  ro: ResizeObserver;
  private tmp = new THREE.Vector3();

  constructor(host: HTMLDivElement) {
    this.host = host;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.canvas = this.renderer.domElement;
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;transition:opacity 1.2s ease, filter .7s ease, transform .9s cubic-bezier(.2,.7,.2,1);transform-origin:50% 45%';
    this.layer = div('position:absolute;inset:0;pointer-events:none;overflow:hidden;opacity:0;transition:opacity .6s ease .5s');
    host.append(this.canvas, this.layer);

    this.buildWorld();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();

    this.canvas.addEventListener('pointermove', this.onMove);
    this.canvas.addEventListener('pointerleave', this.onLeave);
    this.canvas.addEventListener('click', this.onClick);
    window.addEventListener('pointermove', this.onParallax);
    document.addEventListener('visibilitychange', this.onVisibility);
    airportBus.highlight = (h) => { this.highlight = h; this.wake(); };
    if (__DEV__) (window as unknown as { __airport?: Engine }).__airport = this;
    this.wake();
  }

  // ── static world ──
  buildWorld() {
    const { scene } = this;
    const fog = new THREE.Color('#2F3B49');
    scene.background = fog;
    scene.fog = new THREE.FogExp2(fog, 0.0024);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env; scene.environmentIntensity = 0.22;
    pmrem.dispose(); this.owned.push(env);

    scene.add(new THREE.HemisphereLight('#B3C6DA', '#18201B', 0.55));
    const sun = new THREE.DirectionalLight('#E6EDF6', 2.5);
    sun.position.set(-70, 130, 55); sun.target.position.set(0, 0, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    Object.assign(sun.shadow.camera, { left: -185, right: 185, top: 130, bottom: -130, near: 10, far: 420 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.radius = 3;
    scene.add(sun, sun.target);

    // the still image
    const tex = new THREE.CanvasTexture(paintGround());
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const groundMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.94, metalness: 0 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(TW, TH), groundMat);
    ground.rotation.x = -Math.PI / 2; ground.position.set(TX0 + TW / 2, 0, TZ0 + TH / 2); ground.receiveShadow = true;
    const far = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.MeshStandardMaterial({ color: GRASS, roughness: 1 }));
    far.rotation.x = -Math.PI / 2; far.position.y = -0.4;
    scene.add(ground, far);
    this.owned.push(tex, groundMat, ground.geometry, far.geometry, far.material as THREE.Material);

    this.buildBuildings();
    this.buildLights();
    this.buildScenery();
    this.buildTraffic();
  }

  box(w: number, h: number, d: number, mat: THREE.Material | THREE.Material[], x: number, y: number, z: number, shadow = true) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; this.scene.add(m); this.owned.push(m.geometry); return m;
  }

  buildBuildings() {
    const concrete = new THREE.MeshStandardMaterial({ color: '#4A5561', roughness: 0.85, metalness: 0.05 });
    const roof = new THREE.MeshStandardMaterial({ color: '#5E6975', roughness: 0.7, metalness: 0.2 });
    const glassTex = windowsTexture(1024, 96, 11);
    const glass = new THREE.MeshStandardMaterial({ color: '#2A3A4C', map: glassTex, emissive: '#FFFFFF', emissiveMap: glassTex, emissiveIntensity: 0.9, roughness: 0.15, metalness: 0.6 });
    this.owned.push(concrete, roof, glassTex, glass);

    // sales terminal: long glass hall with a stepped roof and finger piers
    const faces = [concrete, concrete, roof, concrete, glass, concrete];
    this.box(86, 6, 13, faces, -58, 3, -46);
    this.box(88, 0.7, 15, roof, -58, 6.3, -46);
    this.box(30, 2.2, 9, roof, -76, 7.6, -47);
    this.box(22, 1.6, 8, roof, -40, 7.3, -48);
    for (let i = 0; i < 9; i++) this.box(1.6, 1, 1.6, concrete, -96 + i * 9.6, 7.2, -50);
    for (const x of [-88, -64, -40]) this.box(2.4, 3, 8, faces, x, 1.5, -36);

    // purchase terminal: three cargo hangars with barrel roofs and lit doors
    const doorTex = windowsTexture(512, 64, 23, false);
    const door = new THREE.MeshStandardMaterial({ color: '#3A4350', map: doorTex, emissive: '#FFFFFF', emissiveMap: doorTex, emissiveIntensity: 0.55, roughness: 0.6, metalness: 0.3 });
    const shed = new THREE.MeshStandardMaterial({ color: '#56616D', roughness: 0.6, metalness: 0.35 });
    this.owned.push(doorTex, door, shed);
    for (const x of [16, 47, 78]) {
      this.box(28, 7, 16, [shed, shed, shed, shed, door, shed], x, 3.5, -48);
      const vault = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 28, 32, 1, false, -Math.PI / 2, Math.PI), shed);
      vault.rotation.z = Math.PI / 2; vault.scale.set(1, 1, 0.42); vault.position.set(x, 7, -48); vault.castShadow = vault.receiveShadow = true;
      this.scene.add(vault); this.owned.push(vault.geometry);
    }

    // control tower
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.7, 17, 20), concrete);
    tower.position.set(-8, 8.5, -60); tower.castShadow = true; this.scene.add(tower); this.owned.push(tower.geometry);
    const cabMat = new THREE.MeshStandardMaterial({ color: '#2B4458', emissive: '#7FC4DC', emissiveIntensity: 0.55, roughness: 0.1, metalness: 0.7 });
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 2.1, 2.6, 10), cabMat); cab.position.set(-8, 18.2, -60); cab.castShadow = true;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.5, 10), roof); cap.position.set(-8, 19.7, -60);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4, 6), concrete); mast.position.set(-8, 22, -60);
    this.scene.add(cab, cap, mast); this.owned.push(cabMat, cab.geometry, cap.geometry, mast.geometry);
    const tb = new THREE.Sprite(this.beacon[0]); tb.position.set(-8, 24.1, -60); tb.scale.setScalar(2.2); this.scene.add(tb);

    // flood-light masts over the aprons, each with a warm pool on the ground
    const poolTex = glowTexture();
    const pool = new THREE.MeshBasicMaterial({ map: poolTex, color: '#FFCF94', transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false });
    const lamp = new THREE.SpriteMaterial({ map: this.glow, color: '#FFE2B5', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    const poolGeo = new THREE.PlaneGeometry(34, 34); poolGeo.rotateX(-Math.PI / 2);
    const poleGeo = new THREE.CylinderGeometry(0.12, 0.16, 12, 6);
    this.owned.push(poolTex, pool, lamp, poolGeo, poleGeo);
    for (const x of [-100, -78, -56, -34, -16, -4, 20, 44, 68, 92]) {
      const z = x < -10 ? SALES.z0 - 1 : PURCH.z0 - 1;
      const pole = new THREE.Mesh(poleGeo, concrete); pole.position.set(x, 6, z); pole.castShadow = true;
      const s = new THREE.Sprite(lamp); s.position.set(x, 12.2, z); s.scale.setScalar(3.4);
      const p = new THREE.Mesh(poolGeo, pool); p.position.set(x, 0.04, z + 9);
      this.scene.add(pole, s, p);
    }
  }

  points(list: number[], colour: string, size: number) {
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
    const mat = new THREE.PointsMaterial({ map: this.glow, color: colour, size, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    const p = new THREE.Points(geo, mat); this.scene.add(p); this.owned.push(geo, mat); return p;
  }

  buildLights() {
    const edge: number[] = [], green: number[] = [], red: number[] = [], approach: number[] = [], blue: number[] = [], centre: number[] = [];
    for (let x = RUNWAY.x0 + 2; x <= RUNWAY.x1 - 2; x += 6) { edge.push(x, 0.25, RUNWAY.z - RUNWAY.w / 2 - 0.5, x, 0.25, RUNWAY.z + RUNWAY.w / 2 + 0.5); }
    for (let z = -RUNWAY.w / 2; z <= RUNWAY.w / 2; z += 1.1) { green.push(RUNWAY.x0 + 0.6, 0.25, RUNWAY.z + z); red.push(RUNWAY.x1 - 0.6, 0.25, RUNWAY.z + z); }
    for (let x = RUNWAY.x0 - 4; x > RUNWAY.x0 - 90; x -= 4) { approach.push(x, 0.4, RUNWAY.z); if ((RUNWAY.x0 - x) % 20 < 4) for (const z of [-4, -2.5, 2.5, 4]) approach.push(x, 0.4, RUNWAY.z + z); }
    for (let x = TAXI.x0; x <= TAXI.x1; x += 5) blue.push(x, 0.2, TAXI.z - TAXI.w / 2 - 0.4, x, 0.2, TAXI.z + TAXI.w / 2 + 0.4);
    for (let x = TAXI.x0; x <= TAXI.x1; x += 3.2) centre.push(x, 0.15, TAXI.z);
    for (const pts of [SALES_LOOP, PURCH_LOOP]) {
      const c = loopCurve(pts); const n = Math.round(c.getLength() / 4);
      for (let i = 0; i < n; i++) {
        const p = c.getPointAt(i / n), t = c.getTangentAt(i / n);
        if (Math.abs(p.z - TAXI.z) < 2) continue;
        blue.push(p.x - t.z * 3.4, 0.2, p.z + t.x * 3.4, p.x + t.z * 3.4, 0.2, p.z - t.x * 3.4);
      }
    }
    this.points(edge, '#FFF0D2', 1.5);
    this.points(green, '#46F28C', 1.6);
    this.points(red, '#FF4B3E', 1.6);
    this.points(approach, '#FFFFFF', 1.9);
    this.points(blue, '#5E95FF', 1.15);
    this.points(centre, '#55E89A', 0.8);
  }

  buildScenery() {
    const r = rng(31);
    // tree lines around the field
    const treeGeo = new THREE.IcosahedronGeometry(1.5, 1);
    const treeMat = new THREE.MeshStandardMaterial({ color: '#17241C', roughness: 1 });
    const spots: [number, number, number][] = [];
    for (let x = -260; x < 260; x += 2.6) { if (r() > 0.25) spots.push([x, -74 - r() * 10, 1 + r() * 1.3]); if (r() > 0.45) spots.push([x, 60 + r() * 14, 1 + r() * 1.2]); }
    for (let z = -70; z < 60; z += 3) { if (r() > 0.4) spots.push([-182 - r() * 10, z, 1 + r()]); if (r() > 0.4) spots.push([178 + r() * 10, z, 1 + r()]); }
    const trees = new THREE.InstancedMesh(treeGeo, treeMat, spots.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    spots.forEach(([x, z, s], i) => { sc.set(s, s * (1.1 + r() * 0.5), s); m4.compose(this.tmp.set(x, s * 1.2, z), q, sc); trees.setMatrixAt(i, m4); });
    trees.castShadow = true; trees.receiveShadow = true; this.scene.add(trees);
    // a low skyline of distant warehouses with a few lit windows
    const winTex = windowsTexture(256, 128, 5); winTex.wrapS = winTex.wrapT = THREE.RepeatWrapping;
    const bMat = new THREE.MeshStandardMaterial({ color: '#27313C', map: winTex, emissive: '#FFFFFF', emissiveMap: winTex, emissiveIntensity: 0.35, roughness: 0.8 });
    const bGeo = new THREE.BoxGeometry(1, 1, 1);
    const n = 70; const blocks = new THREE.InstancedMesh(bGeo, bMat, n);
    for (let i = 0; i < n; i++) {
      const w = 8 + r() * 16, h = 3 + r() * 12, d = 6 + r() * 12;
      sc.set(w, h, d); m4.compose(this.tmp.set(-300 + r() * 600, h / 2, -95 - r() * 60), q, sc); blocks.setMatrixAt(i, m4);
    }
    blocks.castShadow = true; this.scene.add(blocks);
    // town lights on the horizon
    const city: number[] = [];
    for (let i = 0; i < 900; i++) city.push(-500 + r() * 1000, 0.5 + r() * 2, -170 - r() * 260);
    this.points(city, '#FFD8A4', 1.6);
    this.owned.push(treeGeo, treeMat, winTex, bMat, bGeo);
  }

  vehicle(colour: string, len = 1.6) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.55, len), new THREE.MeshStandardMaterial({ color: colour, roughness: 0.5, metalness: 0.3 }));
    body.position.y = 0.42; body.castShadow = true;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.42, 0.55), new THREE.MeshStandardMaterial({ color: '#1A2430', roughness: 0.2, metalness: 0.6 }));
    cab.position.set(0, 0.85, len / 2 - 0.4);
    g.add(body, cab);
    this.owned.push(body.geometry, body.material as THREE.Material, cab.geometry, cab.material as THREE.Material);
    return g;
  }

  buildTraffic() {
    const cols = ['#E8ECEF', '#F2C14E', '#E8ECEF', '#D8DEE4', '#F2C14E', '#6E7C8A'];
    for (let i = 0; i < 7; i++) {
      const v = this.vehicle(cols[i % cols.length], 1.4 + (i % 3) * 0.5);
      const dir = i % 2 ? 1 : -1;
      const head = new THREE.Sprite(this.landing); head.scale.setScalar(1.3); head.position.set(0, 0.6, 1.2); v.add(head);
      v.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      v.position.set(-110 + i * 33, 0, ROAD_Z + (dir > 0 ? 0.95 : -0.95));
      this.scene.add(v);
      this.drivers.push({ obj: v, speed: dir * (4 + (i % 3) * 1.6), z: v.position.z });
    }
  }

  // ── aircraft ──
  makePlane(f: Flight, mode: Mode): Plane {
    const lv = LIVERIES[f.side]; const l = lv[hash(f.id) % lv.length];
    const { root, ring, pick } = this.fleet.build(l);
    pick.userData.id = f.id;
    const lights: THREE.Sprite[] = [];
    const sprite = (mat: THREE.SpriteMaterial, x: number, y: number, z: number, s: number) => { const sp = new THREE.Sprite(mat); sp.position.set(x, y, z); sp.scale.setScalar(s); root.add(sp); lights.push(sp); return sp; };
    sprite(this.navR, 3.8, -0.05, -1.45, 0.9); sprite(this.navG, -3.8, -0.05, -1.45, 0.9);
    if (mode !== 'stand' || f.state === 'gate') sprite(this.beacon[hash(f.ref) % 2], 0, 0.46, 0.2, 1.4);
    if (mode === 'runway') { sprite(this.strobe, 3.85, -0.05, -1.55, 1.6); sprite(this.strobe, -3.85, -0.05, -1.55, 1.6); sprite(this.landing, 0, -0.35, 3.9, 3.2); }
    this.scene.add(root);
    return { f, mode, root, ring, pick, tag: makeTag(this.layer, f), lights, extras: [] };
  }

  dropPlane(p: Plane) {
    this.scene.remove(p.root); p.extras.forEach((e) => this.scene.remove(e)); p.tag.el.remove();
    if (this.hovered === p) this.setHover(null);
  }

  setFlights(flights: Flight[]) {
    this.planes.forEach((p) => this.dropPlane(p)); this.planes = [];
    if (this.runway) { this.dropPlane(this.runway.plane); this.runway = null; }

    const dep = flights.filter((f) => f.state === 'depart');
    const landed = flights.filter((f) => f.state === 'landed');
    const arr = landed.slice(0, 2);
    this.runwayQueue = { dep, arr, i: 0, wait: 1.2 };

    // parked: waiting deals first, then the most recent completions, one stand each
    for (const side of ['sales', 'purchase'] as Side[]) {
      // fill from the middle of the field outwards, so waiting deals take the most visible stands
      const stands = side === 'sales' ? [...SALES_STANDS].reverse() : PURCH_STANDS;
      const parked = [...flights.filter((f) => f.side === side && f.state === 'gate'), ...landed.slice(2).filter((f) => f.side === side)].slice(0, stands.length);
      parked.forEach((f, i) => {
        const p = this.makePlane(f, 'stand'); const c = stands[i];
        p.root.position.set(c.x, GEAR_Y, c.y); p.root.rotation.y = Math.atan2(NOSE.x, NOSE.y);
        this.addGroundCrew(p, c, hash(f.id));
        this.planes.push(p);
      });
      const taxiing = flights.filter((f) => f.side === side && f.state === 'taxi');
      const curve = loopCurve(side === 'sales' ? SALES_LOOP : PURCH_LOOP); const len = curve.getLength();
      taxiing.forEach((f, i) => {
        const p = this.makePlane(f, 'taxi'); p.loop = { curve, len, at: (i / Math.max(1, taxiing.length) + (hash(f.id) % 100) / 900) % 1 };
        this.planes.push(p);
      });
    }
    this.wake();
  }

  addGroundCrew(p: Plane, c: THREE.Vector2, seed: number) {
    const r = rng(seed);
    const side = new THREE.Vector2(-NOSE.y, NOSE.x);
    const place = (obj: THREE.Object3D, along: number, across: number, turn: number) => {
      const at = c.clone().addScaledVector(NOSE, along).addScaledVector(side, across);
      obj.position.set(at.x, 0, at.y); obj.rotation.y = Math.atan2(NOSE.x, NOSE.y) + turn; this.scene.add(obj); p.extras.push(obj);
    };
    if (r() > 0.25) place(this.vehicle('#F2C14E', 1.2), 6.9, 0, Math.PI); // push-back tug
    if (r() > 0.35) { const train = new THREE.Group(); for (let k = 0; k < 3; k++) { const cart = this.vehicle('#D8DEE4', 0.9); cart.position.z = -k * 1.25; train.add(cart); } place(train, 3.6, 2.4 * (r() > 0.5 ? 1 : -1), Math.PI / 2); }
    if (r() > 0.55) place(this.vehicle('#E8ECEF', 2.4), -3.8, -2.3, 0.25); // catering truck
  }

  // ── interaction ──
  onMove = (e: PointerEvent) => {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.pointerDirty = true; this.wake();
  };
  onLeave = () => { this.pointer.set(9, 9); this.pointerDirty = true; };
  onClick = (e: MouseEvent) => {
    this.onMove(e as PointerEvent); this.pickPlane();
    if (this.hovered && this.active) this.onOpen(this.hovered.f.id);
  };
  onParallax = (e: PointerEvent) => { this.parallaxTo.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1); };
  onVisibility = () => { if (!document.hidden) this.wake(); };

  setHover(p: Plane | null) {
    if (this.hovered === p) return;
    this.hovered = p;
    this.canvas.style.cursor = p ? 'pointer' : 'default';
  }

  pickPlane() {
    if (!this.pointerDirty) return;
    this.pointerDirty = false;
    if (Math.abs(this.pointer.x) > 1) { this.setHover(null); return; }
    this.ray.setFromCamera(this.pointer, this.camera);
    const all = this.runway ? [...this.planes, this.runway.plane] : this.planes;
    const hit = this.ray.intersectObjects(all.map((p) => p.pick), false)[0];
    this.setHover(hit ? all.find((p) => p.pick === hit.object) ?? null : null);
  }

  matches(p: Plane) {
    const h = this.highlight; if (!h) return false;
    const s = p.f.state;
    return h === p.f.side || (h === 'gate' && s === 'gate') || (h === 'active' && (s === 'taxi' || s === 'depart')) || (h === 'landed' && s === 'landed');
  }

  // ── frame ──
  setActive(on: boolean) {
    this.active = on;
    this.canvas.style.filter = on ? 'none' : 'blur(16px) brightness(0.42) saturate(0.85)';
    this.canvas.style.transform = on ? 'scale(1)' : 'scale(1.05)';
    if (!this.firstFrame) this.layer.style.opacity = on ? '1' : '0';
    if (on) this.wake(); else { this.sleepAt = performance.now() + 900; this.setHover(null); }
  }

  setInsets(i: Insets) { this.insets = i; this.frame(); }

  resize() {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.size = { w, h };
    this.renderer.setSize(w, h, false);
    this.frame();
    this.wake();
  }

  frame() {
    const { w, h } = this.size, i = this.insets;
    this.camera.aspect = w / h;
    // shift the picture so the airfield sits in the middle of the space the panels leave free
    const dx = (i.left - i.right) / 2, dy = (i.top - i.bottom) / 2;
    this.camera.setViewOffset(w, h, -dx * 0.85, -dy * 0.85, w, h);
    this.camera.fov = w / h < 1.5 ? 37 : 33;
    this.camera.updateProjectionMatrix();
  }

  wake() {
    if (this.raf) return;
    this.clock.getDelta();
    this.raf = requestAnimationFrame(this.tick);
  }

  firstFrame = true;
  tick = () => {
    this.raf = 0;
    const dt = Math.min(this.clock.getDelta(), 0.05), t = this.clock.elapsedTime;
    this.update(dt, t);
    this.renderer.render(this.scene, this.camera);
    this.place();
    if (this.firstFrame) {
      // reveal the picture only once it exists, then let the labels follow
      this.firstFrame = false;
      this.canvas.style.opacity = '1'; this.layer.style.opacity = this.active ? '1' : '0';
    }
    const asleep = (!this.active && performance.now() > this.sleepAt) || document.hidden;
    if (!asleep) this.raf = requestAnimationFrame(this.tick);
  };

  update(dt: number, t: number) {
    // camera: slow drift plus a little parallax with the mouse
    this.parallax.lerp(this.parallaxTo, 0.035);
    const c = this.cam;
    const yaw = c.yaw + this.parallax.x * 0.035 + Math.sin(t * 0.045) * 0.02;
    const pitch = c.pitch - this.parallax.y * 0.02;
    const r = c.r, target = this.tmp.set(c.x, 0, c.z);
    this.camera.position.set(target.x + r * Math.cos(pitch) * Math.sin(yaw), r * Math.sin(pitch), target.z + r * Math.cos(pitch) * Math.cos(yaw));
    this.camera.lookAt(target);

    // light rhythms
    const blink = (phase: number) => ((t + phase) % 1.15 < 0.12 ? 1 : 0.06);
    this.beacon[0].opacity = blink(0); this.beacon[1].opacity = blink(0.55);
    this.strobe.opacity = (t % 1.3 < 0.06) || ((t + 0.12) % 1.3 < 0.05) ? 1 : 0;

    for (const d of this.drivers) {
      d.obj.position.x += d.speed * dt;
      if (d.obj.position.x > 116) d.obj.position.x = -114; if (d.obj.position.x < -114) d.obj.position.x = 116;
    }

    for (const p of this.planes) {
      if (p.mode !== 'taxi' || !p.loop) continue;
      p.loop.at = (p.loop.at + (2.6 * dt) / p.loop.len) % 1;
      const pos = p.loop.curve.getPointAt(p.loop.at), tan = p.loop.curve.getTangentAt(p.loop.at);
      p.root.position.set(pos.x, GEAR_Y, pos.z); p.root.rotation.y = Math.atan2(tan.x, tan.z);
    }
    this.updateRunway(dt);
    this.pickPlane();
  }

  updateRunway(dt: number) {
    const q = this.runwayQueue;
    if (!this.runway) {
      q.wait -= dt;
      // alternate a departure (deal in its last stages) with an arrival (deal just completed)
      const wantDep = q.i % 2 === 0;
      const first = wantDep ? q.dep : q.arr, second = wantDep ? q.arr : q.dep;
      const list = first.length ? first : second;
      if (q.wait > 0 || !list.length) return;
      const kind: 'dep' | 'arr' = list === q.dep ? 'dep' : 'arr';
      const f = list[Math.floor(q.i / 2) % list.length];
      q.i++;
      this.runway = { kind, plane: this.makePlane(f, 'runway'), t: 0 };
    }
    const run = this.runway; run.t += dt; const p = run.plane.root; const t = run.t;
    if (run.kind === 'dep') {
      const a = 5.4, x0 = -176, lift = -14;
      let x = x0 + 0.5 * a * t * t, y = GEAR_Y, pitch = 0;
      const tl = Math.sqrt((2 * (lift - x0)) / a);
      if (t > tl) { const v = a * tl; x = lift + v * (t - tl); const k = x - lift; y = GEAR_Y + 0.0032 * k * k; pitch = Math.min(0.24, Math.atan(0.0064 * k)); }
      p.position.set(x, y, RUNWAY.z); p.rotation.set(-pitch, Math.PI / 2, 0, 'YXZ');
      if (x > 260) this.endRunway();
    } else {
      const td = -128, vA = 34, dec = 2.3, vEnd = 12; let x: number, y = GEAR_Y, pitch = -0.05;
      const tA = (td - -360) / vA;
      if (t < tA) { x = -360 + vA * t; y = GEAR_Y + (td - x) * 0.11; }
      else {
        const tt = t - tA, tStop = (vA - vEnd) / dec;
        x = tt < tStop ? td + vA * tt - 0.5 * dec * tt * tt : td + vA * tStop - 0.5 * dec * tStop * tStop + vEnd * (tt - tStop);
        pitch = tt < 1.2 ? -0.05 * (1 - tt / 1.2) : 0;
      }
      p.position.set(x, y, RUNWAY.z); p.rotation.set(pitch, Math.PI / 2, 0, 'YXZ');
      if (x > 200) this.endRunway();
    }
  }

  endRunway() {
    if (!this.runway) return;
    this.dropPlane(this.runway.plane); this.runway = null; this.runwayQueue.wait = 3.5;
  }

  /** Moves every label onto its aircraft. */
  place() {
    const { w, h } = this.size;
    const all = this.runway ? [...this.planes, this.runway.plane] : this.planes;
    for (const p of all) {
      const hov = this.hovered === p, hl = this.matches(p);
      p.ring.visible = hov || hl;
      const base = p.mode !== 'stand' || p.f.state === 'gate';
      const show = this.active && (hov || hl || (base && !this.highlight));
      if (show) {
        this.tmp.copy(p.root.position); this.tmp.y += 2; this.tmp.project(this.camera);
        const x = (this.tmp.x * 0.5 + 0.5) * w, y = (-this.tmp.y * 0.5 + 0.5) * h;
        const vis = this.tmp.z < 1 && x > -80 && x < w + 80 && y > -40 && y < h + 80;
        p.tag.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-100%)`;
        p.tag.el.style.zIndex = hov ? '5' : '1';
        if (p.tag.shown !== vis) { p.tag.el.style.opacity = vis ? '1' : '0'; p.tag.shown = vis; }
      } else if (p.tag.shown) { p.tag.el.style.opacity = '0'; p.tag.shown = false; }
      if (p.tag.rich !== hov) { p.tag.detail.style.display = hov ? 'block' : 'none'; p.tag.rich = hov; }
    }
  }

  dispose() {
    cancelAnimationFrame(this.raf); this.raf = 0;
    this.ro.disconnect();
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerleave', this.onLeave);
    this.canvas.removeEventListener('click', this.onClick);
    window.removeEventListener('pointermove', this.onParallax);
    document.removeEventListener('visibilitychange', this.onVisibility);
    if (airportBus.highlight) airportBus.highlight = undefined;
    this.planes.forEach((p) => this.dropPlane(p));
    this.owned.forEach((o) => o.dispose());
    this.fleet.dispose(); this.glow.dispose();
    [...this.beacon, this.strobe, this.navR, this.navG, this.landing].forEach((m) => m.dispose());
    this.renderer.dispose();
    this.canvas.remove(); this.layer.remove();
  }
}

export function AirportScene({ flights, active, insets, onOpen }: AirportProps) {
  const host = useRef<React.ComponentRef<typeof View>>(null);
  const engine = useRef<Engine | null>(null);
  const key = flights.map((f) => `${f.id}:${f.state}:${f.label}`).join('|');

  useEffect(() => {
    const el = host.current as unknown as HTMLDivElement | null;
    if (!el) return;
    const e = new Engine(el);
    engine.current = e;
    return () => { e.dispose(); engine.current = null; };
  }, []);

  useEffect(() => { engine.current?.setFlights(flights); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (engine.current) engine.current.onOpen = onOpen; }, [onOpen]);
  useEffect(() => { engine.current?.setActive(active); }, [active]);
  useEffect(() => { engine.current?.setInsets(insets); }, [insets.left, insets.right, insets.top, insets.bottom]); // eslint-disable-line react-hooks/exhaustive-deps

  return <View ref={host} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, overflow: 'hidden', backgroundColor: '#1B2530' }} />;
}
