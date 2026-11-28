export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type DifficultyId = 'facil' | 'normal' | 'dificil';

export type CharacterId = 'lili' | 'marcelo';

export type GraphicsQuality = 'auto' | 'alta' | 'media' | 'baja';

export type ProduceId =
  | 'papa'
  | 'zanahoria'
  | 'limon'
  | 'cebolla'
  | 'tomate'
  | 'palta'
  | 'lechuga'
  | 'pimenton_rojo'
  | 'pimenton_verde'
  | 'pimenton_amarillo'
  | 'pepino'
  | 'repollo'
  | 'apio'
  | 'ajo'
  | 'champinon'
  | 'brocoli'
  | 'coliflor'
  | 'zapallo_italiano'
  | 'cilantro';

export type CustomerArchetypeId =
  | 'senora'
  | 'ofertero'
  | 'mayorista'
  | 'impaciente'
  | 'habitual';

export type WorkerTypeId = 'reponedor' | 'cajero' | 'bodeguero';

export interface ProduceDefinition {
  id: ProduceId;
  name: string;
  shortName: string;
  color: string;
  accentColor: string;
  wholesaleCost: number; // cost per unit when buying stock
  retailPrice: number; // base sale price per unit
  unlockCost: number; // 0 if unlocked initially
  requiredTier: 1 | 2 | 3;
  slotIndex: number; // deterministic display & crate position index
  xpValue: number;
}

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  subtitle: string;
  description: string;
  startingMoney: number;
  spawnIntervalSec: number;
  maxCustomers: number;
  patienceMultiplier: number;
  demandMultiplier: number; // affects basket size
  wholesaleCostMultiplier: number;
  retailPriceMultiplier: number;
  restockSpeedMultiplier: number;
  checkoutSpeedMultiplier: number;
  missionTargetMultiplier: number;
  angryWalkoutMoneyPenalty: number; // lost money / reputation fine on angry walkout
  maxAngryWalkoutsBeforeFail: number; // 0 = no fail in easy/normal, >0 in hard
  startingStoragePerUnlocked: number;
  startingDisplayPerUnlocked: number;
}

export interface CustomerArchetypeConfig {
  id: CustomerArchetypeId;
  label: string;
  weight: number;
  minItems: number;
  maxItems: number;
  patienceSec: number;
  moveSpeed: number;
  tipMultiplier: number;
  shirtColor: number;
  pantsColor: number;
  hairColor: number;
  skinColor: number;
  hatColor?: number;
}

export interface WorkerConfig {
  id: WorkerTypeId;
  name: string;
  role: string;
  description: string;
  hireCost: number;
  upgradeCosts: [number, number]; // lv1->2, lv2->3
  maxLevel: number;
  vestColor: number;
}

export interface UpgradeState {
  carryCapacityLevel: number; // 0..4
  moveSpeedLevel: number; // 0..4
  restockSpeedLevel: number; // 0..4
  displayCapacityLevel: number; // 0..4
  stallTier: 1 | 2 | 3; // 1 = initial, 2 = left wing, 3 = right wing
  decorLevel: number; // 0..3 (bunting, chalkboards, planters/lanterns)
}

export interface WorkerState {
  hired: boolean;
  level: number; // 1..3
}

export interface MissionDefinition {
  id: string;
  title: string;
  description: string;
  type: 'sales_count' | 'money_earned' | 'restock_count' | 'unlock_produce' | 'hire_worker' | 'expand_stall';
  baseTarget: number;
  rewardMoney: number;
  rewardXp: number;
}

export interface GameSettings {
  soundEnabled: boolean;
  musicEnabled: boolean;
  sfxVolume: number; // 0..1
  graphicsQuality: GraphicsQuality;
  showTouchControls: 'auto' | 'always' | 'hidden';
}

export interface SaveData {
  version: number;
  savedAt: number;
  difficulty: DifficultyId;
  character: CharacterId;
  money: number;
  totalEarned: number;
  level: number;
  xp: number;
  salesCount: number;
  restockCount: number;
  happyCustomers: number;
  angryWalkouts: number;
  reputation: number; // 0..100
  unlockedProduce: ProduceId[];
  displayStock: Record<ProduceId, number>;
  storageStock: Record<ProduceId, number>;
  upgrades: UpgradeState;
  workers: Record<WorkerTypeId, WorkerState>;
  currentMissionIndex: number;
  missionProgress: number;
}

export interface ProximityAction {
  type: 'pickup_crate' | 'restock_display' | 'checkout' | 'buy_stock' | 'none';
  label: string;
  sublabel?: string;
  produceId?: ProduceId;
  cost?: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  difficulty: DifficultyId;
  character: CharacterId;
  money: number;
  level: number;
  xp: number;
  xpToNext: number;
  reputation: number;
  activeCustomers: number;
  maxCustomers: number;
  queueLength: number;
  happyCustomers: number;
  angryWalkouts: number;
  maxAngryWalkouts: number;
  carrying: ProduceId[];
  maxCarry: number;
  lowStockProduce: ProduceId[];
  emptyDisplayProduce: ProduceId[];
  unlockedProduce: ProduceId[];
  displayStock: Record<ProduceId, number>;
  storageStock: Record<ProduceId, number>;
  displayMaxCapacity: number;
  upgrades: UpgradeState;
  workers: Record<WorkerTypeId, WorkerState>;
  currentMission: {
    title: string;
    description: string;
    progress: number;
    target: number;
    rewardMoney: number;
    completedAll: boolean;
  };
  proximity: ProximityAction;
  toast: { id: number; text: string; tone: 'success' | 'warning' | 'info' } | null;
  gameOverReason?: 'bankrupt' | 'walkouts' | 'victory';
  totalEarned: number;
  salesCount: number;
}

export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}
