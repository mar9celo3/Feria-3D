import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyXpGain,
  checkHardModeFailure,
  createInitialSaveData,
  deserializeSaveData,
  evaluateMissionProgress,
  formatCLP,
  getDisplayMaxCapacity,
  getMaxCarryCapacity,
  getMissionTarget,
  getRestockCooldown,
  getRetailItemPrice,
  getWholesalePackCost,
  resolveCircleAABBCollision,
  serializeSaveData,
} from './rules';
import { DIFFICULTIES, INITIAL_UNLOCKED_PRODUCE, PRODUCE_LIST } from './config';

test('all 19 requested produce varieties are defined and 8 unlock initially', () => {
  assert.equal(PRODUCE_LIST.length, 19);
  assert.equal(INITIAL_UNLOCKED_PRODUCE.length, 8);
});

test('three difficulty presets genuinely modify economy, patience, and speed parameters', () => {
  const easyPrice = getRetailItemPrice('palta', 'facil', 0);
  const normalPrice = getRetailItemPrice('palta', 'normal', 0);
  const hardPrice = getRetailItemPrice('palta', 'dificil', 0);

  assert.ok(easyPrice > normalPrice, 'Easy mode yields higher sale margins than normal');
  assert.ok(normalPrice > hardPrice, 'Normal mode yields higher sale margins than hard');

  const easyCost = getWholesalePackCost('tomate', 10, 'facil');
  const normalCost = getWholesalePackCost('tomate', 10, 'normal');
  const hardCost = getWholesalePackCost('tomate', 10, 'dificil');
  assert.ok(easyCost < normalCost && normalCost < hardCost);

  assert.ok(DIFFICULTIES.facil.patienceMultiplier > DIFFICULTIES.normal.patienceMultiplier);
  assert.ok(DIFFICULTIES.normal.patienceMultiplier > DIFFICULTIES.dificil.patienceMultiplier);
  assert.ok(DIFFICULTIES.facil.maxCustomers < DIFFICULTIES.normal.maxCustomers);
  assert.ok(DIFFICULTIES.normal.maxCustomers < DIFFICULTIES.dificil.maxCustomers);

  const baseUpgrades = createInitialSaveData('normal').upgrades;
  assert.ok(
    getRestockCooldown('facil', baseUpgrades) < getRestockCooldown('normal', baseUpgrades),
  );
  assert.ok(
    getRestockCooldown('normal', baseUpgrades) < getRestockCooldown('dificil', baseUpgrades),
  );
});

test('upgrades scale carry capacity, display capacity, and decor price bonus', () => {
  const save = createInitialSaveData('normal');
  assert.equal(getMaxCarryCapacity(save.upgrades), 4);
  assert.equal(getDisplayMaxCapacity(save.upgrades), 8);

  save.upgrades.carryCapacityLevel = 2;
  save.upgrades.displayCapacityLevel = 3;
  assert.equal(getMaxCarryCapacity(save.upgrades), 8);
  assert.equal(getDisplayMaxCapacity(save.upgrades), 20);

  const basePrice = getRetailItemPrice('tomate', 'normal', 0);
  const decorPrice = getRetailItemPrice('tomate', 'normal', 3);
  assert.ok(decorPrice > basePrice);
});

test('XP leveling handles multi-level jumps cleanly', () => {
  const res = applyXpGain(1, 0, 260);
  assert.ok(res.level >= 2);
  assert.equal(res.leveledUp, true);
  assert.ok(res.xp >= 0);
});

test('hard mode failure triggers on max angry walkouts or bankruptcy, never on easy', () => {
  const easy = createInitialSaveData('facil');
  easy.angryWalkouts = 15;
  assert.equal(checkHardModeFailure(easy), null);

  const hard = createInitialSaveData('dificil');
  hard.angryWalkouts = 10;
  assert.equal(checkHardModeFailure(hard), 'walkouts');

  const bankruptHard = createInitialSaveData('dificil');
  bankruptHard.money = 0;
  for (const id of bankruptHard.unlockedProduce) {
    bankruptHard.displayStock[id] = 0;
    bankruptHard.storageStock[id] = 0;
  }
  assert.equal(checkHardModeFailure(bankruptHard), 'bankrupt');
});

test('save serialization preserves difficulty, character marcelo, upgrades, and workers', () => {
  const save = createInitialSaveData('dificil', 'marcelo');
  save.money = 7350;
  save.level = 4;
  save.upgrades.stallTier = 2;
  save.workers.cajero = { hired: true, level: 2 };
  save.unlockedProduce.push('pepino');

  const raw = serializeSaveData(save);
  const restored = deserializeSaveData(raw);

  assert.ok(restored);
  assert.equal(restored.difficulty, 'dificil');
  assert.equal(restored.character, 'marcelo');
  assert.equal(restored.money, 7350);
  assert.equal(restored.level, 4);
  assert.equal(restored.upgrades.stallTier, 2);
  assert.equal(restored.workers.cajero.hired, true);
  assert.equal(restored.workers.cajero.level, 2);
  assert.ok(restored.unlockedProduce.includes('pepino'));

  // Legacy 'mateo' save migrates cleanly to 'marcelo'
  const legacyRaw = raw.replace('"marcelo"', '"mateo"');
  const migrated = deserializeSaveData(legacyRaw);
  assert.ok(migrated);
  assert.equal(migrated.character, 'marcelo');
});

test('mission progress and difficulty scaling work accurately', () => {
  const save = createInitialSaveData('normal');
  save.salesCount = 3;
  assert.equal(evaluateMissionProgress(save), 3);
  assert.ok(getMissionTarget(0, 'facil') <= getMissionTarget(0, 'normal'));
  assert.ok(getMissionTarget(0, 'normal') <= getMissionTarget(0, 'dificil'));
});

test('AABB circle collision pushes player cleanly out of tables and respects bounds', () => {
  const table = { minX: -2, maxX: 2, minZ: -1, maxZ: 1 };
  const bounds = { minX: -12, maxX: 12, minZ: -6, maxZ: 8 };
  const res = resolveCircleAABBCollision(0, 1.1, 0.5, [table], bounds);
  assert.ok(res.z >= 1.49, `Expected z >= 1.5, got ${res.z}`);

  const clamped = resolveCircleAABBCollision(50, -50, 0.5, [table], bounds);
  assert.equal(clamped.x, 11.5);
  assert.equal(clamped.z, -5.5);
});

test('CLP currency formatting uses integer dots', () => {
  assert.equal(formatCLP(4200), '$4.200');
  assert.equal(formatCLP(1250000), '$1.250.000');
  assert.equal(formatCLP(-300), '-$300');
});
