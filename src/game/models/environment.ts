import * as THREE from 'three';
import {
  ASSET_PATHS,
  PRODUCE_LIST,
  PRODUCE_SLOTS,
  REGISTER_POS,
} from '../config';
import type { AABB, ProduceId } from '../types';
import { createProduceMesh } from './vegetables';

export interface DisplayStandVisual {
  produceId: ProduceId;
  group: THREE.Group;
  itemsGroup: THREE.Group;
  x: number;
  z: number;
  tier: 1 | 2 | 3;
  renderedCount: number;
  highlightRing: THREE.Mesh;
}

export interface StorageCrateVisual {
  produceId: ProduceId;
  group: THREE.Group;
  itemsGroup: THREE.Group;
  x: number;
  z: number;
  tier: 1 | 2 | 3;
  renderedCount: number;
  highlightRing: THREE.Mesh;
}

export interface MarketWorldRefs {
  displayStands: Map<ProduceId, DisplayStandVisual>;
  storageCrates: Map<ProduceId, StorageCrateVisual>;
  tier2Group: THREE.Group;
  tier3Group: THREE.Group;
  decorGroups: THREE.Group[];
  registerRing: THREE.Mesh;
  registerCoinGlow: THREE.Mesh;
  obstacles: AABB[];
  playBounds: AABB;
  updateExpansionVisibility: (stallTier: 1 | 2 | 3, unlockedProduce: ProduceId[], decorLevel: number) => void;
}

function makeAsphaltTexture(maxAniso: number): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Warm sunlit Valparaíso cobblestone/asphalt street
  ctx.fillStyle = '#5f656d';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle cobblestone brick rows
  const rows = 16;
  const cols = 8;
  const rh = 512 / rows;
  const cw = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const shade = 86 + ((r * 37 + col * 53) % 24);
      ctx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 6})`;
      ctx.fillRect(col * cw + offset + 2, r * rh + 2, cw - 4, rh - 4);
    }
  }

  // Fine asphalt speckle
  for (let i = 0; i < 1800; i++) {
    const x = (i * 197) % 512;
    const y = (i * 353) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,248,230,0.06)' : 'rgba(20,24,28,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(10, 8);
  map.anisotropy = maxAniso;

  const bump = new THREE.CanvasTexture(c);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(10, 8);
  return { map, bump };
}

function makeWoodTexture(maxAniso: number, baseHex = '#b87d44', grainHex = '#8d5929'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = grainHex;
  for (let y = 0; y < 256; y += 32) {
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();

    ctx.lineWidth = 1;
    for (let g = 6; g < 28; g += 7) {
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.moveTo(0, y + g);
      ctx.bezierCurveTo(85, y + g + 3, 170, y + g - 3, 256, y + g);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeAwningStripeTexture(maxAniso: number, colorA: string, colorB: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const stripes = 8;
  const sw = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
    ctx.fillRect(i * sw, 0, sw, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = maxAniso;
  return tex;
}

function makeLasLilisSignTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Warm cream wooden signboard with forest green Chilean feria border
  ctx.fillStyle = '#FDF6E7';
  ctx.fillRect(0, 0, 1024, 256);

  ctx.strokeStyle = '#1F5E34';
  ctx.lineWidth = 18;
  ctx.strokeRect(14, 14, 996, 228);

  ctx.strokeStyle = '#E08E2B';
  ctx.lineWidth = 5;
  ctx.setLineDash([14, 10]);
  ctx.strokeRect(32, 32, 960, 192);
  ctx.setLineDash([]);

  // Small decorative produce icons left & right
  ctx.fillStyle = '#DE4B32';
  ctx.beginPath();
  ctx.arc(105, 130, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3E9B42';
  ctx.fillRect(98, 86, 14, 20);

  ctx.fillStyle = '#F07D24';
  ctx.beginPath();
  ctx.moveTo(918, 86);
  ctx.lineTo(946, 174);
  ctx.lineTo(890, 174);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3E9B42';
  ctx.fillRect(910, 70, 16, 20);

  // Main title
  ctx.fillStyle = '#1F5E34';
  ctx.font = '700 108px "Fredoka", "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LAS LILIS', 512, 118);

  ctx.fillStyle = '#B8472A';
  ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('PUESTO DE VERDURAS · FERIA DE VALPARAÍSO', 512, 192);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function makePriceTagTexture(shortName: string, accentHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1F2B23';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 244, 84);

  ctx.fillStyle = '#FDF6E7';
  ctx.font = '700 34px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(shortName.toUpperCase(), 128, 50);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeChalkboardTexture(line1: string, line2: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#243028';
  ctx.fillRect(0, 0, 256, 320);
  ctx.strokeStyle = '#FDF6E7';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, 228, 292);

  ctx.fillStyle = '#F5C43D';
  ctx.font = '700 36px "Fredoka", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(line1, 128, 120);

  ctx.fillStyle = '#FDF6E7';
  ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(line2, 128, 190);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildNeighborStall(
  x: number,
  z: number,
  rotY: number,
  stripeA: string,
  stripeB: string,
  woodMat: THREE.Material,
  maxAniso: number,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  const postMat = new THREE.MeshStandardMaterial({ color: 0x5c4329, roughness: 0.85 });
  const postGeo = new THREE.CylinderGeometry(0.08, 0.09, 3.1, 6);
  for (const [px, pz] of [[-2.6, -1.5], [2.6, -1.5], [-2.6, 1.5], [2.6, 1.5]]) {
    const p = new THREE.Mesh(postGeo, postMat);
    p.position.set(px, 1.55, pz);
    g.add(p);
  }

  const tarpTex = makeAwningStripeTexture(maxAniso, stripeA, stripeB);
  const tarpMat = new THREE.MeshStandardMaterial({
    map: tarpTex,
    color: 0xffffff,
    roughness: 0.82,
    side: THREE.DoubleSide,
  });
  const roof = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.12, 3.5), tarpMat);
  roof.position.set(0, 3.1, 0);
  roof.rotation.x = 0.14;
  g.add(roof);

  const counter = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.9, 1.4), woodMat);
  counter.position.set(0, 0.45, 0.4);
  g.add(counter);

  // Decorative crates on neighbor stall
  const colors = [0xe88b3a, 0x4ca64c, 0xd64838, 0xe8c43a];
  for (let i = 0; i < 4; i++) {
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.36, 0.9),
      new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.72 }),
    );
    crate.position.set(-1.65 + i * 1.1, 1.05, 0.45);
    g.add(crate);
  }
  return g;
}

function buildValparaisoHillside(): THREE.Group {
  const g = new THREE.Group();

  // Terraced green hillside rising gently behind the colorful houses so the blue Pacific sky shines above
  const hillMat1 = new THREE.MeshStandardMaterial({ color: 0x5c8747, roughness: 0.94 });
  const hillMat2 = new THREE.MeshStandardMaterial({ color: 0x4b743c, roughness: 0.94 });

  const lowerTerrace = new THREE.Mesh(new THREE.BoxGeometry(110, 4.0, 12), hillMat1);
  lowerTerrace.position.set(0, 1.2, -16.5);
  g.add(lowerTerrace);

  const upperTerrace = new THREE.Mesh(new THREE.BoxGeometry(110, 7.2, 16), hillMat2);
  upperTerrace.position.set(0, 2.8, -26.5);
  g.add(upperTerrace);

  // Colorful Valparaíso houses stepped up the cerro, clearly visible above the feria!
  const housePalette = [
    0x2968ad, // cobalt blue
    0xd45134, // terracotta red
    0xe6ac2e, // saffron yellow
    0x2f917a, // coastal mint
    0xc44970, // bougainvillea rose
    0xdf762d, // warm orange
    0x516fae, // cerro periwinkle
  ];
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x5c3c2e, roughness: 0.86 });
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0xfbf2dc,
    roughness: 0.3,
    emissive: 0x45351a,
    emissiveIntensity: 0.25,
  });

  for (let row = 0; row < 2; row++) {
    for (let i = -5; i <= 5; i++) {
      const hx = i * 5.8 + (row % 2) * 2.7;
      const hz = -13.5 - row * 7.2;
      const baseY = row === 0 ? 1.8 : 5.2;
      const w = 3.8 + ((Math.abs(i * 7) % 3) * 0.65);
      const h = 3.6 + ((Math.abs(i * 5 + row * 2) % 3) * 1.1);
      const d = 3.4;
      const color = housePalette[Math.abs(i * 3 + row * 5) % housePalette.length];

      const house = new THREE.Group();
      house.position.set(hx, baseY, hz);

      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color, roughness: 0.82 }),
      );
      wall.position.y = h / 2;
      house.add(wall);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.78, 1.5, 4), roofMat);
      roof.position.y = h + 0.75;
      roof.rotation.y = Math.PI / 4;
      house.add(roof);

      for (const wx of [-w * 0.24, w * 0.24]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.85, 0.14), windowMat);
        win.position.set(wx, h * 0.62, d / 2 + 0.04);
        house.add(win);
      }

      g.add(house);
    }
  }

  // Coastal cypress & green trees framing the feria
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x634329, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x357534, roughness: 0.85 });
  const treeCoords: Array<[number, number, number]> = [
    [-20, 0, -9.5], [-15, 0.8, -11.2], [15, 0.8, -11.2], [20, 0, -9.5],
    [-25, 0, 12], [25, 0, 12], [-9.5, 2.2, -12.2], [9.5, 2.2, -12.2],
  ];
  for (const [tx, ty, tz] of treeCoords) {
    const t = new THREE.Group();
    t.position.set(tx, ty, tz);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 2.0, 6), trunkMat);
    trunk.position.y = 1.0;
    t.add(trunk);
    const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.3, 0), leafMat);
    crown1.position.y = 2.7;
    t.add(crown1);
    const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), leafMat);
    crown2.position.set(0.45, 3.5, 0.2);
    t.add(crown2);
    g.add(t);
  }

  return g;
}

export function createMarketWorld(
  scene: THREE.Scene,
  maxAniso: number,
): MarketWorldRefs {
  const { map: streetMap, bump: streetBump } = makeAsphaltTexture(maxAniso);
  const woodTex = makeWoodTexture(maxAniso, '#a96f38', '#7d4d21');
  const darkWoodTex = makeWoodTexture(maxAniso, '#7c4d26', '#533115');
  const deckWoodTex = makeWoodTexture(maxAniso, '#c89e6d', '#9e7548');
  deckWoodTex.repeat.set(6, 4);
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0xffffff, roughness: 0.8 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ map: darkWoodTex, color: 0xffffff, roughness: 0.84 });
  const awningTex = makeAwningStripeTexture(maxAniso, '#1F5E34', '#FDF6E7');
  const awningMat = new THREE.MeshStandardMaterial({
    map: awningTex,
    color: 0xffffff,
    roughness: 0.82,
    side: THREE.DoubleSide,
  });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x624024, roughness: 0.86 });

  // 1. Extended Street Ground & Sidewalks (no floating void!)
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(110, 90),
    new THREE.MeshStandardMaterial({
      map: streetMap,
      bumpMap: streetBump,
      bumpScale: 0.04,
      color: 0xffffff,
      roughness: 0.9,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Raised warm timber-deck feria stall floor under Las Lilis (offset by +0.025 on Y to prevent Z-fighting)
  const stallFloorMat = new THREE.MeshStandardMaterial({
    map: deckWoodTex,
    color: 0xffffff,
    roughness: 0.86,
  });
  const mainFloor = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.08, 10.2), stallFloorMat);
  mainFloor.position.set(0, 0.02, -0.9);
  mainFloor.receiveShadow = true;
  scene.add(mainFloor);

  // Warm stone border trim around the stall floor
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.85 });
  const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(15.35, 0.1, 0.18), trimMat);
  frontTrim.position.set(0, 0.04, 4.18);
  scene.add(frontTrim);

  // Sidewalks
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xd9cfb8, roughness: 0.86 });
  const backCurb = new THREE.Mesh(new THREE.BoxGeometry(80, 0.16, 2.2), curbMat);
  backCurb.position.set(0, 0.08, -7.2);
  backCurb.receiveShadow = true;
  scene.add(backCurb);

  const farCurb = new THREE.Mesh(new THREE.BoxGeometry(80, 0.16, 2.4), curbMat);
  farCurb.position.set(0, 0.08, 11.2);
  farCurb.receiveShadow = true;
  scene.add(farCurb);

  // 2. Main Puesto LAS LILIS Structure (Open Isometric Canopy along Back Header so interior is 100% visible!)
  const mainStall = new THREE.Group();
  scene.add(mainStall);

  // Back tall timber posts supporting the iconic LAS LILIS awning & signboard
  const backPostPositions: Array<[number, number]> = [
    [-7.1, -5.6], [-2.5, -5.6], [2.5, -5.6], [7.1, -5.6],
  ];
  for (const [px, pz] of backPostPositions) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.4, 0.24), postMat);
    post.position.set(px, 2.2, pz);
    post.castShadow = true;
    mainStall.add(post);
  }

  // Front low corner marker posts (short so they frame the entrance without blocking camera!)
  for (const px of [-7.1, 7.1]) {
    const fPost = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.45, 0.22), postMat);
    fPost.position.set(px, 0.72, 3.85);
    fPost.castShadow = true;
    mainStall.add(fPost);

    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0x1f5e34, roughness: 0.5 }),
    );
    cap.position.set(px, 1.52, 3.85);
    mainStall.add(cap);
  }

  // Horizontal back beam
  const backBeam = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.24, 0.26), postMat);
  backBeam.position.set(0, 4.25, -5.6);
  mainStall.add(backBeam);

  // Slanted striped feria awning overhanging the back storage wall (Z=-6.1 to Z=-3.4) — iconic look, zero occlusion!
  const mainRoof = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.14, 2.9), awningMat);
  mainRoof.position.set(0, 4.08, -4.75);
  mainRoof.rotation.x = 0.24;
  mainRoof.castShadow = true;
  mainStall.add(mainRoof);

  // Scalloped front valance along the back awning edge
  const valance = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.42, 0.08), awningMat);
  valance.position.set(0, 3.56, -3.38);
  mainStall.add(valance);

  // Back slatted wooden backdrop fence behind storage crates
  const backFence = new THREE.Mesh(new THREE.BoxGeometry(14.4, 1.75, 0.14), darkWoodMat);
  backFence.position.set(0, 0.9, -5.65);
  backFence.castShadow = true;
  backFence.receiveShadow = true;
  mainStall.add(backFence);

  // Prominent LAS LILIS Signboard mounted proudly above the back awning (100% readable in both Title & Gameplay!)
  const signTex = makeLasLilisSignTexture(maxAniso);
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(7.6, 1.65, 0.18),
    [
      darkWoodMat,
      darkWoodMat,
      darkWoodMat,
      darkWoodMat,
      new THREE.MeshStandardMaterial({ map: signTex, color: 0xffffff, roughness: 0.48 }),
      new THREE.MeshStandardMaterial({ map: signTex, color: 0xffffff, roughness: 0.48 }),
    ],
  );
  signBoard.position.set(-0.85, 5.15, -5.35);
  signBoard.castShadow = true;
  mainStall.add(signBoard);

  // Circular Medallion displaying the user's real attached LAS LILIS logo right next to the signboard!
  const medallionGroup = new THREE.Group();
  medallionGroup.position.set(4.55, 5.15, -5.25);
  const medRim = new THREE.Mesh(
    new THREE.CylinderGeometry(1.05, 1.05, 0.16, 24),
    new THREE.MeshStandardMaterial({ color: 0x1f5e34, roughness: 0.55 }),
  );
  medRim.rotation.x = Math.PI / 2;
  medallionGroup.add(medRim);

  const logoMat = new THREE.MeshStandardMaterial({ color: 0xfdf6e7, roughness: 0.4 });
  const logoDisc = new THREE.Mesh(new THREE.CircleGeometry(0.95, 24), logoMat);
  logoDisc.position.z = 0.095;
  medallionGroup.add(logoDisc);
  mainStall.add(medallionGroup);

  // Load the attached Las Lilis emblem onto the 3D stall medallion
  const texLoader = new THREE.TextureLoader();
  texLoader.load(ASSET_PATHS.logo, (loadedTex) => {
    loadedTex.colorSpace = THREE.SRGBColorSpace;
    loadedTex.anisotropy = maxAniso;
    logoMat.map = loadedTex;
    logoMat.color.setHex(0xffffff);
    logoMat.needsUpdate = true;
  });

  // 3. Tier 2 (Left Wing) & Tier 3 (Right Wing) Expansion Structures (open isometric back-canopy style)
  const tier2Group = new THREE.Group();
  scene.add(tier2Group);
  const floor2 = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.08, 10.2), stallFloorMat);
  floor2.position.set(-10.1, 0.02, -0.9);
  floor2.receiveShadow = true;
  tier2Group.add(floor2);
  const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.4, 0.24), postMat);
  p2.position.set(-12.4, 2.2, -5.6);
  tier2Group.add(p2);
  const roof2 = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.14, 2.9), awningMat);
  roof2.position.set(-10.1, 4.08, -4.75);
  roof2.rotation.x = 0.24;
  tier2Group.add(roof2);
  const val2 = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.42, 0.08), awningMat);
  val2.position.set(-10.1, 3.56, -3.38);
  tier2Group.add(val2);
  const fence2 = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.75, 0.14), darkWoodMat);
  fence2.position.set(-10.1, 0.9, -5.65);
  tier2Group.add(fence2);
  tier2Group.visible = false;

  const tier3Group = new THREE.Group();
  scene.add(tier3Group);
  const floor3 = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.08, 10.2), stallFloorMat);
  floor3.position.set(10.1, 0.02, -0.9);
  floor3.receiveShadow = true;
  tier3Group.add(floor3);
  const p3 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.4, 0.24), postMat);
  p3.position.set(12.4, 2.2, -5.6);
  tier3Group.add(p3);
  const roof3 = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.14, 2.9), awningMat);
  roof3.position.set(10.1, 4.08, -4.75);
  roof3.rotation.x = 0.24;
  tier3Group.add(roof3);
  const val3 = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.42, 0.08), awningMat);
  val3.position.set(10.1, 3.56, -3.38);
  tier3Group.add(val3);
  const fence3 = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.75, 0.14), darkWoodMat);
  fence3.position.set(10.1, 0.9, -5.65);
  tier3Group.add(fence3);
  tier3Group.visible = false;

  // 4. Cash Register Counter (Caja Registradora)
  const regGroup = new THREE.Group();
  regGroup.position.set(REGISTER_POS.x, 0, REGISTER_POS.z);
  scene.add(regGroup);

  const counterBody = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.05, 1.25), woodMat);
  counterBody.position.y = 0.525;
  counterBody.castShadow = true;
  counterBody.receiveShadow = true;
  regGroup.add(counterBody);

  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.1, 1.38), darkWoodMat);
  counterTop.position.y = 1.08;
  regGroup.add(counterTop);

  // Cash register machine (multi-part)
  const regBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.26, 0.62),
    new THREE.MeshStandardMaterial({ color: 0x2a6943, roughness: 0.35, metalness: 0.45 }),
  );
  regBase.position.set(0.15, 1.26, 0);
  regGroup.add(regBase);

  const regTop = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.26, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x1e4f32, roughness: 0.4, metalness: 0.35 }),
  );
  regTop.position.set(0.15, 1.48, -0.06);
  regTop.rotation.x = 0.18;
  regGroup.add(regTop);

  const regScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.14, 0.06),
    new THREE.MeshStandardMaterial({
      color: 0x6dff88,
      emissive: 0x2ecc4f,
      emissiveIntensity: 0.7,
      roughness: 0.2,
    }),
  );
  regScreen.position.set(0.15, 1.66, -0.14);
  regGroup.add(regScreen);

  // Paper shopping bags stack on counter
  const bagMat = new THREE.MeshStandardMaterial({ color: 0xcba16b, roughness: 0.88 });
  const bagStack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.24), bagMat);
  bagStack.position.set(-0.56, 1.3, 0.05);
  regGroup.add(bagStack);

  // Operator zone ring behind cash register
  const registerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.68, 0.86, 24),
    new THREE.MeshBasicMaterial({
      color: 0x45d460,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
    }),
  );
  registerRing.rotation.x = -Math.PI / 2;
  registerRing.position.set(REGISTER_POS.x, 0.075, REGISTER_POS.z - 1.35);
  scene.add(registerRing);

  const registerCoinGlow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 0.08, 16),
    new THREE.MeshStandardMaterial({
      color: 0xffcf33,
      emissive: 0xe6a117,
      emissiveIntensity: 0.65,
      metalness: 0.65,
      roughness: 0.25,
    }),
  );
  registerCoinGlow.position.set(REGISTER_POS.x, 2.25, REGISTER_POS.z);
  registerCoinGlow.rotation.z = Math.PI / 2;
  registerCoinGlow.visible = false;
  scene.add(registerCoinGlow);

  // 5. All 19 Display Stands & Back Storage Crates
  const displayStands = new Map<ProduceId, DisplayStandVisual>();
  const storageCrates = new Map<ProduceId, StorageCrateVisual>();
  const ringGeo = new THREE.RingGeometry(0.72, 0.84, 20);
  ringGeo.rotateX(-Math.PI / 2);

  for (const prod of PRODUCE_LIST) {
    const slot = PRODUCE_SLOTS[prod.slotIndex];

    // --- Display Stand (Exhibidor de Madera) ---
    const dGroup = new THREE.Group();
    dGroup.position.set(slot.displayX, 0, slot.displayZ);
    scene.add(dGroup);

    // Table legs & base
    const dBase = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.62, 1.05), darkWoodMat);
    dBase.position.y = 0.31;
    dBase.castShadow = true;
    dBase.receiveShadow = true;
    dGroup.add(dBase);

    // Slanted produce tray
    const tray = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.14, 1.02), woodMat);
    tray.position.set(0, 0.72, 0);
    tray.rotation.x = 0.18;
    dGroup.add(tray);

    // Wooden rim rails
    const frontRail = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.22, 0.08), darkWoodMat);
    frontRail.position.set(0, 0.72, 0.49);
    dGroup.add(frontRail);
    const backRail = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.26, 0.08), darkWoodMat);
    backRail.position.set(0, 0.88, -0.49);
    dGroup.add(backRail);

    // Chalkboard price/name sign facing front
    const tagTex = makePriceTagTexture(prod.shortName, prod.color);
    const tag = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 0.38),
      new THREE.MeshStandardMaterial({ map: tagTex, color: 0xffffff, roughness: 0.55 }),
    );
    tag.position.set(0, 0.4, 0.54);
    dGroup.add(tag);

    const dItemsGroup = new THREE.Group();
    dItemsGroup.position.set(0, 0.79, 0);
    dItemsGroup.rotation.x = 0.16;
    dGroup.add(dItemsGroup);

    const dRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xf7c948, transparent: true, opacity: 0.0, side: THREE.DoubleSide }),
    );
    dRing.position.y = 0.07;
    dGroup.add(dRing);

    displayStands.set(prod.id, {
      produceId: prod.id,
      group: dGroup,
      itemsGroup: dItemsGroup,
      x: slot.displayX,
      z: slot.displayZ,
      tier: slot.tier,
      renderedCount: -1,
      highlightRing: dRing,
    });

    // --- Back Storage Crate (Caja de Almacenamiento) ---
    const cGroup = new THREE.Group();
    cGroup.position.set(slot.crateX, 0, slot.crateZ);
    scene.add(cGroup);

    const crateBox = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.56, 0.94), woodMat);
    crateBox.position.y = 0.28;
    crateBox.castShadow = true;
    crateBox.receiveShadow = true;
    cGroup.add(crateBox);

    const crateTrim = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.12, 0.98),
      new THREE.MeshStandardMaterial({ color: prod.color, roughness: 0.65 }),
    );
    crateTrim.position.y = 0.52;
    cGroup.add(crateTrim);

    const cItemsGroup = new THREE.Group();
    cItemsGroup.position.set(0, 0.56, 0);
    cGroup.add(cItemsGroup);

    const cRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0x4be36d, transparent: true, opacity: 0.0, side: THREE.DoubleSide }),
    );
    cRing.position.y = 0.07;
    cGroup.add(cRing);

    storageCrates.set(prod.id, {
      produceId: prod.id,
      group: cGroup,
      itemsGroup: cItemsGroup,
      x: slot.crateX,
      z: slot.crateZ,
      tier: slot.tier,
      renderedCount: -1,
      highlightRing: cRing,
    });
  }

  // 6. Unlockable Valparaíso Decorations (3 Levels)
  const decorGroups: THREE.Group[] = [];

  // Decor Level 1: Colorful triangular feria bunting flags (Guirnaldas)
  const decor1 = new THREE.Group();
  const flagColors = [0xd94832, 0xf2c226, 0x2c82c9, 0x3ea849, 0xe87b2c];
  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    const fx = -7.0 + t * 14.0;
    const sag = Math.sin(t * Math.PI) * 0.45;
    const flag = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.42, 3),
      new THREE.MeshStandardMaterial({ color: flagColors[i % flagColors.length], roughness: 0.6 }),
    );
    flag.position.set(fx, 3.25 - sag, -3.32);
    flag.rotation.x = Math.PI;
    decor1.add(flag);
  }
  decor1.visible = false;
  scene.add(decor1);
  decorGroups.push(decor1);

  // Decor Level 2: Hand-lettered A-frame chalkboard signs at stall entrance
  const decor2 = new THREE.Group();
  const signPositions: Array<[number, number, string, string]> = [
    [-6.6, 4.1, '¡OFERTA!', 'Paltas Frescas'],
    [6.6, 4.1, 'LAS LILIS', 'Todo Fresquito'],
  ];
  for (const [sx, sz, l1, l2] of signPositions) {
    const board = new THREE.Group();
    board.position.set(sx, 0, sz);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.25, 0.12), darkWoodMat);
    frame.position.y = 0.65;
    frame.rotation.x = -0.14;
    board.add(frame);
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(0.84, 1.12),
      new THREE.MeshStandardMaterial({ map: makeChalkboardTexture(l1, l2), color: 0xffffff, roughness: 0.65 }),
    );
    face.position.set(0, 0.65, 0.08);
    face.rotation.x = -0.14;
    board.add(face);
    decor2.add(board);
  }
  decor2.visible = false;
  scene.add(decor2);
  decorGroups.push(decor2);

  // Decor Level 3: Terracotta flower pots & warm hanging feria lanterns
  const decor3 = new THREE.Group();
  const potMat = new THREE.MeshStandardMaterial({ color: 0xc25836, roughness: 0.8 });
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x3b8e41, roughness: 0.8 });
  const bloomMat = new THREE.MeshStandardMaterial({ color: 0xf7cf3b, roughness: 0.5 });
  for (const px of [-7.6, 7.6]) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.25, 0.48, 10), potMat);
    pot.position.set(px, 0.24, 3.8);
    decor3.add(pot);
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), bushMat);
    bush.position.set(px, 0.68, 3.8);
    decor3.add(bush);
    for (let b = 0; b < 3; b++) {
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), bloomMat);
      fl.position.set(px + (b - 1) * 0.18, 0.92, 3.92);
      decor3.add(fl);
    }
  }
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffe99e,
    emissive: 0xffb938,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  for (let i = -3; i <= 3; i++) {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), bulbMat);
    bulb.position.set(i * 2.1, 3.35, -3.3);
    decor3.add(bulb);
  }
  decor3.visible = false;
  scene.add(decor3);
  decorGroups.push(decor3);

  // 7. Neighboring Feria Libre Stalls & Valparaíso Hillside Houses
  scene.add(buildNeighborStall(-16.5, -1.5, 0, '#2772b8', '#f8f2e2', woodMat, maxAniso));
  scene.add(buildNeighborStall(16.5, -1.5, 0, '#d95436', '#fdf2d6', woodMat, maxAniso));
  scene.add(buildNeighborStall(-12, 13.8, Math.PI, '#e89b2c', '#fdf6e7', woodMat, maxAniso));
  scene.add(buildNeighborStall(0, 13.8, Math.PI, '#2c938a', '#f7f3e8', woodMat, maxAniso));
  scene.add(buildNeighborStall(12, 13.8, Math.PI, '#c9435c', '#fdf6e7', woodMat, maxAniso));
  scene.add(buildValparaisoHillside());

  // Dynamic obstacles & bounds array updated when stall expands
  const obstacles: AABB[] = [];
  const playBounds: AABB = { minX: -7.2, maxX: 7.2, minZ: -5.2, maxZ: 6.2 };

  function updateExpansionVisibility(
    stallTier: 1 | 2 | 3,
    unlockedProduce: ProduceId[],
    decorLevel: number,
  ) {
    tier2Group.visible = stallTier >= 2;
    tier3Group.visible = stallTier >= 3;
    decorGroups.forEach((dg, idx) => {
      dg.visible = decorLevel > idx;
    });

    playBounds.minX = stallTier >= 2 ? -12.1 : -7.2;
    playBounds.maxX = stallTier >= 3 ? 12.1 : 7.2;

    obstacles.length = 0;
    // Cash register collision box
    obstacles.push({
      minX: REGISTER_POS.x - 1.0,
      maxX: REGISTER_POS.x + 1.0,
      minZ: REGISTER_POS.z - 0.7,
      maxZ: REGISTER_POS.z + 0.7,
    });

    const unlockedSet = new Set(unlockedProduce);
    for (const prod of PRODUCE_LIST) {
      const d = displayStands.get(prod.id)!;
      const c = storageCrates.get(prod.id)!;
      const isVisible = unlockedSet.has(prod.id) && prod.requiredTier <= stallTier;
      d.group.visible = isVisible;
      c.group.visible = isVisible;

      if (isVisible) {
        obstacles.push({
          minX: d.x - 0.68,
          maxX: d.x + 0.68,
          minZ: d.z - 0.54,
          maxZ: d.z + 0.54,
        });
        obstacles.push({
          minX: c.x - 0.54,
          maxX: c.x + 0.54,
          minZ: c.z - 0.48,
          maxZ: c.z + 0.48,
        });
      }
    }
  }

  return {
    displayStands,
    storageCrates,
    tier2Group,
    tier3Group,
    decorGroups,
    registerRing,
    registerCoinGlow,
    obstacles,
    playBounds,
    updateExpansionVisibility,
  };
}

export function syncProduceVisualStack(
  itemsGroup: THREE.Group,
  produceId: ProduceId,
  count: number,
  maxVisualItems = 12,
) {
  const target = Math.min(maxVisualItems, Math.max(0, Math.round(count)));
  while (itemsGroup.children.length > target) {
    const last = itemsGroup.children[itemsGroup.children.length - 1];
    itemsGroup.remove(last);
  }
  while (itemsGroup.children.length < target) {
    const idx = itemsGroup.children.length;
    const mesh = createProduceMesh(produceId, 1.0);
    const layer = Math.floor(idx / 6);
    const slotInLayer = idx % 6;
    const col = slotInLayer % 3;
    const row = Math.floor(slotInLayer / 3);
    mesh.position.set(
      (col - 1) * 0.36 + (layer * 0.04),
      layer * 0.22,
      (row - 0.5) * 0.34,
    );
    mesh.rotation.y = (idx * 1.1) % (Math.PI * 2);
    itemsGroup.add(mesh);
  }
}
