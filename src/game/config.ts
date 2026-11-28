import type {
  CustomerArchetypeConfig,
  CustomerArchetypeId,
  DifficultyConfig,
  DifficultyId,
  GameSettings,
  MissionDefinition,
  ProduceDefinition,
  ProduceId,
  WorkerConfig,
  WorkerTypeId,
} from './types';

export const SAVE_STORAGE_KEY = 'las_lilis_mini_feria_save_v1';
export const SETTINGS_STORAGE_KEY = 'las_lilis_mini_feria_settings_v1';

export const ASSET_PATHS = {
  logo: '/assets/aistudio/file_000000009f34820ea51cc787c9cac760_6566f13c.png',
  marcelo: '/assets/aistudio/file_000000000a64820ea87f472168086029_3c729c1e.png',
  lili: '/assets/aistudio/file_000000002e38820e84ccadcb18ce8069_c2b1a63c.png',
} as const;

export const DEFAULT_SETTINGS: GameSettings = {
  soundEnabled: true,
  musicEnabled: true,
  sfxVolume: 0.75,
  graphicsQuality: 'auto',
  showTouchControls: 'auto',
};

export const PRODUCE_LIST: ProduceDefinition[] = [
  // --- Initial 8 unlocked produce items (Tier 1 main tables) ---
  {
    id: 'papa',
    name: 'Papas',
    shortName: 'Papas',
    color: '#C89B5B',
    accentColor: '#9C723C',
    wholesaleCost: 120,
    retailPrice: 320,
    unlockCost: 0,
    requiredTier: 1,
    slotIndex: 0,
    xpValue: 8,
  },
  {
    id: 'zanahoria',
    name: 'Zanahorias',
    shortName: 'Zanahoria',
    color: '#F07D24',
    accentColor: '#3E9B42',
    wholesaleCost: 130,
    retailPrice: 350,
    unlockCost: 0,
    requiredTier: 1,
    slotIndex: 1,
    xpValue: 9,
  },
  {
    id: 'limon',
    name: 'Limones',
    shortName: 'Limones',
    color: '#D9D429',
    accentColor: '#7CB342',
    wholesaleCost: 150,
    retailPrice: 400,
    unlockCost: 0,
    requiredTier: 1,
    slotIndex: 2,
    xpValue: 10,
  },
  {
    id: 'cebolla',
    name: 'Cebollas',
    shortName: 'Cebollas',
    color: '#D48C46',
    accentColor: '#A65D28',
    wholesaleCost: 140,
    retailPrice: 380,
    unlockCost: 0,
    requiredTier: 1,
    slotIndex: 3,
    xpValue: 9,
  },
  {
    id: 'tomate',
    name: 'Tomates',
    shortName: 'Tomates',
    color: '#E03B2A',
    accentColor: '#2F8A3A',
    wholesaleCost: 180,
    retailPrice: 480,
    unlockCost: 0,
    requiredTier: 1,
    slotIndex: 4,
    xpValue: 11,
  },
  {
    id: 'palta',
    name: 'Paltas',
    shortName: 'Paltas',
    color: '#2B5B2C',
    accentColor: '#A4C955',
    wholesaleCost: 340,
    retailPrice: 850,
    unlockCost: 0,
    requiredTier: 1,
    slotIndex: 5,
    xpValue: 16,
  },
  {
    id: 'lechuga',
    name: 'Lechugas',
    shortName: 'Lechugas',
    color: '#5EB847',
    accentColor: '#98D96B',
    wholesaleCost: 160,
    retailPrice: 440,
    unlockCost: 0,
    requiredTier: 1,
    slotIndex: 6,
    xpValue: 10,
  },
  {
    id: 'pimenton_rojo',
    name: 'Pimentón Rojo',
    shortName: 'Pim. Rojo',
    color: '#D92B2B',
    accentColor: '#2E7D32',
    wholesaleCost: 200,
    retailPrice: 540,
    unlockCost: 0,
    requiredTier: 1,
    slotIndex: 7,
    xpValue: 12,
  },

  // --- Tier 1 extra unlockable produce (4 more slots on main stall) ---
  {
    id: 'pimenton_verde',
    name: 'Pimentón Verde',
    shortName: 'Pim. Verde',
    color: '#34983E',
    accentColor: '#1E6B27',
    wholesaleCost: 190,
    retailPrice: 520,
    unlockCost: 1400,
    requiredTier: 1,
    slotIndex: 8,
    xpValue: 12,
  },
  {
    id: 'pimenton_amarillo',
    name: 'Pimentón Amarillo',
    shortName: 'Pim. Amar.',
    color: '#F2C529',
    accentColor: '#3A8F3E',
    wholesaleCost: 210,
    retailPrice: 560,
    unlockCost: 1800,
    requiredTier: 1,
    slotIndex: 9,
    xpValue: 13,
  },
  {
    id: 'pepino',
    name: 'Pepinos',
    shortName: 'Pepinos',
    color: '#2E7D32',
    accentColor: '#81C784',
    wholesaleCost: 170,
    retailPrice: 460,
    unlockCost: 2100,
    requiredTier: 1,
    slotIndex: 10,
    xpValue: 12,
  },
  {
    id: 'repollo',
    name: 'Repollos',
    shortName: 'Repollos',
    color: '#7EC869',
    accentColor: '#D6F2C2',
    wholesaleCost: 220,
    retailPrice: 580,
    unlockCost: 2600,
    requiredTier: 1,
    slotIndex: 11,
    xpValue: 14,
  },

  // --- Tier 2 Expansion (Left Wing) ---
  {
    id: 'apio',
    name: 'Apio',
    shortName: 'Apio',
    color: '#76B947',
    accentColor: '#B5DF8A',
    wholesaleCost: 230,
    retailPrice: 620,
    unlockCost: 3000,
    requiredTier: 2,
    slotIndex: 12,
    xpValue: 15,
  },
  {
    id: 'ajo',
    name: 'Ajo',
    shortName: 'Ajo',
    color: '#EFE9DC',
    accentColor: '#B59B82',
    wholesaleCost: 180,
    retailPrice: 510,
    unlockCost: 3400,
    requiredTier: 2,
    slotIndex: 13,
    xpValue: 14,
  },
  {
    id: 'champinon',
    name: 'Champiñones',
    shortName: 'Champiñón',
    color: '#E5DCCB',
    accentColor: '#A99278',
    wholesaleCost: 320,
    retailPrice: 820,
    unlockCost: 4200,
    requiredTier: 2,
    slotIndex: 14,
    xpValue: 18,
  },
  {
    id: 'brocoli',
    name: 'Brócoli',
    shortName: 'Brócoli',
    color: '#2A7A3B',
    accentColor: '#69B55B',
    wholesaleCost: 280,
    retailPrice: 740,
    unlockCost: 4800,
    requiredTier: 2,
    slotIndex: 15,
    xpValue: 17,
  },

  // --- Tier 3 Expansion (Right Wing) ---
  {
    id: 'coliflor',
    name: 'Coliflor',
    shortName: 'Coliflor',
    color: '#F4F0E1',
    accentColor: '#5BA84E',
    wholesaleCost: 310,
    retailPrice: 810,
    unlockCost: 5600,
    requiredTier: 3,
    slotIndex: 16,
    xpValue: 19,
  },
  {
    id: 'zapallo_italiano',
    name: 'Zapallo Italiano',
    shortName: 'Zap. Ital.',
    color: '#266E36',
    accentColor: '#74B865',
    wholesaleCost: 260,
    retailPrice: 700,
    unlockCost: 6200,
    requiredTier: 3,
    slotIndex: 17,
    xpValue: 18,
  },
  {
    id: 'cilantro',
    name: 'Cilantro',
    shortName: 'Cilantro',
    color: '#2E9E47',
    accentColor: '#77D67C',
    wholesaleCost: 150,
    retailPrice: 490,
    unlockCost: 6800,
    requiredTier: 3,
    slotIndex: 18,
    xpValue: 20,
  },
];

export const PRODUCE_MAP: Record<ProduceId, ProduceDefinition> = PRODUCE_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<ProduceId, ProduceDefinition>,
);

export const INITIAL_UNLOCKED_PRODUCE: ProduceId[] = PRODUCE_LIST.filter(
  (p) => p.unlockCost === 0,
).map((p) => p.id);

export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  facil: {
    id: 'facil',
    label: 'Fácil',
    subtitle: 'Feria Tranquila',
    description:
      'Caseros pacientes, mercadería económica, ganancias altas y ritmo relajado ideal para empezar.',
    startingMoney: 4200,
    spawnIntervalSec: 6.2,
    maxCustomers: 4,
    patienceMultiplier: 1.55,
    demandMultiplier: 0.8,
    wholesaleCostMultiplier: 0.72,
    retailPriceMultiplier: 1.35,
    restockSpeedMultiplier: 1.4,
    checkoutSpeedMultiplier: 1.35,
    missionTargetMultiplier: 0.7,
    angryWalkoutMoneyPenalty: 0,
    maxAngryWalkoutsBeforeFail: 0,
    startingStoragePerUnlocked: 18,
    startingDisplayPerUnlocked: 6,
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    subtitle: 'Día de Feria',
    description:
      'Flujo equilibrado de caseros, precios reales de feria y progresión balanceada. Experiencia recomendada.',
    startingMoney: 2600,
    spawnIntervalSec: 4.3,
    maxCustomers: 6,
    patienceMultiplier: 1.0,
    demandMultiplier: 1.0,
    wholesaleCostMultiplier: 1.0,
    retailPriceMultiplier: 1.0,
    restockSpeedMultiplier: 1.0,
    checkoutSpeedMultiplier: 1.0,
    missionTargetMultiplier: 1.0,
    angryWalkoutMoneyPenalty: 120,
    maxAngryWalkoutsBeforeFail: 0,
    startingStoragePerUnlocked: 14,
    startingDisplayPerUnlocked: 5,
  },
  dificil: {
    id: 'dificil',
    label: 'Difícil',
    subtitle: 'Feria a Todo Ritmo',
    description:
      'Gran cantidad de caseros impacientes, márgenes ajustados y multas por mala atención. ¡Si se marchan 10 caseros o te quedas sin fondos pierdes!',
    startingMoney: 1800,
    spawnIntervalSec: 2.6,
    maxCustomers: 9,
    patienceMultiplier: 0.68,
    demandMultiplier: 1.35,
    wholesaleCostMultiplier: 1.25,
    retailPriceMultiplier: 0.85,
    restockSpeedMultiplier: 0.82,
    checkoutSpeedMultiplier: 0.85,
    missionTargetMultiplier: 1.35,
    angryWalkoutMoneyPenalty: 300,
    maxAngryWalkoutsBeforeFail: 10,
    startingStoragePerUnlocked: 10,
    startingDisplayPerUnlocked: 3,
  },
};

export const CUSTOMER_ARCHETYPES: Record<CustomerArchetypeId, CustomerArchetypeConfig> = {
  senora: {
    id: 'senora',
    label: 'Señora de Cocina',
    weight: 30,
    minItems: 2,
    maxItems: 4,
    patienceSec: 42,
    moveSpeed: 2.35,
    tipMultiplier: 1.05,
    shirtColor: 0xd96b43,
    pantsColor: 0x3b4a6b,
    hairColor: 0x3d281f,
    skinColor: 0xf0be95,
  },
  ofertero: {
    id: 'ofertero',
    label: 'Buscador de Ofertas',
    weight: 22,
    minItems: 1,
    maxItems: 3,
    patienceSec: 36,
    moveSpeed: 2.7,
    tipMultiplier: 0.95,
    shirtColor: 0x2c8c99,
    pantsColor: 0x454f59,
    hairColor: 0x231b18,
    skinColor: 0xe6ad83,
    hatColor: 0xe6b43a,
  },
  mayorista: {
    id: 'mayorista',
    label: 'Comprador de Canasta Llena',
    weight: 18,
    minItems: 4,
    maxItems: 6,
    patienceSec: 48,
    moveSpeed: 2.15,
    tipMultiplier: 1.25,
    shirtColor: 0x4b7f52,
    pantsColor: 0x3b352d,
    hairColor: 0x523625,
    skinColor: 0xdca077,
  },
  impaciente: {
    id: 'impaciente',
    label: 'Casero Apurado',
    weight: 15,
    minItems: 1,
    maxItems: 3,
    patienceSec: 22,
    moveSpeed: 3.35,
    tipMultiplier: 1.15,
    shirtColor: 0xb83b4a,
    pantsColor: 0x262a34,
    hairColor: 0x1b1a1d,
    skinColor: 0xf4c7a0,
  },
  habitual: {
    id: 'habitual',
    label: 'Casero Habitual',
    weight: 15,
    minItems: 2,
    maxItems: 4,
    patienceSec: 52,
    moveSpeed: 2.55,
    tipMultiplier: 1.35,
    shirtColor: 0x7b4c94,
    pantsColor: 0x2f3b52,
    hairColor: 0x696461,
    skinColor: 0xe8b48e,
    hatColor: 0xd94832,
  },
};

export const WORKER_CONFIGS: Record<WorkerTypeId, WorkerConfig> = {
  reponedor: {
    id: 'reponedor',
    name: 'Reponedor de Verduras',
    role: 'Reposición Automática',
    description: 'Lleva verduras desde las cajas de bodega hasta los exhibidores que se están vaciando.',
    hireCost: 2400,
    upgradeCosts: [3400, 5600],
    maxLevel: 3,
    vestColor: 0x2e8540,
  },
  cajero: {
    id: 'cajero',
    name: 'Cajero de Puesto',
    role: 'Cobro Automático',
    description: 'Atiende la caja registradora y cobra a los caseros mientras tú administras el puesto.',
    hireCost: 3000,
    upgradeCosts: [4200, 6800],
    maxLevel: 3,
    vestColor: 0x256d85,
  },
  bodeguero: {
    id: 'bodeguero',
    name: 'Ayudante de Bodega',
    role: 'Abastecimiento Automático',
    description: 'Reabastece automáticamente las cajas de almacenamiento usando tu caja cuando bajan de stock.',
    hireCost: 3600,
    upgradeCosts: [4800, 7400],
    maxLevel: 3,
    vestColor: 0xd97d26,
  },
};

export const UPGRADE_COSTS = {
  carryCapacity: [1100, 2200, 3800, 6000],
  moveSpeed: [1000, 2100, 3600, 5800],
  restockSpeed: [1200, 2400, 4100, 6400],
  displayCapacity: [1500, 2900, 4800, 7200],
  stallExpansion: [4500, 9500], // Tier 1->2, Tier 2->3
  decor: [1600, 3200, 5500], // Guirnaldas, Pizarras, Maceteros y Luces
} as const;

export const MISSIONS: MissionDefinition[] = [
  {
    id: 'm1_first_sales',
    title: 'Primeros Caseros',
    description: 'Atiende y cobra a tus primeros caseros en la caja registradora.',
    type: 'sales_count',
    baseTarget: 3,
    rewardMoney: 900,
    rewardXp: 45,
  },
  {
    id: 'm2_restock_pro',
    title: 'Mesones Siempre Llenos',
    description: 'Repone verduras desde las cajas de bodega hacia los exhibidores.',
    type: 'restock_count',
    baseTarget: 10,
    rewardMoney: 1200,
    rewardXp: 65,
  },
  {
    id: 'm3_first_revenue',
    title: 'Buena Mañana en Valpo',
    description: 'Acumula ventas por el monto objetivo.',
    type: 'money_earned',
    baseTarget: 5500,
    rewardMoney: 1600,
    rewardXp: 90,
  },
  {
    id: 'm4_new_veggie',
    title: 'Más Variedad en el Puesto',
    description: 'Desbloquea una nueva verdura desde el menú de Mejoras.',
    type: 'unlock_produce',
    baseTarget: 9,
    rewardMoney: 1800,
    rewardXp: 110,
  },
  {
    id: 'm5_hire_help',
    title: 'Arma tu Equipo',
    description: 'Contrata tu primer trabajador (Reponedor, Cajero o Bodeguero).',
    type: 'hire_worker',
    baseTarget: 1,
    rewardMoney: 2400,
    rewardXp: 140,
  },
  {
    id: 'm6_expand_stall',
    title: 'Expansión Las Lilis',
    description: 'Amplía el puesto al Nivel 2 para sumar nuevos mesones.',
    type: 'expand_stall',
    baseTarget: 2,
    rewardMoney: 3500,
    rewardXp: 200,
  },
  {
    id: 'm7_market_legend',
    title: 'La Feria Más Entretenida',
    description: 'Completa ventas en gran volumen para consolidar Las Lilis.',
    type: 'sales_count',
    baseTarget: 25,
    rewardMoney: 5500,
    rewardXp: 300,
  },
  {
    id: 'm8_grand_expansion',
    title: 'Emporio de Valparaíso',
    description: 'Expande el puesto al Nivel 3 y desbloquea toda la feria.',
    type: 'expand_stall',
    baseTarget: 3,
    rewardMoney: 8000,
    rewardXp: 450,
  },
];

// Deterministic spatial coordinates for up to 19 display stands & storage crates
// Stall center at X=0. Front displays face customer aisle (+Z). Back storage at Z=-4.2.
export interface SlotPosition {
  displayX: number;
  displayZ: number;
  crateX: number;
  crateZ: number;
  tier: 1 | 2 | 3;
}

export const PRODUCE_SLOTS: SlotPosition[] = [
  // Tier 1 Front-Row Displays (slots 0..3) & Mid-Row Displays (slots 4..7)
  // Wide aisle between back crates (Z=-4.4) and mid table (Z=-1.1) and front table (Z=+2.2)
  { displayX: -4.2, displayZ: 2.3, crateX: -5.4, crateZ: -4.4, tier: 1 }, // 0 papa
  { displayX: -2.6, displayZ: 2.3, crateX: -4.1, crateZ: -4.4, tier: 1 }, // 1 zanahoria
  { displayX: -1.0, displayZ: 2.3, crateX: -2.8, crateZ: -4.4, tier: 1 }, // 2 limon
  { displayX: 0.6, displayZ: 2.3, crateX: -1.5, crateZ: -4.4, tier: 1 },  // 3 cebolla

  { displayX: -4.2, displayZ: -0.9, crateX: -0.2, crateZ: -4.4, tier: 1 }, // 4 tomate
  { displayX: -2.6, displayZ: -0.9, crateX: 1.1, crateZ: -4.4, tier: 1 },  // 5 palta
  { displayX: -1.0, displayZ: -0.9, crateX: 2.4, crateZ: -4.4, tier: 1 },  // 6 lechuga
  { displayX: 0.6, displayZ: -0.9, crateX: 3.7, crateZ: -4.4, tier: 1 },   // 7 pimenton_rojo

  // Tier 1 Unlockable slots (8..11) on east side of main tables
  { displayX: 2.2, displayZ: 2.3, crateX: 5.0, crateZ: -4.4, tier: 1 },    // 8 pimenton_verde
  { displayX: 2.2, displayZ: -0.9, crateX: 6.2, crateZ: -4.4, tier: 1 },   // 9 pimenton_amarillo
  { displayX: -5.8, displayZ: 2.3, crateX: -6.7, crateZ: -4.4, tier: 1 },  // 10 pepino
  { displayX: -5.8, displayZ: -0.9, crateX: -6.7, crateZ: -2.9, tier: 1 }, // 11 repollo

  // Tier 2 Left Wing Expansion (12..15)
  { displayX: -8.6, displayZ: 2.3, crateX: -8.8, crateZ: -4.4, tier: 2 },  // 12 apio
  { displayX: -10.2, displayZ: 2.3, crateX: -10.1, crateZ: -4.4, tier: 2 },// 13 ajo
  { displayX: -8.6, displayZ: -0.9, crateX: -11.4, crateZ: -4.4, tier: 2 },// 14 champinon
  { displayX: -10.2, displayZ: -0.9, crateX: -11.4, crateZ: -2.9, tier: 2 },// 15 brocoli

  // Tier 3 Right Wing Expansion (16..18)
  { displayX: 8.2, displayZ: 2.3, crateX: 8.4, crateZ: -4.4, tier: 3 },    // 16 coliflor
  { displayX: 9.8, displayZ: 2.3, crateX: 9.7, crateZ: -4.4, tier: 3 },    // 17 zapallo_italiano
  { displayX: 9.0, displayZ: -0.9, crateX: 11.0, crateZ: -4.4, tier: 3 },  // 18 cilantro
];

export const REGISTER_POS = { x: 4.9, z: 2.3 };
export const REGISTER_OPERATOR_POS = { x: 4.9, z: 0.9 };
export const REGISTER_QUEUE_START = { x: 4.9, z: 4.0 };
export const PLAYER_SPAWN_POS = { x: -1.2, z: 0.7 };
