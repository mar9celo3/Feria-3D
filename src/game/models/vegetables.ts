import * as THREE from 'three';
import type { ProduceId } from '../types';

// Shared geometry & material cache so instanced/repeated produce meshes stay lightweight on mobile
const matCache = new Map<string, THREE.MeshStandardMaterial>();
const protoCache = new Map<ProduceId, THREE.Group>();

function getMat(color: number, roughness = 0.65, metalness = 0.04): THREE.MeshStandardMaterial {
  const key = `${color}_${roughness}_${metalness}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    matCache.set(key, m);
  }
  return m;
}

function addPart(
  group: THREE.Group,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos: [number, number, number],
  rot: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1],
) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function buildBellPepper(bodyColor: number): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = getMat(bodyColor, 0.25, 0.05);
  const stemMat = getMat(0x2d7a32, 0.72, 0.02);
  const lobeGeo = new THREE.SphereGeometry(0.11, 8, 7);
  const offsets: Array<[number, number]> = [
    [0.055, 0.055],
    [-0.055, 0.055],
    [0.055, -0.055],
    [-0.055, -0.055],
  ];
  for (const [ox, oz] of offsets) {
    addPart(g, lobeGeo, bodyMat, [ox, 0.13, oz], [0, 0, 0], [0.9, 1.15, 0.9]);
  }
  addPart(g, new THREE.CylinderGeometry(0.025, 0.045, 0.07, 6), stemMat, [0, 0.26, 0], [0.22, 0, 0.1]);
  return g;
}

function buildProducePrototype(id: ProduceId): THREE.Group {
  const g = new THREE.Group();

  switch (id) {
    case 'papa': {
      const skin = getMat(0xc89a5b, 0.85, 0.02);
      const spot = getMat(0x8e6734, 0.9, 0.02);
      addPart(g, new THREE.DodecahedronGeometry(0.14, 1), skin, [0, 0.11, 0], [0.2, 0.4, 0.1], [1.28, 0.85, 0.95]);
      addPart(g, new THREE.SphereGeometry(0.022, 6, 5), spot, [0.08, 0.15, 0.07]);
      addPart(g, new THREE.SphereGeometry(0.02, 6, 5), spot, [-0.09, 0.12, -0.05]);
      addPart(g, new THREE.SphereGeometry(0.018, 6, 5), spot, [0.02, 0.18, -0.06]);
      break;
    }
    case 'zanahoria': {
      const orange = getMat(0xf07a22, 0.58, 0.02);
      const leaf = getMat(0x3a993f, 0.78, 0.02);
      addPart(g, new THREE.ConeGeometry(0.075, 0.34, 8), orange, [0, 0.1, 0], [Math.PI / 2, 0, 0.3]);
      addPart(g, new THREE.ConeGeometry(0.032, 0.12, 5), leaf, [0.05, 0.13, -0.19], [-1.2, 0, 0.3]);
      addPart(g, new THREE.ConeGeometry(0.028, 0.11, 5), leaf, [0.08, 0.1, -0.19], [-1.5, 0.4, -0.2]);
      addPart(g, new THREE.ConeGeometry(0.028, 0.11, 5), leaf, [0.02, 0.11, -0.19], [-1.4, -0.4, 0.6]);
      break;
    }
    case 'limon': {
      const yellow = getMat(0xe5dc27, 0.42, 0.04);
      const leaf = getMat(0x4c9e3e, 0.72, 0.02);
      addPart(g, new THREE.SphereGeometry(0.11, 10, 8), yellow, [0, 0.1, 0], [0, 0, 0], [1.3, 0.92, 0.92]);
      addPart(g, new THREE.ConeGeometry(0.042, 0.06, 7), yellow, [0.14, 0.1, 0], [0, 0, -Math.PI / 2]);
      addPart(g, new THREE.ConeGeometry(0.042, 0.06, 7), yellow, [-0.14, 0.1, 0], [0, 0, Math.PI / 2]);
      addPart(g, new THREE.BoxGeometry(0.09, 0.015, 0.05), leaf, [0.11, 0.18, 0.02], [0.2, 0.4, 0.5]);
      break;
    }
    case 'cebolla': {
      const skin = getMat(0xd68b44, 0.52, 0.04);
      const tip = getMat(0x9a6432, 0.85, 0.02);
      addPart(g, new THREE.SphereGeometry(0.13, 10, 8), skin, [0, 0.12, 0], [0, 0, 0], [1.05, 0.92, 1.05]);
      addPart(g, new THREE.ConeGeometry(0.05, 0.1, 7), skin, [0, 0.24, 0]);
      addPart(g, new THREE.CylinderGeometry(0.012, 0.025, 0.06, 6), tip, [0, 0.3, 0], [0.1, 0, 0.15]);
      addPart(g, new THREE.CylinderGeometry(0.045, 0.03, 0.025, 7), tip, [0, 0.015, 0]);
      break;
    }
    case 'tomate': {
      const red = getMat(0xe23626, 0.22, 0.06);
      const green = getMat(0x2f8737, 0.72, 0.02);
      addPart(g, new THREE.SphereGeometry(0.13, 10, 8), red, [0, 0.12, 0], [0, 0, 0], [1.08, 0.9, 1.08]);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        addPart(g, new THREE.ConeGeometry(0.026, 0.08, 4), green, [Math.cos(a) * 0.035, 0.23, Math.sin(a) * 0.035], [Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1]);
      }
      addPart(g, new THREE.CylinderGeometry(0.012, 0.016, 0.055, 5), green, [0, 0.26, 0]);
      break;
    }
    case 'palta': {
      const darkGreen = getMat(0x295329, 0.62, 0.04);
      const stem = getMat(0x634828, 0.85, 0.02);
      addPart(g, new THREE.SphereGeometry(0.115, 9, 8), darkGreen, [0, 0.11, 0], [0, 0, 0], [0.95, 1.05, 0.95]);
      addPart(g, new THREE.SphereGeometry(0.075, 8, 7), darkGreen, [0, 0.21, 0], [0, 0, 0], [0.92, 1.25, 0.92]);
      addPart(g, new THREE.CylinderGeometry(0.018, 0.022, 0.035, 6), stem, [0, 0.3, 0]);
      break;
    }
    case 'lechuga': {
      const outer = getMat(0x52ad42, 0.76, 0.02);
      const inner = getMat(0x9be06c, 0.72, 0.02);
      addPart(g, new THREE.DodecahedronGeometry(0.12, 0), inner, [0, 0.13, 0]);
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        addPart(
          g,
          new THREE.DodecahedronGeometry(0.085, 0),
          i % 2 === 0 ? outer : inner,
          [Math.cos(a) * 0.09, 0.12 + (i % 2) * 0.02, Math.sin(a) * 0.09],
          [0.3, a, 0.4],
          [1.15, 0.85, 0.55],
        );
      }
      break;
    }
    case 'pimenton_rojo':
      return buildBellPepper(0xda2828);
    case 'pimenton_verde':
      return buildBellPepper(0x2f9339);
    case 'pimenton_amarillo':
      return buildBellPepper(0xf2c226);
    case 'pepino': {
      const green = getMat(0x297830, 0.45, 0.04);
      const stripe = getMat(0x63b55a, 0.55, 0.02);
      addPart(g, new THREE.CapsuleGeometry(0.062, 0.24, 6, 8), green, [0, 0.08, 0], [0, 0.35, Math.PI / 2]);
      addPart(g, new THREE.CylinderGeometry(0.014, 0.018, 0.04, 5), stripe, [-0.18, 0.08, 0.06], [0, 0, Math.PI / 2]);
      addPart(g, new THREE.SphereGeometry(0.025, 5, 5), stripe, [0.16, 0.08, -0.05]);
      break;
    }
    case 'repollo': {
      const paleGreen = getMat(0x7dc768, 0.65, 0.02);
      const leafRib = getMat(0xdcf4c6, 0.7, 0.02);
      addPart(g, new THREE.IcosahedronGeometry(0.155, 1), paleGreen, [0, 0.15, 0]);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + 0.4;
        addPart(
          g,
          new THREE.SphereGeometry(0.11, 7, 6),
          i % 2 === 0 ? paleGreen : leafRib,
          [Math.cos(a) * 0.085, 0.12, Math.sin(a) * 0.085],
          [0, a, 0.3],
          [0.9, 1.05, 0.42],
        );
      }
      break;
    }
    case 'apio': {
      const stalk = getMat(0x7ac04a, 0.62, 0.02);
      const leaf = getMat(0x3f8f37, 0.78, 0.02);
      const base = getMat(0xcde7a0, 0.72, 0.02);
      addPart(g, new THREE.CylinderGeometry(0.075, 0.065, 0.08, 7), base, [0, 0.05, 0.12], [Math.PI / 2, 0, 0]);
      const ribOffsets: Array<[number, number]> = [
        [-0.035, 0.02],
        [0.035, 0.02],
        [0, 0.055],
        [0, -0.01],
      ];
      for (const [rx, ry] of ribOffsets) {
        addPart(g, new THREE.CylinderGeometry(0.026, 0.032, 0.28, 6), stalk, [rx, 0.07 + ry, -0.02], [Math.PI / 2, 0, 0]);
      }
      addPart(g, new THREE.DodecahedronGeometry(0.085, 0), leaf, [0, 0.1, -0.18], [0, 0, 0], [1.2, 0.8, 0.9]);
      break;
    }
    case 'ajo': {
      const cream = getMat(0xf0eadb, 0.62, 0.02);
      const husk = getMat(0xb99d83, 0.85, 0.02);
      const cloves = 5;
      for (let i = 0; i < cloves; i++) {
        const a = (i * Math.PI * 2) / cloves;
        addPart(g, new THREE.SphereGeometry(0.065, 7, 6), cream, [Math.cos(a) * 0.05, 0.085, Math.sin(a) * 0.05], [0, 0, 0], [0.9, 1.15, 0.9]);
      }
      addPart(g, new THREE.ConeGeometry(0.04, 0.1, 6), cream, [0, 0.18, 0]);
      addPart(g, new THREE.CylinderGeometry(0.015, 0.025, 0.06, 5), husk, [0, 0.24, 0]);
      break;
    }
    case 'champinon': {
      const cap = getMat(0xe8dfd0, 0.65, 0.02);
      const gill = getMat(0x8e725c, 0.85, 0.02);
      const stem = getMat(0xf4eee4, 0.72, 0.02);
      addPart(g, new THREE.CylinderGeometry(0.048, 0.058, 0.12, 8), stem, [0, 0.06, 0]);
      addPart(g, new THREE.CylinderGeometry(0.115, 0.06, 0.03, 9), gill, [0, 0.12, 0]);
      addPart(g, new THREE.SphereGeometry(0.125, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.58), cap, [0, 0.12, 0], [0, 0, 0], [1, 0.85, 1]);
      break;
    }
    case 'brocoli': {
      const stalk = getMat(0x7bbf64, 0.72, 0.02);
      const crown = getMat(0x236f32, 0.85, 0.02);
      addPart(g, new THREE.CylinderGeometry(0.055, 0.042, 0.14, 7), stalk, [0, 0.07, 0]);
      const florets: Array<[number, number, number, number]> = [
        [0, 0.2, 0, 0.095],
        [0.08, 0.17, 0.04, 0.072],
        [-0.08, 0.17, 0.04, 0.072],
        [0.04, 0.17, -0.07, 0.072],
        [-0.05, 0.17, -0.06, 0.07],
      ];
      for (const [fx, fy, fz, r] of florets) {
        addPart(g, new THREE.DodecahedronGeometry(r, 0), crown, [fx, fy, fz]);
      }
      break;
    }
    case 'coliflor': {
      const cream = getMat(0xf4f0df, 0.82, 0.02);
      const leaf = getMat(0x4c9e44, 0.72, 0.02);
      const florets: Array<[number, number, number, number]> = [
        [0, 0.17, 0, 0.105],
        [0.08, 0.14, 0.05, 0.075],
        [-0.08, 0.14, 0.05, 0.075],
        [0, 0.14, -0.08, 0.08],
      ];
      for (const [fx, fy, fz, r] of florets) {
        addPart(g, new THREE.DodecahedronGeometry(r, 0), cream, [fx, fy, fz]);
      }
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        addPart(g, new THREE.BoxGeometry(0.11, 0.14, 0.03), leaf, [Math.cos(a) * 0.12, 0.09, Math.sin(a) * 0.12], [0, -a, 0.35]);
      }
      break;
    }
    case 'zapallo_italiano': {
      const dark = getMat(0x21642f, 0.42, 0.04);
      const tip = getMat(0x7ca95c, 0.68, 0.02);
      addPart(g, new THREE.CapsuleGeometry(0.068, 0.24, 6, 8), dark, [0, 0.08, 0], [0, 0.2, Math.PI / 2], [1, 1.05, 0.96]);
      addPart(g, new THREE.CylinderGeometry(0.028, 0.045, 0.06, 6), tip, [-0.18, 0.09, 0.04], [0, 0, Math.PI / 2]);
      break;
    }
    case 'cilantro': {
      const stem = getMat(0x52ad4d, 0.74, 0.02);
      const leaf = getMat(0x238f3d, 0.82, 0.02);
      const tie = getMat(0xd94832, 0.65, 0.02);
      addPart(g, new THREE.CylinderGeometry(0.042, 0.032, 0.18, 7), stem, [0, 0.07, 0.07], [Math.PI / 2, 0, 0]);
      addPart(g, new THREE.TorusGeometry(0.046, 0.01, 5, 10), tie, [0, 0.07, 0.06]);
      const tufts: Array<[number, number, number]> = [
        [0, 0.1, -0.08],
        [0.06, 0.11, -0.11],
        [-0.06, 0.11, -0.11],
        [0, 0.14, -0.13],
      ];
      for (const [tx, ty, tz] of tufts) {
        addPart(g, new THREE.DodecahedronGeometry(0.072, 0), leaf, [tx, ty, tz], [0.4, 0.5, 0.2], [1.1, 0.7, 1.1]);
      }
      break;
    }
  }

  return g;
}

export function createProduceMesh(id: ProduceId, scale = 1): THREE.Group {
  let proto = protoCache.get(id);
  if (!proto) {
    proto = buildProducePrototype(id);
    protoCache.set(id, proto);
  }
  const clone = proto.clone(true);
  if (scale !== 1) {
    clone.scale.setScalar(scale);
  }
  return clone;
}
