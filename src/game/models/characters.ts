import * as THREE from 'three';
import { CUSTOMER_ARCHETYPES, WORKER_CONFIGS } from '../config';
import type { CharacterId, CustomerArchetypeId, WorkerTypeId } from '../types';

export interface AnimatedCharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  carryAnchor: THREE.Group;
  bubbleSprite?: THREE.Sprite;
  patienceBarFill?: THREE.Mesh;
  patienceBarGroup?: THREE.Group;
  walkPhase: number;
}

const shadowGeo = new THREE.CircleGeometry(0.46, 16);
shadowGeo.rotateX(-Math.PI / 2);

const shadowMat = new THREE.MeshBasicMaterial({
  color: 0x0e1d12,
  transparent: true,
  opacity: 0.34,
  depthWrite: false,
});

function mat(color: number, roughness = 0.72, metalness = 0.04) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function createBaseRig(): Omit<AnimatedCharacterRig, 'walkPhase'> {
  const root = new THREE.Group();

  // Ground contact shadow disc
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.y = 0.018;
  root.add(shadow);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.32, 0);
  bodyGroup.add(headGroup);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.34, 1.12, 0);
  bodyGroup.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.34, 1.12, 0);
  bodyGroup.add(rightArm);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.14, 0.56, 0);
  bodyGroup.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.14, 0.56, 0);
  bodyGroup.add(rightLeg);

  const carryAnchor = new THREE.Group();
  carryAnchor.position.set(0, 0.96, 0.42);
  bodyGroup.add(carryAnchor);

  return { root, bodyGroup, headGroup, leftArm, rightArm, leftLeg, rightLeg, carryAnchor };
}

function addEyesAndSmile(headGroup: THREE.Group, skinColor: number, blush = false) {
  const headMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 12, 10),
    mat(skinColor, 0.65),
  );
  headMesh.position.y = 0.12;
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  const eyeMat = mat(0x1f1714, 0.15, 0.1);
  const shineMat = mat(0xffffff, 0.1);

  for (const sx of [-0.095, 0.095]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), eyeMat);
    eye.position.set(sx, 0.15, 0.245);
    headGroup.add(eye);

    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 5), shineMat);
    shine.position.set(sx + 0.012, 0.165, 0.275);
    headGroup.add(shine);

    if (blush) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 5), mat(0xe88d7c, 0.8));
      cheek.scale.set(1.2, 0.65, 0.35);
      cheek.position.set(sx * 1.65, 0.08, 0.22);
      headGroup.add(cheek);
    }
  }
}

function addLimbs(
  rig: Omit<AnimatedCharacterRig, 'walkPhase'>,
  sleeveColor: number,
  skinColor: number,
  pantsColor: number,
  shoeColor: number,
  soleColor = 0xf2eee3,
) {
  const sleeveMat = mat(sleeveColor, 0.72);
  const skinMat = mat(skinColor, 0.66);
  const pantsMat = mat(pantsColor, 0.78);
  const shoeMat = mat(shoeColor, 0.52);
  const soleMat = mat(soleColor, 0.65);

  for (const arm of [rig.leftArm, rig.rightArm]) {
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.16, 5, 8), sleeveMat);
    upper.position.y = -0.1;
    upper.castShadow = true;
    arm.add(upper);

    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.16, 5, 8), skinMat);
    fore.position.y = -0.28;
    arm.add(fore);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.07, 7, 6), skinMat);
    hand.position.y = -0.4;
    arm.add(hand);
  }

  for (const leg of [rig.leftLeg, rig.rightLeg]) {
    const pant = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.28, 5, 8), pantsMat);
    pant.position.y = -0.22;
    pant.castShadow = true;
    leg.add(pant);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.11, 0.26), shoeMat);
    shoe.position.set(0, -0.48, 0.04);
    shoe.castShadow = true;
    leg.add(shoe);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.27), soleMat);
    sole.position.set(0, -0.54, 0.04);
    leg.add(sole);
  }
}

export function createPlayableCharacter(characterId: CharacterId): AnimatedCharacterRig {
  const rig = createBaseRig();

  if (characterId === 'lili') {
    // Matches uploaded Lili artwork: dark bun, red beaded earrings, red pendant,
    // black zip hoodie over white top, charcoal waist apron with blue pocket cloths, black leggings & sneakers
    const skin = 0xf0be95;
    addEyesAndSmile(rig.headGroup, skin, true);

    const hairMat = mat(0x1f1c1d, 0.78);
    // Hair cap + high bun + side wisps
    const hairCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.295, 11, 9, 0, Math.PI * 2, 0, Math.PI * 0.6),
      hairMat,
    );
    hairCrown.position.y = 0.14;
    rig.headGroup.add(hairCrown);

    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.15, 9, 8), hairMat);
    bun.position.set(0, 0.37, -0.14);
    rig.headGroup.add(bun);

    // Side bangs
    for (const sx of [-0.24, 0.24]) {
      const wisp = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 6), hairMat);
      wisp.position.set(sx, 0.05, 0.12);
      wisp.rotation.z = sx > 0 ? 0.25 : -0.25;
      rig.headGroup.add(wisp);

      // Red beaded earrings
      const earring = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.07, 4, 6), mat(0xd93829, 0.32, 0.15));
      earring.position.set(sx * 1.15, 0.01, 0.02);
      rig.headGroup.add(earring);
    }

    // Black zip hoodie torso + white inner tank + red pendant
    const hoodieMat = mat(0x282629, 0.74);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.26, 0.56, 10), hoodieMat);
    torso.position.y = 0.94;
    torso.castShadow = true;
    rig.bodyGroup.add(torso);

    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.05), mat(0xf6f3ea, 0.8));
    tank.position.set(0, 1.12, 0.21);
    rig.bodyGroup.add(tank);

    const pendant = new THREE.Mesh(new THREE.SphereGeometry(0.036, 7, 6), mat(0xd93025, 0.25, 0.2));
    pendant.position.set(0, 1.16, 0.245);
    rig.bodyGroup.add(pendant);

    // Market waist apron with blue pocket cloths!
    const apronMat = mat(0x3a3b40, 0.78);
    const apron = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.32, 0.34, 10), apronMat);
    apron.position.y = 0.62;
    apron.castShadow = true;
    rig.bodyGroup.add(apron);

    const pocketMat = mat(0x2b2c30, 0.8);
    const blueClothMat = mat(0x2b85d6, 0.65);
    for (const sx of [-0.24, 0.24]) {
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.09), pocketMat);
      pocket.position.set(sx, 0.62, 0.18);
      pocket.rotation.y = sx > 0 ? 0.5 : -0.5;
      rig.bodyGroup.add(pocket);

      const cloth = new THREE.Mesh(new THREE.DodecahedronGeometry(0.055, 0), blueClothMat);
      cloth.position.set(sx, 0.71, 0.18);
      rig.bodyGroup.add(cloth);
    }

    addLimbs(rig, 0x282629, skin, 0x1e1e22, 0x24262b, 0xf2eee3);
  } else {
    // Matches uploaded Mateo artwork: teal cap with leaf emblem, wavy brown hair & beard,
    // olive utility vest with cargo pockets over charcoal tee, smartwatch, dark pants & sneakers
    const skin = 0xf2be91;
    addEyesAndSmile(rig.headGroup, skin, false);

    const hairMat = mat(0x2d1f18, 0.82);
    // Beard wrapping lower jaw
    const beard = new THREE.Mesh(new THREE.SphereGeometry(0.285, 10, 8, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.44), hairMat);
    beard.position.set(0, 0.11, 0.03);
    rig.headGroup.add(beard);

    // Mustache
    const stache = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.08), hairMat);
    stache.position.set(0, 0.04, 0.25);
    rig.headGroup.add(stache);

    // Wavy back hair
    const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.29, 10, 8), hairMat);
    backHair.position.set(0, 0.14, -0.08);
    rig.headGroup.add(backHair);

    // Teal baseball cap + brim + leaf emblem
    const capMat = mat(0x27626b, 0.68);
    const capDome = new THREE.Mesh(new THREE.SphereGeometry(0.295, 11, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), capMat);
    capDome.position.y = 0.2;
    rig.headGroup.add(capDome);

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.31, 0.035, 10, 1, false, -Math.PI * 0.45, Math.PI * 0.9), capMat);
    brim.position.set(0, 0.22, 0.14);
    brim.rotation.x = 0.12;
    rig.headGroup.add(brim);

    const badge = new THREE.Mesh(new THREE.CircleGeometry(0.068, 10), mat(0xf6f0de, 0.5));
    badge.position.set(0, 0.32, 0.265);
    badge.rotation.x = -0.25;
    rig.headGroup.add(badge);

    const badgeLeaf = new THREE.Mesh(new THREE.CircleGeometry(0.038, 6), mat(0x2f8a3c, 0.5));
    badgeLeaf.position.set(0, 0.32, 0.27);
    badgeLeaf.rotation.x = -0.25;
    rig.headGroup.add(badgeLeaf);

    // Charcoal t-shirt + olive utility vest with 4 cargo pockets
    const teeMat = mat(0x23252a, 0.78);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.62, 10), teeMat);
    torso.position.y = 0.9;
    torso.castShadow = true;
    rig.bodyGroup.add(torso);

    const chestPatch = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.03), mat(0xf5eedb, 0.65));
    chestPatch.position.set(0, 0.98, 0.245);
    rig.bodyGroup.add(chestPatch);

    const vestMat = mat(0x5f885a, 0.75);
    for (const sx of [-0.15, 0.15]) {
      const vestPanel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.48), vestMat);
      vestPanel.position.set(sx, 0.91, 0.02);
      vestPanel.castShadow = true;
      rig.bodyGroup.add(vestPanel);

      const topPocket = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.07), mat(0x4c7147, 0.78));
      topPocket.position.set(sx * 1.1, 1.03, 0.26);
      rig.bodyGroup.add(topPocket);

      const botPocket = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.15, 0.08), mat(0x4c7147, 0.78));
      botPocket.position.set(sx * 1.1, 0.78, 0.26);
      rig.bodyGroup.add(botPocket);
    }

    addLimbs(rig, 0x23252a, skin, 0x22242a, 0x2b3634, 0xdfd8c5);

    // Smartwatch on left wrist
    const watch = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.11), mat(0x1f2228, 0.35, 0.3));
    watch.position.y = -0.34;
    rig.leftArm.add(watch);
  }

  return { ...rig, walkPhase: 0 };
}

export function createWorkerCharacter(workerType: WorkerTypeId): AnimatedCharacterRig {
  const cfg = WORKER_CONFIGS[workerType];
  const rig = createBaseRig();
  const skin = workerType === 'cajero' ? 0xf2c39a : workerType === 'reponedor' ? 0xe5ad82 : 0xdca075;
  addEyesAndSmile(rig.headGroup, skin, workerType === 'cajero');

  const hairMat = mat(workerType === 'bodeguero' ? 0x3b281e : 0x241d1a, 0.8);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.285, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hair.position.y = 0.15;
  rig.headGroup.add(hair);

  // Worker cap matching role vest
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.28, 0.12, 10), mat(cfg.vestColor, 0.65));
  cap.position.y = 0.34;
  rig.headGroup.add(cap);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.18), mat(cfg.vestColor, 0.65));
  visor.position.set(0, 0.28, 0.24);
  rig.headGroup.add(visor);

  // Shirt + Las Lilis worker vest
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.25, 0.6, 10), mat(0xf6f0de, 0.78));
  torso.position.y = 0.9;
  torso.castShadow = true;
  rig.bodyGroup.add(torso);

  const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.27, 0.48, 10), mat(cfg.vestColor, 0.68));
  vest.position.y = 0.88;
  rig.bodyGroup.add(vest);

  addLimbs(rig, 0xf6f0de, skin, 0x2f3c4f, 0x2c2b29);
  return { ...rig, walkPhase: 0 };
}

export function createCustomerCharacter(archetypeId: CustomerArchetypeId): AnimatedCharacterRig {
  const cfg = CUSTOMER_ARCHETYPES[archetypeId];
  const rig = createBaseRig();

  addEyesAndSmile(rig.headGroup, cfg.skinColor, archetypeId === 'senora');

  const hairMat = mat(cfg.hairColor, 0.82);
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.29, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat,
  );
  hair.position.y = 0.14;
  rig.headGroup.add(hair);

  if (archetypeId === 'senora') {
    // Low bun + classic striped feria tote bag on right arm
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 7), hairMat);
    bun.position.set(0, 0.18, -0.26);
    rig.headGroup.add(bun);

    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.16), mat(0xe3b848, 0.72));
    bag.position.set(0.06, -0.44, 0.04);
    rig.rightArm.add(bag);
  } else if (cfg.hatColor) {
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.14, 10), mat(cfg.hatColor, 0.68));
    hat.position.y = 0.34;
    rig.headGroup.add(hat);
  }

  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.26, 0.62, 10),
    mat(cfg.shirtColor, 0.72),
  );
  torso.position.y = 0.9;
  torso.castShadow = true;
  rig.bodyGroup.add(torso);

  if (archetypeId === 'mayorista') {
    // Large woven shopping crate carried in front
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.34), mat(0xb57b42, 0.82));
    crate.position.set(0, -0.06, 0);
    rig.carryAnchor.add(crate);
  }

  addLimbs(rig, cfg.shirtColor, cfg.skinColor, cfg.pantsColor, 0x322b28);

  // Floating patience bar above customer head
  const barGroup = new THREE.Group();
  barGroup.position.set(0, 2.02, 0);
  const bg = new THREE.Mesh(
    new THREE.PlaneGeometry(0.72, 0.11),
    new THREE.MeshBasicMaterial({ color: 0x16241a, side: THREE.DoubleSide }),
  );
  barGroup.add(bg);

  const fillGeo = new THREE.PlaneGeometry(0.66, 0.07);
  fillGeo.translate(0.33, 0, 0);
  const fill = new THREE.Mesh(
    fillGeo,
    new THREE.MeshBasicMaterial({ color: 0x45c257, side: THREE.DoubleSide }),
  );
  fill.position.set(-0.33, 0, 0.01);
  barGroup.add(fill);
  barGroup.visible = false;
  rig.root.add(barGroup);

  return {
    ...rig,
    patienceBarGroup: barGroup,
    patienceBarFill: fill,
    walkPhase: Math.random() * Math.PI * 2,
  };
}

export function animateCharacterRig(
  rig: AnimatedCharacterRig,
  speed: number,
  dt: number,
  isCarrying: boolean,
  cameraQuat?: THREE.Quaternion,
) {
  if (speed > 0.12) {
    rig.walkPhase += speed * dt * 2.9;
    const swing = Math.sin(rig.walkPhase);
    rig.leftLeg.rotation.x = swing * 0.65;
    rig.rightLeg.rotation.x = -swing * 0.65;
    rig.bodyGroup.position.y = Math.abs(Math.cos(rig.walkPhase)) * 0.085;

    if (isCarrying) {
      rig.leftArm.rotation.x = -1.15 + swing * 0.08;
      rig.rightArm.rotation.x = -1.15 - swing * 0.08;
    } else {
      rig.leftArm.rotation.x = -swing * 0.55;
      rig.rightArm.rotation.x = swing * 0.55;
    }
  } else {
    const damp = 1 - Math.exp(-10 * dt);
    rig.leftLeg.rotation.x *= 1 - damp;
    rig.rightLeg.rotation.x *= 1 - damp;
    rig.bodyGroup.position.y *= 1 - damp;
    const targetArm = isCarrying ? -1.12 : 0;
    rig.leftArm.rotation.x += (targetArm - rig.leftArm.rotation.x) * damp;
    rig.rightArm.rotation.x += (targetArm - rig.rightArm.rotation.x) * damp;
  }

  if (rig.patienceBarGroup && rig.patienceBarGroup.visible && cameraQuat) {
    rig.patienceBarGroup.quaternion.copy(cameraQuat);
  }
}

export function createEmotionSprite(label: string, bgColor: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  // Speech pill with little tail
  ctx.fillStyle = bgColor;
  ctx.strokeStyle = '#183020';
  ctx.lineWidth = 7;

  const x = 14;
  const y = 10;
  const w = 228;
  const h = 76;
  const r = 24;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + w / 2 + 14, y + h);
  ctx.lineTo(x + w / 2, y + h + 18);
  ctx.lineTo(x + w / 2 - 14, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#16281c';
  ctx.font = 'bold 34px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 49);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const spriteMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.scale.set(1.45, 0.64, 1);
  return sprite;
}
