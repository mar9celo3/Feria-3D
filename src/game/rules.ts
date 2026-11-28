import {
  DIFFICULTIES,
  INITIAL_UNLOCKED_PRODUCE,
  MISSIONS,
  PRODUCE_LIST,
  PRODUCE_MAP,
  UPGRADE_COSTS,
  WORKER_CONFIGS,
} from './config';
import type {
  AABB,
  CharacterId,
  DifficultyId,
  ProduceId,
  SaveData,
  UpgradeState,
  WorkerTypeId,
} from './types';

export const SAVE_VERSION = 1;

export function createInitialSaveData(
  difficulty: DifficultyId,
  character: CharacterId = 'lili',
): SaveData {
  const diff = DIFFICULTIES[difficulty];
  const displayStock = {} as Record<ProduceId, number>;
  const storageStock = {} as Record<ProduceId, number>;

  for (const prod of PRODUCE_LIST) {
    const isUnlocked = prod.unlockCost === 0;
    displayStock[prod.id] = isUnlocked ? diff.startingDisplayPerUnlocked : 0;
    storageStock[prod.id] = isUnlocked ? diff.startingStoragePerUnlocked : 0;
  }

  return {
    version: SAVE_VERSION,
    savedAt: Date.now(),
    difficulty,
    character,
    money: diff.startingMoney,
    totalEarned: 0,
    level: 1,
    xp: 0,
    salesCount: 0,
    restockCount: 0,
    happyCustomers: 0,
    angryWalkouts: 0,
    reputation: 100,
    unlockedProduce: [...INITIAL_UNLOCKED_PRODUCE],
    displayStock,
    storageStock,
    upgrades: {
      carryCapacityLevel: 0,
      moveSpeedLevel: 0,
      restockSpeedLevel: 0,
      displayCapacityLevel: 0,
      stallTier: 1,
      decorLevel: 0,
    },
    workers: {
      reponedor: { hired: false, level: 1 },
      cajero: { hired: false, level: 1 },
      bodeguero: { hired: false, level: 1 },
    },
    currentMissionIndex: 0,
    missionProgress: 0,
  };
}

export function getXpToNextLevel(level: number): number {
  return Math.round(90 + (level - 1) * 75 + Math.pow(level - 1, 1.45) * 28);
}

export function applyXpGain(
  level: number,
  xp: number,
  gain: number,
): { level: number; xp: number; leveledUp: boolean } {
  let nextLevel = level;
  let nextXp = xp + Math.max(0, Math.round(gain));
  let leveledUp = false;

  while (nextXp >= getXpToNextLevel(nextLevel)) {
    nextXp -= getXpToNextLevel(nextLevel);
    nextLevel += 1;
    leveledUp = true;
  }

  return { level: nextLevel, xp: nextXp, leveledUp };
}

export function getMaxCarryCapacity(upgrades: UpgradeState): number {
  return 4 + upgrades.carryCapacityLevel * 2; // 4, 6, 8, 10, 12
}

export function getDisplayMaxCapacity(upgrades: UpgradeState): number {
  return 8 + upgrades.displayCapacityLevel * 4; // 8, 12, 16, 20, 24
}

export function getPlayerMoveSpeed(upgrades: UpgradeState, sprinting: boolean): number {
  const base = 4.6 + upgrades.moveSpeedLevel * 0.55;
  return sprinting ? base * 1.42 : base;
}

export function getRestockCooldown(
  difficulty: DifficultyId,
  upgrades: UpgradeState,
): number {
  const diff = DIFFICULTIES[difficulty];
  const base = 0.42;
  const upgradeFactor = 1 + upgrades.restockSpeedLevel * 0.28;
  return Math.max(0.12, base / (diff.restockSpeedMultiplier * upgradeFactor));
}

export function getCheckoutDuration(
  difficulty: DifficultyId,
  upgrades: UpgradeState,
  itemCount: number,
): number {
  const diff = DIFFICULTIES[difficulty];
  const basePerItem = 0.34;
  const speedBoost = 1 + upgrades.restockSpeedLevel * 0.18;
  return Math.max(0.45, (0.4 + itemCount * basePerItem) / (diff.checkoutSpeedMultiplier * speedBoost));
}

export function getWholesalePackCost(
  produceId: ProduceId,
  quantity: number,
  difficulty: DifficultyId,
): number {
  const prod = PRODUCE_MAP[produceId];
  const diff = DIFFICULTIES[difficulty];
  return Math.round(prod.wholesaleCost * quantity * diff.wholesaleCostMultiplier);
}

export function getRetailItemPrice(
  produceId: ProduceId,
  difficulty: DifficultyId,
  decorLevel: number,
  tipMultiplier = 1.0,
): number {
  const prod = PRODUCE_MAP[produceId];
  const diff = DIFFICULTIES[difficulty];
  const decorBonus = 1 + decorLevel * 0.08;
  return Math.round(prod.retailPrice * diff.retailPriceMultiplier * decorBonus * tipMultiplier);
}

export function getMissionTarget(missionIndex: number, difficulty: DifficultyId): number {
  const mission = MISSIONS[missionIndex];
  if (!mission) return 0;
  if (mission.type === 'unlock_produce' || mission.type === 'hire_worker' || mission.type === 'expand_stall') {
    return mission.baseTarget;
  }
  const mult = DIFFICULTIES[difficulty].missionTargetMultiplier;
  return Math.max(1, Math.round(mission.baseTarget * mult));
}

export function evaluateMissionProgress(save: SaveData): number {
  const mission = MISSIONS[save.currentMissionIndex];
  if (!mission) return 0;
  switch (mission.type) {
    case 'sales_count':
      return save.salesCount;
    case 'restock_count':
      return save.restockCount;
    case 'money_earned':
      return save.totalEarned;
    case 'unlock_produce':
      return save.unlockedProduce.length;
    case 'hire_worker':
      return (Object.values(save.workers) as Array<{ hired: boolean }>).filter((w) => w.hired).length;
    case 'expand_stall':
      return save.upgrades.stallTier;
    default:
      return save.missionProgress;
  }
}

export function getUpgradeCost(
  kind: keyof typeof UPGRADE_COSTS,
  currentLevel: number,
): number | null {
  const table = UPGRADE_COSTS[kind];
  if (currentLevel < 0 || currentLevel >= table.length) return null;
  return table[currentLevel];
}

export function getWorkerActionCost(
  workerId: WorkerTypeId,
  hired: boolean,
  currentLevel: number,
): number | null {
  const cfg = WORKER_CONFIGS[workerId];
  if (!hired) return cfg.hireCost;
  const idx = currentLevel - 1;
  if (idx < 0 || idx >= cfg.upgradeCosts.length) return null;
  return cfg.upgradeCosts[idx];
}

export function checkHardModeFailure(save: SaveData): 'walkouts' | 'bankrupt' | null {
  const diff = DIFFICULTIES[save.difficulty];
  if (diff.maxAngryWalkoutsBeforeFail > 0 && save.angryWalkouts >= diff.maxAngryWalkoutsBeforeFail) {
    return 'walkouts';
  }
  if (save.difficulty === 'dificil') {
    const totalStock = save.unlockedProduce.reduce(
      (sum, id) => sum + (save.displayStock[id] || 0) + (save.storageStock[id] || 0),
      0,
    );
    const cheapestPack = getWholesalePackCost('papa', 5, save.difficulty);
    if (totalStock === 0 && save.money < cheapestPack) {
      return 'bankrupt';
    }
  }
  return null;
}

export function resolveCircleAABBCollision(
  x: number,
  z: number,
  radius: number,
  obstacles: AABB[],
  bounds: AABB,
): { x: number; z: number } {
  let nx = Math.max(bounds.minX + radius, Math.min(bounds.maxX - radius, x));
  let nz = Math.max(bounds.minZ + radius, Math.min(bounds.maxZ - radius, z));

  for (const box of obstacles) {
    const closestX = Math.max(box.minX, Math.min(nx, box.maxX));
    const closestZ = Math.max(box.minZ, Math.min(nz, box.maxZ));
    const dx = nx - closestX;
    const dz = nz - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      if (distSq > 0.00001) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        nx += (dx / dist) * push;
        nz += (dz / dist) * push;
      } else {
        // Center is inside box: push out via nearest face
        const leftPen = Math.abs(nx - box.minX);
        const rightPen = Math.abs(box.maxX - nx);
        const topPen = Math.abs(nz - box.minZ);
        const botPen = Math.abs(box.maxZ - nz);
        const minPen = Math.min(leftPen, rightPen, topPen, botPen);
        if (minPen === leftPen) nx = box.minX - radius;
        else if (minPen === rightPen) nx = box.maxX + radius;
        else if (minPen === topPen) nz = box.minZ - radius;
        else nz = box.maxZ + radius;
      }
    }
  }

  nx = Math.max(bounds.minX + radius, Math.min(bounds.maxX - radius, nx));
  nz = Math.max(bounds.minZ + radius, Math.min(bounds.maxZ - radius, nz));
  return { x: nx, z: nz };
}

export function serializeSaveData(save: SaveData): string {
  return JSON.stringify({ ...save, savedAt: Date.now() });
}

export function deserializeSaveData(raw: string | null): SaveData | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    if (
      !parsed ||
      typeof parsed.money !== 'number' ||
      !parsed.difficulty ||
      !(parsed.difficulty in DIFFICULTIES)
    ) {
      return null;
    }
    const normalizedChar: CharacterId =
      parsed.character === 'marcelo' || (parsed.character as string) === 'mateo'
        ? 'marcelo'
        : 'lili';
    const base = createInitialSaveData(
      parsed.difficulty as DifficultyId,
      normalizedChar,
    );
    return {
      ...base,
      ...parsed,
      character: normalizedChar,
      upgrades: { ...base.upgrades, ...(parsed.upgrades || {}) },
      workers: {
        reponedor: { ...base.workers.reponedor, ...(parsed.workers?.reponedor || {}) },
        cajero: { ...base.workers.cajero, ...(parsed.workers?.cajero || {}) },
        bodeguero: { ...base.workers.bodeguero, ...(parsed.workers?.bodeguero || {}) },
      },
      displayStock: { ...base.displayStock, ...(parsed.displayStock || {}) },
      storageStock: { ...base.storageStock, ...(parsed.storageStock || {}) },
      unlockedProduce: Array.isArray(parsed.unlockedProduce) && parsed.unlockedProduce.length >= 8
        ? (parsed.unlockedProduce.filter((id) => id in PRODUCE_MAP) as ProduceId[])
        : base.unlockedProduce,
    };
  } catch {
    return null;
  }
}

export function formatCLP(amount: number): string {
  const rounded = Math.round(amount);
  const absStr = Math.abs(rounded).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return rounded < 0 ? `-$${absStr}` : `$${absStr}`;
}
