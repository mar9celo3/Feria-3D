import {
  ASSET_PATHS,
  CUSTOMER_ARCHETYPES,
  DEFAULT_SETTINGS,
  DIFFICULTIES,
  MISSIONS,
  PLAYER_SPAWN_POS,
  PRODUCE_LIST,
  PRODUCE_MAP,
  PRODUCE_SLOTS,
  REGISTER_OPERATOR_POS,
  REGISTER_POS,
  REGISTER_QUEUE_START,
  SAVE_STORAGE_KEY,
  UPGRADE_COSTS,
  WORKER_CONFIGS,
} from './config';
import { FeriaAudio } from './audio';
import {
  drawCustomer2D,
  drawPlayableCharacter2D,
  drawWorker2D,
} from './canvas2d/characters2d';
import { drawPixelDitherBand, drawSnesBox } from './canvas2d/pixelArt';
import { drawProduce2D } from './canvas2d/vegetables2d';
import {
  applyXpGain,
  checkHardModeFailure,
  createInitialSaveData,
  deserializeSaveData,
  evaluateMissionProgress,
  formatCLP,
  getCheckoutDuration,
  getDisplayMaxCapacity,
  getMaxCarryCapacity,
  getMissionTarget,
  getPlayerMoveSpeed,
  getRestockCooldown,
  getRetailItemPrice,
  getUpgradeCost,
  getWholesalePackCost,
  getWorkerActionCost,
  getXpToNextLevel,
  resolveCircleAABBCollision,
  serializeSaveData,
} from './rules';
import type {
  AABB,
  CharacterId,
  CustomerArchetypeId,
  DifficultyId,
  GamePhase,
  GameSettings,
  HudSnapshot,
  ProduceId,
  ProximityAction,
  SaveData,
  WorkerTypeId,
} from './types';

interface CustomerEntity {
  id: number;
  archetype: CustomerArchetypeId;
  x: number;
  z: number;
  facingX: number;
  walkPhase: number;
  moving: boolean;
  targetX: number;
  targetZ: number;
  exitX: number;
  state: 'shopping' | 'waiting_stock' | 'queuing' | 'leaving_happy' | 'leaving_angry';
  wishlist: ProduceId[];
  bag: ProduceId[];
  currentWant: ProduceId | null;
  patience: number;
  maxPatience: number;
  waitStockTimer: number;
  checkoutProgress: number;
  bubble?: { text: string; bg: string };
  bubbleTimer: number;
}

interface WorkerEntity {
  type: WorkerTypeId;
  x: number;
  z: number;
  facingX: number;
  walkPhase: number;
  moving: boolean;
  carrying: ProduceId[];
  targetProduce: ProduceId | null;
  state: 'idle' | 'to_crate' | 'to_display' | 'patrol';
  actionTimer: number;
  patrolDir: number;
}

interface Particle2D {
  active: boolean;
  x: number;
  z: number;
  yOffset: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  kind: 'coin' | 'sparkle';
  color: string;
}

interface FloatingPopup {
  x: number;
  z: number;
  yOffset: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

const INK = '#1B2D20';
const PX_PER_M = 64; // world meters -> base 2D screen pixels

export class FeriaGameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private logoImg: HTMLImageElement;
  private logoLoaded = false;
  private staticBgCanvas: HTMLCanvasElement;
  private audio = new FeriaAudio();

  private phase: GamePhase = 'title';
  private save: SaveData;
  private settings: GameSettings = { ...DEFAULT_SETTINGS };

  // World collision state
  private obstacles: AABB[] = [];
  private playBounds: AABB = { minX: -7.2, maxX: 7.2, minZ: -5.2, maxZ: 6.2 };

  // Player state
  private playerX = PLAYER_SPAWN_POS.x;
  private playerZ = PLAYER_SPAWN_POS.z;
  private playerFacingX = 1;
  private playerWalkPhase = 0;
  private playerMoving = false;
  private playerCarrying: ProduceId[] = [];
  private restockTimer = 0;
  private pickupBounce = 0;

  // Input & 2D Camera state
  private keys = new Set<string>();
  private joyX = 0;
  private joyY = 0;
  private sprintHeld = false;
  private camX = -4.6;
  private camZ = -1.6;
  private camZoom = 0.84;
  private cameraPanOffsetX = 0;
  private cameraZoomPreset = 0;
  private isDraggingCamera = false;
  private dragStartX = 0;
  private dragStartPan = 0;

  // Dynamic entities
  private customers: CustomerEntity[] = [];
  private nextCustomerId = 1;
  private spawnTimer = 2.0;
  private workers = new Map<WorkerTypeId, WorkerEntity>();
  private particles: Particle2D[] = [];
  private particleCursor = 0;
  private popups: FloatingPopup[] = [];

  // Loop & timers
  private frameId = 0;
  private delayTimerId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private elapsed = 0;
  private hudEmitTimer = 0;
  private autoSaveTimer = 0;
  private toastCounter = 1;
  private activeToast: { id: number; text: string; tone: 'success' | 'warning' | 'info' } | null = null;
  private toastTimer = 0;
  private gameOverReason: 'bankrupt' | 'walkouts' | 'victory' | undefined;
  private proximity: ProximityAction = { type: 'none', label: '' };

  constructor(
    container: HTMLElement,
    initialSettings: GameSettings,
    onHudUpdate: (snapshot: HudSnapshot) => void,
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.onHudUpdate = onHudUpdate;

    const existing = this.loadSavedProgress();
    this.save = existing || createInitialSaveData('normal', 'lili');

    // High-DPI 2D Canvas setup
    this.canvas = document.createElement('canvas');
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;
    this.resizeCanvas();

    // Load user's attached Las Lilis emblem for the 2D painted stall signboard
    this.logoImg = new Image();
    this.logoImg.onload = () => {
      this.logoLoaded = true;
    };
    this.logoImg.src = ASSET_PATHS.logo;

    // Pre-render the colorful Valparaíso hillside, Cerro houses & cobblestone street once
    this.staticBgCanvas = this.buildStaticBackdropCanvas();

    this.initParticlePool();
    this.syncWorldToSave();

    // Pre-spawn 3 friendly ambient caseros for a lively colorful title scene
    this.spawnCustomer();
    this.spawnCustomer();
    this.spawnCustomer();

    this.audio.configure(
      this.settings.soundEnabled,
      this.settings.musicEnabled,
      this.settings.sfxVolume,
    );

    this.bindEvents();
    this.emitHud();
    this.lastTimestamp = performance.now();
    this.tick();
  }

  private resizeCanvas() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const q = this.settings.graphicsQuality;
    const maxDpr = q === 'baja' ? 1 : q === 'media' ? 1.5 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private initParticlePool() {
    for (let i = 0; i < 70; i++) {
      this.particles.push({
        active: false,
        x: 0,
        z: 0,
        yOffset: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.6,
        kind: 'coin',
        color: '#FFD23F',
      });
    }
  }

  private spawnParticles(x: number, z: number, count: number, kind: 'coin' | 'sparkle') {
    const colors = kind === 'coin'
      ? ['#FFD23F', '#FFB627', '#FFF08A']
      : ['#5BE36B', '#FFD23F', '#FF7E47', '#49C6E5'];
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particles.length;
      const angle = Math.random() * Math.PI * 2;
      const spd = 1.1 + Math.random() * 2.2;
      p.active = true;
      p.x = x;
      p.z = z;
      p.yOffset = 22;
      p.vx = Math.cos(angle) * spd;
      p.vz = Math.sin(angle) * spd * 0.6;
      p.vy = 95 + Math.random() * 85;
      p.life = 0;
      p.maxLife = 0.55 + Math.random() * 0.25;
      p.kind = kind;
      p.color = colors[i % colors.length];
    }
  }

  private spawnPopup(x: number, z: number, text: string, color = '#1F5E34') {
    this.popups.push({
      x,
      z,
      yOffset: 44,
      text,
      color,
      life: 0,
      maxLife: 1.15,
    });
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.canvas.addEventListener('pointerdown', this.handleCanvasPointerDown);
    window.addEventListener('pointermove', this.handleCanvasPointerMove);
    window.addEventListener('pointerup', this.handleCanvasPointerUp);
  }

  private handleResize = () => {
    if (!this.disposed) this.resizeCanvas();
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    this.audio.unlock(true);
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      if (this.phase === 'playing') e.preventDefault();
    }
    this.keys.add(code);

    if (this.phase === 'playing') {
      if (code === 'KeyE' || code === 'Space') {
        this.triggerPrimaryAction();
      } else if (code === 'KeyC') {
        this.cycleCameraZoom();
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleWindowBlur = () => {
    this.keys.clear();
    this.sprintHeld = false;
    this.joyX = 0;
    this.joyY = 0;
    this.isDraggingCamera = false;
  };

  private handleVisibilityChange = () => {
    if (document.hidden) this.handleWindowBlur();
  };

  private handleCanvasPointerDown = (e: PointerEvent) => {
    this.audio.unlock(true);
    if (this.phase !== 'playing') return;
    this.isDraggingCamera = true;
    this.dragStartX = e.clientX;
    this.dragStartPan = this.cameraPanOffsetX;
  };

  private handleCanvasPointerMove = (e: PointerEvent) => {
    if (!this.isDraggingCamera || this.phase !== 'playing') return;
    const dx = e.clientX - this.dragStartX;
    this.cameraPanOffsetX = Math.max(-4.5, Math.min(4.5, this.dragStartPan - dx / 90));
  };

  private handleCanvasPointerUp = () => {
    this.isDraggingCamera = false;
  };

  // --- Public API ---

  public hasSavedProgress(): boolean {
    return this.loadSavedProgress() !== null;
  }

  public getSavedSummary(): { difficulty: DifficultyId; level: number; money: number; character: CharacterId } | null {
    const saved = this.loadSavedProgress();
    if (!saved) return null;
    return {
      difficulty: saved.difficulty,
      level: saved.level,
      money: saved.money,
      character: saved.character,
    };
  }

  private loadSavedProgress(): SaveData | null {
    try {
      const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
      return deserializeSaveData(raw);
    } catch {
      return null;
    }
  }

  public persistSave() {
    try {
      window.localStorage.setItem(SAVE_STORAGE_KEY, serializeSaveData(this.save));
    } catch {
      // ignore
    }
  }

  public startNewGame(difficulty: DifficultyId, character: CharacterId) {
    this.audio.unlock(false);
    this.audio.playUpgrade();
    this.save = createInitialSaveData(difficulty, character);
    this.gameOverReason = undefined;
    this.resetSessionEntities();
    this.syncWorldToSave();
    this.phase = 'playing';
    this.cameraPanOffsetX = 0;
    this.spawnCustomer();
    this.spawnCustomer();
    this.persistSave();
    this.showToast(`¡Bienvenidos a Las Lilis! Modo ${DIFFICULTIES[difficulty].subtitle}`, 'info');
    this.emitHud();
  }

  public continueGame() {
    this.audio.unlock(false);
    this.audio.playClick();
    const saved = this.loadSavedProgress();
    if (saved) this.save = saved;
    this.gameOverReason = undefined;
    this.resetSessionEntities();
    this.syncWorldToSave();
    this.phase = 'playing';
    this.cameraPanOffsetX = 0;
    this.spawnCustomer();
    this.spawnCustomer();
    this.showToast(`¡De vuelta en la feria! Nivel ${this.save.level}`, 'info');
    this.emitHud();
  }

  public setPhase(next: GamePhase) {
    if (next === 'playing') {
      this.audio.unlock(false);
      this.keys.clear();
    } else {
      this.persistSave();
      this.keys.clear();
    }
    this.phase = next;
    this.emitHud();
  }

  public updateSettings(next: GameSettings) {
    this.settings = { ...next };
    this.audio.configure(next.soundEnabled, next.musicEnabled, next.sfxVolume);
    this.resizeCanvas();
  }

  public setJoystickVector(x: number, y: number) {
    this.audio.unlock(true);
    this.joyX = Math.max(-1, Math.min(1, x));
    this.joyY = Math.max(-1, Math.min(1, y));
  }

  public setSprintHeld(held: boolean) {
    this.sprintHeld = held;
  }

  public cycleCameraZoom() {
    this.cameraZoomPreset = (this.cameraZoomPreset + 1) % 3;
    this.cameraPanOffsetX = 0;
    this.audio.playClick();
  }

  public triggerPrimaryAction() {
    if (this.phase !== 'playing') return;
    this.audio.unlock(true);
    const prox = this.proximity;
    if (prox.type === 'checkout') {
      const front = this.getFrontQueueCustomer();
      if (front) {
        front.checkoutProgress += 0.48;
        this.audio.playClick();
        if (front.checkoutProgress >= 1) {
          this.completeCustomerCheckout(front);
        }
      }
      return;
    }
    if (prox.type === 'buy_stock' && prox.produceId) {
      this.buyWholesaleStock(prox.produceId, 10);
      return;
    }
    if (prox.type === 'pickup_crate' && prox.produceId) {
      this.tryPickupFromCrate(prox.produceId, true);
      return;
    }
    if (prox.type === 'restock_display' && prox.produceId) {
      this.tryRestockDisplay(prox.produceId, true);
    }
  }

  public buyWholesaleStock(produceId: ProduceId, qty = 10): boolean {
    const cost = getWholesalePackCost(produceId, qty, this.save.difficulty);
    if (this.save.money < cost) {
      this.audio.playError();
      this.showToast(`Necesitas ${formatCLP(cost)} para comprar ${PRODUCE_MAP[produceId].name}`, 'warning');
      return false;
    }
    this.save.money -= cost;
    this.save.storageStock[produceId] = (this.save.storageStock[produceId] || 0) + qty;
    this.audio.playPickup();
    const slot = PRODUCE_SLOTS[PRODUCE_MAP[produceId].slotIndex];
    this.spawnParticles(slot.crateX, slot.crateZ, 9, 'sparkle');
    this.spawnPopup(slot.crateX, slot.crateZ, `+${qty} bodega`, '#1F5E34');
    this.showToast(`+${qty} ${PRODUCE_MAP[produceId].name} en bodega`, 'success');
    this.persistSave();
    this.emitHud();
    return true;
  }

  public unlockProduce(produceId: ProduceId): boolean {
    const prod = PRODUCE_MAP[produceId];
    if (!prod || this.save.unlockedProduce.includes(produceId)) return false;
    if (prod.requiredTier > this.save.upgrades.stallTier) {
      this.audio.playError();
      this.showToast(`Amplía el puesto al Nivel ${prod.requiredTier} primero`, 'warning');
      return false;
    }
    if (this.save.money < prod.unlockCost) {
      this.audio.playError();
      this.showToast(`Falta dinero (${formatCLP(prod.unlockCost)})`, 'warning');
      return false;
    }
    this.save.money -= prod.unlockCost;
    this.save.unlockedProduce.push(produceId);
    this.save.displayStock[produceId] = 5;
    this.save.storageStock[produceId] = 12;
    this.audio.playUpgrade();
    this.syncWorldToSave();
    const slot = PRODUCE_SLOTS[prod.slotIndex];
    this.spawnParticles(slot.displayX, slot.displayZ, 16, 'sparkle');
    this.showToast(`¡Nuevo producto: ${prod.name}!`, 'success');
    this.checkMissionCompletion();
    this.persistSave();
    this.emitHud();
    return true;
  }

  public buyUpgrade(
    kind: 'carryCapacity' | 'moveSpeed' | 'restockSpeed' | 'displayCapacity' | 'stallExpansion' | 'decor',
  ): boolean {
    const u = this.save.upgrades;
    let levelIdx = 0;
    if (kind === 'carryCapacity') levelIdx = u.carryCapacityLevel;
    else if (kind === 'moveSpeed') levelIdx = u.moveSpeedLevel;
    else if (kind === 'restockSpeed') levelIdx = u.restockSpeedLevel;
    else if (kind === 'displayCapacity') levelIdx = u.displayCapacityLevel;
    else if (kind === 'stallExpansion') levelIdx = u.stallTier - 1;
    else if (kind === 'decor') levelIdx = u.decorLevel;

    const cost = getUpgradeCost(kind, levelIdx);
    if (cost === null) return false;
    if (this.save.money < cost) {
      this.audio.playError();
      this.showToast(`Necesitas ${formatCLP(cost)}`, 'warning');
      return false;
    }

    this.save.money -= cost;
    if (kind === 'carryCapacity') u.carryCapacityLevel += 1;
    else if (kind === 'moveSpeed') u.moveSpeedLevel += 1;
    else if (kind === 'restockSpeed') u.restockSpeedLevel += 1;
    else if (kind === 'displayCapacity') u.displayCapacityLevel += 1;
    else if (kind === 'stallExpansion') u.stallTier = Math.min(3, u.stallTier + 1) as 1 | 2 | 3;
    else if (kind === 'decor') u.decorLevel += 1;

    this.audio.playUpgrade();
    this.spawnParticles(this.playerX, this.playerZ, 16, 'coin');
    this.syncWorldToSave();

    const labels: Record<typeof kind, string> = {
      carryCapacity: `¡Capacidad aumentada a ${getMaxCarryCapacity(u)} verduras!`,
      moveSpeed: '¡Velocidad de movimiento mejorada!',
      restockSpeed: '¡Reposición y cobro más rápidos!',
      displayCapacity: `¡Exhibidores ampliados a ${getDisplayMaxCapacity(u)} unidades!`,
      stallExpansion: `¡Puesto Las Lilis ampliado al Nivel ${u.stallTier}!`,
      decor: '¡Nueva decoración de Valparaíso instalada! (+8% propinas)',
    };
    this.showToast(labels[kind], 'success');
    this.checkMissionCompletion();
    this.persistSave();
    this.emitHud();
    return true;
  }

  public hireOrUpgradeWorker(workerId: WorkerTypeId): boolean {
    const state = this.save.workers[workerId];
    const cost = getWorkerActionCost(workerId, state.hired, state.level);
    if (cost === null) return false;
    if (this.save.money < cost) {
      this.audio.playError();
      this.showToast(`Necesitas ${formatCLP(cost)}`, 'warning');
      return false;
    }

    this.save.money -= cost;
    if (!state.hired) {
      state.hired = true;
      state.level = 1;
      this.showToast(`¡${WORKER_CONFIGS[workerId].name} contratado!`, 'success');
    } else {
      state.level = Math.min(3, state.level + 1);
      this.showToast(`¡${WORKER_CONFIGS[workerId].name} subió a Nivel ${state.level}!`, 'success');
    }
    this.audio.playUpgrade();
    this.syncWorkersToSave();
    this.checkMissionCompletion();
    this.persistSave();
    this.emitHud();
    return true;
  }

  public clearCarryingStack() {
    if (this.playerCarrying.length === 0) return;
    for (const id of this.playerCarrying) {
      this.save.storageStock[id] = (this.save.storageStock[id] || 0) + 1;
    }
    this.playerCarrying = [];
    this.audio.playClick();
    this.showToast('Verduras devueltas a bodega', 'info');
    this.emitHud();
  }

  // --- World Sync ---

  private resetSessionEntities() {
    this.playerX = PLAYER_SPAWN_POS.x;
    this.playerZ = PLAYER_SPAWN_POS.z;
    this.playerFacingX = 1;
    this.playerCarrying = [];
    this.customers = [];
    this.spawnTimer = 1.5;
    this.workers.clear();
    this.popups = [];
  }

  private syncWorldToSave() {
    const tier = this.save.upgrades.stallTier;
    this.playBounds.minX = tier >= 2 ? -12.1 : -7.2;
    this.playBounds.maxX = tier >= 3 ? 12.1 : 7.2;

    this.obstacles = [
      {
        minX: REGISTER_POS.x - 1.0,
        maxX: REGISTER_POS.x + 1.0,
        minZ: REGISTER_POS.z - 0.7,
        maxZ: REGISTER_POS.z + 0.7,
      },
    ];

    const unlockedSet = new Set(this.save.unlockedProduce);
    for (const prod of PRODUCE_LIST) {
      if (!unlockedSet.has(prod.id) || prod.requiredTier > tier) continue;
      const slot = PRODUCE_SLOTS[prod.slotIndex];
      this.obstacles.push({
        minX: slot.displayX - 0.68,
        maxX: slot.displayX + 0.68,
        minZ: slot.displayZ - 0.54,
        maxZ: slot.displayZ + 0.54,
      });
      this.obstacles.push({
        minX: slot.crateX - 0.54,
        maxX: slot.crateX + 0.54,
        minZ: slot.crateZ - 0.48,
        maxZ: slot.crateZ + 0.48,
      });
    }

    this.syncWorkersToSave();
  }

  private syncWorkersToSave() {
    (['reponedor', 'cajero', 'bodeguero'] as WorkerTypeId[]).forEach((type) => {
      const shouldExist = this.save.workers[type].hired;
      const exists = this.workers.has(type);
      if (shouldExist && !exists) {
        let startX = -3.2;
        let startZ = -2.4;
        if (type === 'cajero') {
          startX = REGISTER_OPERATOR_POS.x;
          startZ = REGISTER_OPERATOR_POS.z;
        } else if (type === 'bodeguero') {
          startX = 0;
          startZ = -3.15;
        }
        this.workers.set(type, {
          type,
          x: startX,
          z: startZ,
          facingX: 1,
          walkPhase: 0,
          moving: false,
          carrying: [],
          targetProduce: null,
          state: type === 'bodeguero' ? 'patrol' : 'idle',
          actionTimer: 0,
          patrolDir: 1,
        });
      } else if (!shouldExist && exists) {
        this.workers.delete(type);
      }
    });
  }

  // --- Simulation Loop ---

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.elapsed += dt;

    if (this.phase === 'title') {
      this.updateTitleCamera(dt);
      this.updateCustomers(dt, true);
    } else if (this.phase === 'playing') {
      this.updatePlayer(dt);
      this.updateProximityAndAutoActions(dt);
      this.updateCustomers(dt, false);
      this.updateWorkers(dt);
      this.updateParticles(dt);
      this.updatePlayCamera(dt);

      if (this.toastTimer > 0) {
        this.toastTimer -= dt;
        if (this.toastTimer <= 0) this.activeToast = null;
      }

      this.autoSaveTimer += dt;
      if (this.autoSaveTimer >= 5.0) {
        this.autoSaveTimer = 0;
        this.persistSave();
      }

      this.hudEmitTimer += dt;
      if (this.hudEmitTimer >= 0.14) {
        this.hudEmitTimer = 0;
        this.emitHud();
      }
    } else {
      this.updateParticles(dt * 0.25);
    }

    this.render2D();
    // Give the compositor an 8ms idle commit window (still < 16.6ms for 60Hz vsync on real displays)
    this.delayTimerId = window.setTimeout(() => {
      if (!this.disposed) this.frameId = window.requestAnimationFrame(this.tick);
    }, 8);
  };

  private updateTitleCamera(dt: number) {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const isWide = w / h > 1.15;
    const targetX = (isWide ? -4.7 : 0) + Math.sin(this.elapsed * 0.35) * 0.55;
    const targetZ = isWide ? -1.65 : -1.5;
    const fitZoomW = isWide ? w / 1640 : w / 920;
    const fitZoomH = h / 1040;
    const targetZoom = isWide
      ? Math.max(0.68, Math.min(0.88, Math.min(fitZoomW, fitZoomH)))
      : Math.max(0.42, Math.min(0.62, fitZoomW));
    const k = 1 - Math.exp(-5 * dt);
    this.camX += (targetX - this.camX) * k;
    this.camZ += (targetZ - this.camZ) * k;
    this.camZoom += (targetZoom - this.camZoom) * k;
  }

  private updatePlayCamera(dt: number) {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const isPortrait = w < h * 0.85;
    const baseZoom = isPortrait
      ? Math.max(0.48, Math.min(0.62, w / 700))
      : Math.max(0.74, Math.min(0.92, Math.min(w / 1480, h / 960)));
    const presetMult = this.cameraZoomPreset === 0 ? 1.0 : this.cameraZoomPreset === 1 ? 1.18 : 0.82;
    const targetZoom = baseZoom * presetMult;
    const targetX = this.playerX * (isPortrait ? 0.82 : 0.55) + this.cameraPanOffsetX;
    const targetZ = this.playerZ * 0.38 - (isPortrait ? 1.15 : 1.45);

    const k = 1 - Math.exp(-7.5 * dt);
    this.camX += (targetX - this.camX) * k;
    this.camZ += (targetZ - this.camZ) * k;
    this.camZoom += (targetZoom - this.camZoom) * k;
  }

  private updatePlayer(dt: number) {
    let moveX = this.joyX;
    let moveZ = this.joyY;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;

    const mag = Math.hypot(moveX, moveZ);
    const sprinting = this.sprintHeld || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    if (mag > 0.08) {
      const clampedMag = Math.min(1, mag);
      const nx = moveX / mag;
      const nz = moveZ / mag;
      const speed = getPlayerMoveSpeed(this.save.upgrades, sprinting) * clampedMag;
      const nextPos = resolveCircleAABBCollision(
        this.playerX + nx * speed * dt,
        this.playerZ + nz * speed * dt,
        0.46,
        this.obstacles,
        this.playBounds,
      );
      const movedDist = Math.hypot(nextPos.x - this.playerX, nextPos.z - this.playerZ);
      this.playerX = nextPos.x;
      this.playerZ = nextPos.z;
      if (Math.abs(nx) > 0.15) this.playerFacingX = nx > 0 ? 1 : -1;
      this.playerMoving = movedDist > 0.002;
      this.playerWalkPhase += (movedDist / Math.max(dt, 0.001)) * dt * 3.1;
    } else {
      this.playerMoving = false;
    }

    if (this.pickupBounce > 0) {
      this.pickupBounce = Math.max(0, this.pickupBounce - dt * 5.2);
    }
  }

  private updateProximityAndAutoActions(dt: number) {
    this.restockTimer = Math.max(0, this.restockTimer - dt);
    let nextProx: ProximityAction = { type: 'none', label: '' };

    // 1. Register proximity
    const regDist = Math.hypot(
      this.playerX - REGISTER_OPERATOR_POS.x,
      this.playerZ - REGISTER_OPERATOR_POS.z,
    );
    const frontCust = this.getFrontQueueCustomer();
    if (regDist < 1.65 && frontCust) {
      const total = this.calculateCustomerBasketTotal(frontCust);
      nextProx = {
        type: 'checkout',
        label: `Cobrar ${formatCLP(total)}`,
        sublabel: `${frontCust.bag.length} productos`,
      };
      const duration = getCheckoutDuration(
        this.save.difficulty,
        this.save.upgrades,
        frontCust.bag.length,
      );
      frontCust.checkoutProgress += dt / duration;
      if (frontCust.checkoutProgress >= 1) {
        this.completeCustomerCheckout(frontCust);
      }
      this.proximity = nextProx;
      return;
    }

    // 2. Display stands
    let closestStandDist = 1.68;
    let closestStandId: ProduceId | null = null;
    for (const id of this.save.unlockedProduce) {
      const prod = PRODUCE_MAP[id];
      if (prod.requiredTier > this.save.upgrades.stallTier) continue;
      const slot = PRODUCE_SLOTS[prod.slotIndex];
      const dist = Math.hypot(this.playerX - slot.displayX, this.playerZ - slot.displayZ);
      if (dist < closestStandDist) {
        closestStandDist = dist;
        closestStandId = id;
      }
    }

    if (closestStandId) {
      const maxCap = getDisplayMaxCapacity(this.save.upgrades);
      const currentStock = this.save.displayStock[closestStandId] || 0;
      if (this.playerCarrying.includes(closestStandId) && currentStock < maxCap) {
        nextProx = {
          type: 'restock_display',
          label: `Reponer ${PRODUCE_MAP[closestStandId].name}`,
          sublabel: `${currentStock}/${maxCap}`,
          produceId: closestStandId,
        };
        if (this.restockTimer <= 0) this.tryRestockDisplay(closestStandId, false);
        this.proximity = nextProx;
        return;
      }
    }

    // 3. Storage crates
    let closestCrateDist = 1.65;
    let closestCrateId: ProduceId | null = null;
    for (const id of this.save.unlockedProduce) {
      const prod = PRODUCE_MAP[id];
      if (prod.requiredTier > this.save.upgrades.stallTier) continue;
      const slot = PRODUCE_SLOTS[prod.slotIndex];
      const dist = Math.hypot(this.playerX - slot.crateX, this.playerZ - slot.crateZ);
      if (dist < closestCrateDist) {
        closestCrateDist = dist;
        closestCrateId = id;
      }
    }

    if (closestCrateId) {
      const stock = this.save.storageStock[closestCrateId] || 0;
      const maxCarry = getMaxCarryCapacity(this.save.upgrades);
      if (stock <= 0) {
        const packCost = getWholesalePackCost(closestCrateId, 10, this.save.difficulty);
        nextProx = {
          type: 'buy_stock',
          label: `Comprar +10 ${PRODUCE_MAP[closestCrateId].shortName}`,
          sublabel: formatCLP(packCost),
          produceId: closestCrateId,
          cost: packCost,
        };
      } else if (this.playerCarrying.length < maxCarry) {
        nextProx = {
          type: 'pickup_crate',
          label: `Recoger ${PRODUCE_MAP[closestCrateId].name}`,
          sublabel: `Bodega: ${stock}`,
          produceId: closestCrateId,
        };
        if (this.restockTimer <= 0) this.tryPickupFromCrate(closestCrateId, false);
      } else {
        nextProx = { type: 'none', label: 'Brazos llenos · Lleva al exhibidor' };
      }
    }

    this.proximity = nextProx;
  }

  private tryPickupFromCrate(produceId: ProduceId, burst: boolean) {
    const maxCarry = getMaxCarryCapacity(this.save.upgrades);
    const available = this.save.storageStock[produceId] || 0;
    if (available <= 0 || this.playerCarrying.length >= maxCarry) return;

    const count = burst ? Math.min(2, available, maxCarry - this.playerCarrying.length) : 1;
    this.save.storageStock[produceId] -= count;
    for (let i = 0; i < count; i++) this.playerCarrying.push(produceId);
    this.restockTimer = getRestockCooldown(this.save.difficulty, this.save.upgrades);
    this.pickupBounce = 1;
    this.audio.playPickup();
    const slot = PRODUCE_SLOTS[PRODUCE_MAP[produceId].slotIndex];
    this.spawnParticles(slot.crateX, slot.crateZ, 4, 'sparkle');
    this.emitHud();
  }

  private tryRestockDisplay(produceId: ProduceId, burst: boolean) {
    const maxCap = getDisplayMaxCapacity(this.save.upgrades);
    if ((this.save.displayStock[produceId] || 0) >= maxCap) return;

    const maxTransfer = burst ? 2 : 1;
    let moved = 0;
    while (moved < maxTransfer && this.save.displayStock[produceId] < maxCap) {
      const idx = this.playerCarrying.lastIndexOf(produceId);
      if (idx === -1) break;
      this.playerCarrying.splice(idx, 1);
      this.save.displayStock[produceId] += 1;
      this.save.restockCount += 1;
      moved += 1;
    }
    if (moved > 0) {
      this.restockTimer = getRestockCooldown(this.save.difficulty, this.save.upgrades);
      this.pickupBounce = 1;
      this.audio.playRestock();
      const slot = PRODUCE_SLOTS[PRODUCE_MAP[produceId].slotIndex];
      this.spawnParticles(slot.displayX, slot.displayZ, 6, 'sparkle');
      this.checkMissionCompletion();
      this.emitHud();
    }
  }

  // --- Customer AI ---

  private pickArchetype(): CustomerArchetypeId {
    const list = Object.values(CUSTOMER_ARCHETYPES);
    const total = list.reduce((sum, a) => sum + a.weight, 0);
    let r = Math.random() * total;
    for (const a of list) {
      r -= a.weight;
      if (r <= 0) return a.id;
    }
    return 'senora';
  }

  private spawnCustomer() {
    const diff = DIFFICULTIES[this.save.difficulty];
    if (this.customers.length >= diff.maxCustomers) return;

    const archetype = this.pickArchetype();
    const cfg = CUSTOMER_ARCHETYPES[archetype];
    const fromLeft = Math.random() < 0.5;
    const startX = fromLeft ? -14.5 : 14.5;
    const startZ = 5.4 + Math.random() * 1.4;

    const baseItems =
      cfg.minItems + Math.floor(Math.random() * (cfg.maxItems - cfg.minItems + 1));
    const itemCount = Math.max(1, Math.min(6, Math.round(baseItems * diff.demandMultiplier)));
    const unlocked = this.save.unlockedProduce;
    const wishlist: ProduceId[] = [];
    for (let i = 0; i < itemCount; i++) {
      wishlist.push(unlocked[Math.floor(Math.random() * unlocked.length)]);
    }

    const firstWant = wishlist.shift() || unlocked[0];
    const slot = PRODUCE_SLOTS[PRODUCE_MAP[firstWant].slotIndex];
    const maxPatience = cfg.patienceSec * diff.patienceMultiplier;

    this.customers.push({
      id: this.nextCustomerId++,
      archetype,
      x: startX,
      z: startZ,
      facingX: fromLeft ? 1 : -1,
      walkPhase: Math.random() * Math.PI * 2,
      moving: true,
      targetX: slot.displayX + (Math.random() - 0.5) * 0.4,
      targetZ: slot.displayZ + 1.25,
      exitX: fromLeft ? 16.0 : -16.0,
      state: 'shopping',
      wishlist,
      bag: [],
      currentWant: firstWant,
      patience: maxPatience,
      maxPatience,
      waitStockTimer: 0,
      checkoutProgress: 0,
      bubbleTimer: 0,
    });
  }

  private getQueueCustomers(): CustomerEntity[] {
    return this.customers.filter((c) => c.state === 'queuing');
  }

  private getFrontQueueCustomer(): CustomerEntity | null {
    const queue = this.getQueueCustomers();
    if (queue.length === 0) return null;
    const front = queue[0];
    const dist = Math.hypot(front.x - REGISTER_QUEUE_START.x, front.z - REGISTER_QUEUE_START.z);
    return dist < 1.1 ? front : null;
  }

  private calculateCustomerBasketTotal(c: CustomerEntity): number {
    const arch = CUSTOMER_ARCHETYPES[c.archetype];
    return c.bag.reduce(
      (sum, id) =>
        sum +
        getRetailItemPrice(id, this.save.difficulty, this.save.upgrades.decorLevel, arch.tipMultiplier),
      0,
    );
  }

  private completeCustomerCheckout(c: CustomerEntity) {
    const total = this.calculateCustomerBasketTotal(c);
    this.save.money += total;
    this.save.totalEarned += total;
    this.save.salesCount += 1;
    this.save.happyCustomers += 1;
    this.save.reputation = Math.min(100, this.save.reputation + 2);

    const xpGain = c.bag.reduce((sum, id) => sum + PRODUCE_MAP[id].xpValue, 6);
    const lv = applyXpGain(this.save.level, this.save.xp, xpGain);
    this.save.level = lv.level;
    this.save.xp = lv.xp;

    c.state = 'leaving_happy';
    c.targetX = c.exitX;
    c.targetZ = 6.3;
    c.bubble = { text: `+${formatCLP(total)}`, bg: '#D6F8CA' };
    c.bubbleTimer = 2.4;

    this.audio.playCashRegister();
    this.spawnParticles(REGISTER_POS.x, REGISTER_POS.z, 14, 'coin');
    this.spawnPopup(REGISTER_POS.x, REGISTER_POS.z, `+${formatCLP(total)}`, '#1F5E34');

    if (lv.leveledUp) {
      this.audio.playLevelUp();
      this.showToast(`¡Subiste a Nivel ${this.save.level}!`, 'success');
    }
    this.checkMissionCompletion();
    this.emitHud();
  }

  private handleCustomerAngryLeave(c: CustomerEntity, reason: string) {
    const diff = DIFFICULTIES[this.save.difficulty];
    c.state = 'leaving_angry';
    c.targetX = c.exitX;
    c.targetZ = 6.5;
    c.bubble = { text: reason, bg: '#FFD4CE' };
    c.bubbleTimer = 2.6;

    this.save.angryWalkouts += 1;
    this.save.reputation = Math.max(0, this.save.reputation - (this.save.difficulty === 'dificil' ? 12 : 6));
    if (diff.angryWalkoutMoneyPenalty > 0) {
      this.save.money = Math.max(0, this.save.money - diff.angryWalkoutMoneyPenalty);
    }
    this.audio.playCustomerAngry();
    this.showToast(
      diff.angryWalkoutMoneyPenalty > 0
        ? `¡Se fue un casero molesto! (-${formatCLP(diff.angryWalkoutMoneyPenalty)})`
        : '¡Un casero se marchó esperando!',
      'warning',
    );

    const fail = checkHardModeFailure(this.save);
    if (fail) {
      this.gameOverReason = fail;
      this.phase = 'gameover';
      this.persistSave();
    }
    this.emitHud();
  }

  private updateCustomers(dt: number, titleAmbientOnly: boolean) {
    const diff = DIFFICULTIES[this.save.difficulty];
    this.spawnTimer -= dt;
    const cap = titleAmbientOnly ? 4 : diff.maxCustomers;
    if (this.spawnTimer <= 0 && this.customers.length < cap) {
      this.spawnCustomer();
      this.spawnTimer = titleAmbientOnly ? 3.2 : diff.spawnIntervalSec * (0.85 + Math.random() * 0.3);
    }

    const queue = this.getQueueCustomers();

    for (let i = this.customers.length - 1; i >= 0; i--) {
      const c = this.customers[i];
      const cfg = CUSTOMER_ARCHETYPES[c.archetype];

      if (c.bubble && c.bubbleTimer > 0) {
        c.bubbleTimer -= dt;
        if (c.bubbleTimer <= 0) c.bubble = undefined;
      }

      if (c.state === 'queuing') {
        const qIdx = queue.indexOf(c);
        c.targetX = REGISTER_QUEUE_START.x + qIdx * 1.1;
        c.targetZ = REGISTER_QUEUE_START.z + (qIdx > 0 ? 0.5 : 0);
      }

      const dx = c.targetX - c.x;
      const dz = c.targetZ - c.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 0.16) {
        const step = Math.min(dist, cfg.moveSpeed * dt);
        c.x += (dx / dist) * step;
        c.z += (dz / dist) * step;
        if (Math.abs(dx) > 0.1) c.facingX = dx > 0 ? 1 : -1;
        c.moving = true;
        c.walkPhase += cfg.moveSpeed * dt * 3.0;
      } else {
        c.moving = false;
        if (c.state === 'shopping' && c.currentWant) {
          if (titleAmbientOnly) {
            c.state = 'leaving_happy';
            c.targetX = c.exitX;
            c.targetZ = 6.2;
          } else {
            const avail = this.save.displayStock[c.currentWant] || 0;
            if (avail > 0) {
              this.save.displayStock[c.currentWant] -= 1;
              c.bag.push(c.currentWant);
              this.advanceCustomerWishlist(c);
            } else {
              c.state = 'waiting_stock';
              c.waitStockTimer = 5.5 * diff.patienceMultiplier;
              c.bubble = { text: `¿${PRODUCE_MAP[c.currentWant].shortName}?`, bg: '#FFF0BF' };
              c.bubbleTimer = 3.6;
            }
          }
        } else if (c.state === 'waiting_stock' && c.currentWant) {
          if ((this.save.displayStock[c.currentWant] || 0) > 0) {
            c.state = 'shopping';
          } else {
            c.waitStockTimer -= dt;
            c.patience -= dt * 1.45;
            if (c.waitStockTimer <= 0) this.advanceCustomerWishlist(c);
          }
        } else if (c.state === 'leaving_happy' || c.state === 'leaving_angry') {
          this.customers.splice(i, 1);
          continue;
        }
      }

      if (!titleAmbientOnly && (c.state === 'waiting_stock' || c.state === 'queuing')) {
        c.patience -= dt;
        if (c.patience <= 0) {
          this.handleCustomerAngryLeave(
            c,
            c.state === 'waiting_stock' ? '¡Sin stock!' : '¡Mucha fila!',
          );
        }
      }
    }
  }

  private advanceCustomerWishlist(c: CustomerEntity) {
    if (c.wishlist.length > 0) {
      const next = c.wishlist.shift()!;
      c.currentWant = next;
      const slot = PRODUCE_SLOTS[PRODUCE_MAP[next].slotIndex];
      c.state = 'shopping';
      c.targetX = slot.displayX + (Math.random() - 0.5) * 0.4;
      c.targetZ = slot.displayZ + 1.25;
    } else if (c.bag.length > 0) {
      c.currentWant = null;
      c.state = 'queuing';
    } else {
      this.handleCustomerAngryLeave(c, '¡Vacío!');
    }
  }

  // --- Worker AI ---

  private updateWorkers(dt: number) {
    for (const worker of this.workers.values()) {
      const level = this.save.workers[worker.type].level;
      const speed = 2.6 + level * 0.65;

      if (worker.type === 'cajero') {
        worker.x = REGISTER_OPERATOR_POS.x;
        worker.z = REGISTER_OPERATOR_POS.z;
        worker.moving = false;
        const front = this.getFrontQueueCustomer();
        if (front) {
          const duration = Math.max(0.55, (1.55 - level * 0.3) * (0.7 + front.bag.length * 0.14));
          front.checkoutProgress += dt / duration;
          if (front.checkoutProgress >= 1) this.completeCustomerCheckout(front);
        }
        continue;
      }

      if (worker.type === 'bodeguero') {
        worker.actionTimer -= dt;
        const minX = this.playBounds.minX + 1.4;
        const maxX = this.playBounds.maxX - 1.4;
        worker.x += worker.patrolDir * (speed * 0.55) * dt;
        if (worker.x > maxX) {
          worker.x = maxX;
          worker.patrolDir = -1;
        } else if (worker.x < minX) {
          worker.x = minX;
          worker.patrolDir = 1;
        }
        worker.z = -3.15;
        worker.facingX = worker.patrolDir;
        worker.moving = true;
        worker.walkPhase += speed * 0.55 * dt * 3.0;

        if (worker.actionTimer <= 0) {
          const threshold = 4 + level * 2;
          const lowCrate = this.save.unlockedProduce.find(
            (id) => (this.save.storageStock[id] || 0) < threshold,
          );
          if (lowCrate) {
            const packQty = 6 + level * 2;
            const cost = getWholesalePackCost(lowCrate, packQty, this.save.difficulty);
            if (this.save.money >= cost) {
              this.save.money -= cost;
              this.save.storageStock[lowCrate] = (this.save.storageStock[lowCrate] || 0) + packQty;
              const slot = PRODUCE_SLOTS[PRODUCE_MAP[lowCrate].slotIndex];
              this.spawnParticles(slot.crateX, slot.crateZ, 6, 'sparkle');
            }
          }
          worker.actionTimer = Math.max(1.8, 4.4 - level * 0.9);
        }
        continue;
      }

      if (worker.type === 'reponedor') {
        worker.moving = false;
        if (worker.state === 'idle') {
          const maxCap = getDisplayMaxCapacity(this.save.upgrades);
          let bestId: ProduceId | null = null;
          let lowestRatio = 0.85;
          for (const id of this.save.unlockedProduce) {
            const dStock = this.save.displayStock[id] || 0;
            const cStock = this.save.storageStock[id] || 0;
            if (cStock > 0 && dStock / maxCap < lowestRatio) {
              lowestRatio = dStock / maxCap;
              bestId = id;
            }
          }
          if (bestId) {
            worker.targetProduce = bestId;
            worker.state = 'to_crate';
          }
        } else if (worker.state === 'to_crate' && worker.targetProduce) {
          const slot = PRODUCE_SLOTS[PRODUCE_MAP[worker.targetProduce].slotIndex];
          const dx = slot.crateX - worker.x;
          const dz = slot.crateZ + 1.05 - worker.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.2) {
            const step = Math.min(dist, speed * dt);
            worker.x += (dx / dist) * step;
            worker.z += (dz / dist) * step;
            if (Math.abs(dx) > 0.1) worker.facingX = dx > 0 ? 1 : -1;
            worker.moving = true;
            worker.walkPhase += speed * dt * 3.0;
          } else {
            const take = Math.min(2 + level, this.save.storageStock[worker.targetProduce] || 0);
            if (take > 0) {
              this.save.storageStock[worker.targetProduce] -= take;
              for (let k = 0; k < take; k++) worker.carrying.push(worker.targetProduce);
              worker.state = 'to_display';
            } else {
              worker.state = 'idle';
              worker.targetProduce = null;
            }
          }
        } else if (worker.state === 'to_display' && worker.targetProduce) {
          const slot = PRODUCE_SLOTS[PRODUCE_MAP[worker.targetProduce].slotIndex];
          const dx = slot.displayX - worker.x;
          const dz = slot.displayZ - 1.05 - worker.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.2) {
            const step = Math.min(dist, speed * dt);
            worker.x += (dx / dist) * step;
            worker.z += (dz / dist) * step;
            if (Math.abs(dx) > 0.1) worker.facingX = dx > 0 ? 1 : -1;
            worker.moving = true;
            worker.walkPhase += speed * dt * 3.0;
          } else {
            const maxCap = getDisplayMaxCapacity(this.save.upgrades);
            while (worker.carrying.length > 0) {
              const id = worker.carrying.pop()!;
              if ((this.save.displayStock[id] || 0) < maxCap) {
                this.save.displayStock[id] = (this.save.displayStock[id] || 0) + 1;
                this.save.restockCount += 1;
              } else {
                this.save.storageStock[id] = (this.save.storageStock[id] || 0) + 1;
              }
            }
            this.spawnParticles(slot.displayX, slot.displayZ, 5, 'sparkle');
            worker.state = 'idle';
            worker.targetProduce = null;
            this.checkMissionCompletion();
          }
        }
      }
    }
  }

  private updateParticles(dt: number) {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.vy -= 260 * dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.yOffset = Math.max(2, p.yOffset + p.vy * dt);
    }
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life += dt;
      pop.yOffset += 38 * dt;
      if (pop.life >= pop.maxLife) this.popups.splice(i, 1);
    }
  }

  private checkMissionCompletion() {
    const mission = MISSIONS[this.save.currentMissionIndex];
    if (!mission) return;
    const progress = evaluateMissionProgress(this.save);
    const target = getMissionTarget(this.save.currentMissionIndex, this.save.difficulty);
    this.save.missionProgress = progress;

    if (progress >= target) {
      this.save.money += mission.rewardMoney;
      const lv = applyXpGain(this.save.level, this.save.xp, mission.rewardXp);
      this.save.level = lv.level;
      this.save.xp = lv.xp;
      this.save.currentMissionIndex += 1;
      this.audio.playLevelUp();
      this.spawnParticles(this.playerX, this.playerZ, 20, 'coin');
      this.showToast(
        `¡Misión completada: ${mission.title}! +${formatCLP(mission.rewardMoney)}`,
        'success',
      );
      this.persistSave();
    }
  }

  private showToast(text: string, tone: 'success' | 'warning' | 'info') {
    this.activeToast = { id: this.toastCounter++, text, tone };
    this.toastTimer = 3.2;
  }

  // =========================================================================
  // MODERN 16-BIT SNES HD-2D RENDERER (VALPARAÍSO FERIA LIBRE)
  // =========================================================================

  private render2D() {
    const ctx = this.ctx;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);

    ctx.imageSmoothingEnabled = false;

    // 1. Stepped 16-bit SNES Valparaíso Coastal Sky with crisp pixel dithering bands
    const bandH = Math.ceil(h * 0.14);
    ctx.fillStyle = '#389AE6';
    ctx.fillRect(0, 0, w, bandH);
    drawPixelDitherBand(ctx, 0, bandH - 8, w, '#5BBDF7', 4, 2);
    ctx.fillStyle = '#5BBDF7';
    ctx.fillRect(0, bandH, w, bandH);
    drawPixelDitherBand(ctx, 0, bandH * 2 - 8, w, '#8EE0FF', 4, 2);
    ctx.fillStyle = '#8EE0FF';
    ctx.fillRect(0, bandH * 2, w, h - bandH * 2);

    ctx.save();
    ctx.translate(Math.round(w / 2), Math.round(h * 0.56));
    ctx.scale(this.camZoom, this.camZoom);
    ctx.translate(Math.round(-this.camX * PX_PER_M), Math.round(-this.camZ * PX_PER_M));
    ctx.imageSmoothingEnabled = false;

    // 2 & 3. Pre-baked 16-bit Valparaíso Cerro Houses, Pacific Ocean, Hills & Cobblestones + Pixel Clouds
    this.drawCloudsAndStaticBackdrop2D(ctx);

    // 4. Neighboring 16-bit Feria Stalls (Left & Right)
    this.drawNeighborStall2D(ctx, -15.4, -2.0, '#2B85D6', '#1C5B9E', '#FFF6DF');
    this.drawNeighborStall2D(ctx, 15.4, -2.0, '#EB5A3C', '#B33520', '#FFF2D2');

    // 5. Puesto LAS LILIS 16-bit Timber Deck Floor, Woven Rug & Scalloped Awning
    this.drawStallFloorAndBackwall2D(ctx);

    // 6. Depth-sorted 2.5D Render List (Storage Crates, Displays, Register, Player, Workers, Customers)
    const drawList: Array<{ sortZ: number; draw: () => void }> = [];

    const unlockedSet = new Set(this.save.unlockedProduce);
    const tier = this.save.upgrades.stallTier;

    for (const prod of PRODUCE_LIST) {
      if (!unlockedSet.has(prod.id) || prod.requiredTier > tier) continue;
      const slot = PRODUCE_SLOTS[prod.slotIndex];
      const cStock = this.save.storageStock[prod.id] || 0;
      const dStock = this.save.displayStock[prod.id] || 0;
      const highlightCrate =
        (this.proximity.type === 'pickup_crate' || this.proximity.type === 'buy_stock') &&
        this.proximity.produceId === prod.id;
      const highlightDisplay =
        this.proximity.type === 'restock_display' && this.proximity.produceId === prod.id;

      drawList.push({
        sortZ: slot.crateZ,
        draw: () => this.drawStorageCrate2D(ctx, prod.id, slot.crateX, slot.crateZ, cStock, highlightCrate),
      });
      drawList.push({
        sortZ: slot.displayZ,
        draw: () => this.drawDisplayStand2D(ctx, prod.id, slot.displayX, slot.displayZ, dStock, highlightDisplay),
      });
    }

    // Cash Register Counter
    drawList.push({
      sortZ: REGISTER_POS.z,
      draw: () => this.drawCashRegister2D(ctx),
    });

    // Entrance Chalkboards (Decor Level 2) & Flower Planters (Decor Level 3)
    if (this.save.upgrades.decorLevel >= 2) {
      drawList.push({
        sortZ: 4.1,
        draw: () => {
          this.drawChalkboard2D(ctx, -6.5, 4.1, 'OFERTA', 'PALTAS');
          this.drawChalkboard2D(ctx, 6.5, 4.1, 'LILIS', 'FRESCO');
        },
      });
    }
    if (this.save.upgrades.decorLevel >= 3) {
      drawList.push({
        sortZ: 3.9,
        draw: () => {
          this.drawFlowerPot2D(ctx, -7.5, 3.85);
          this.drawFlowerPot2D(ctx, 7.5, 3.85);
        },
      });
    }

    // Player Character (Lili or Marcelo)
    drawList.push({
      sortZ: this.playerZ,
      draw: () =>
        drawPlayableCharacter2D(ctx, this.save.character, {
          x: this.playerX * PX_PER_M,
          y: this.playerZ * PX_PER_M,
          scale: 1.24,
          walkPhase: this.playerWalkPhase,
          moving: this.playerMoving,
          facingX: this.playerFacingX,
          bounceScale: this.pickupBounce,
          carrying: this.playerCarrying,
        }),
    });

    // Workers
    for (const wEnt of this.workers.values()) {
      drawList.push({
        sortZ: wEnt.z,
        draw: () =>
          drawWorker2D(ctx, wEnt.type, {
            x: wEnt.x * PX_PER_M,
            y: wEnt.z * PX_PER_M,
            scale: 1.14,
            walkPhase: wEnt.walkPhase,
            moving: wEnt.moving,
            facingX: wEnt.facingX,
            carrying: wEnt.carrying,
          }),
      });
    }

    // Customers
    for (const c of this.customers) {
      const showPatience =
        this.phase === 'playing' && (c.state === 'waiting_stock' || c.state === 'queuing');
      drawList.push({
        sortZ: c.z,
        draw: () =>
          drawCustomer2D(ctx, c.archetype, {
            x: c.x * PX_PER_M,
            y: c.z * PX_PER_M,
            scale: 1.14,
            walkPhase: c.walkPhase,
            moving: c.moving,
            facingX: c.facingX,
            carrying: c.bag,
            bubble: c.bubble,
            patienceRatio: showPatience ? Math.max(0, Math.min(1, c.patience / c.maxPatience)) : undefined,
          }),
      });
    }

    drawList.sort((a, b) => a.sortZ - b.sortZ);
    for (const item of drawList) item.draw();

    // 7. Crisp 16-bit Coin & Sparkle Particles + Pixel Floating CLP Popups
    this.drawParticlesAndPopups2D(ctx);

    ctx.restore();

    // 8. Modern HD-2D Atmospheric Polish: subtle warm sunlit golden bloom from upper-right Valparaíso sun
    ctx.save();
    const sunGlow = ctx.createRadialGradient(w * 0.88, 0, 20, w * 0.88, 0, Math.max(w, h) * 0.62);
    sunGlow.addColorStop(0, 'rgba(255, 240, 175, 0.22)');
    sunGlow.addColorStop(0.45, 'rgba(255, 224, 130, 0.06)');
    sunGlow.addColorStop(1, 'rgba(255, 224, 130, 0)');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  private buildStaticBackdropCanvas(): HTMLCanvasElement {
    // Low-res crisp 16-bit pixel canvas (750x375 -> 4px logical pixels when drawn at 3000x1500!)
    // Guarantees razor-sharp authentic SNES pixel art with blazing fast 1-call blit!
    const off = document.createElement('canvas');
    off.width = 750;
    off.height = 375;
    const ctx = off.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    // Map world [-1500..1500, -760..740] by dividing by 4
    ctx.translate(375, 190);

    // 1. Sparkling Pacific Ocean Horizon Band (Valparaíso bay!)
    ctx.fillStyle = '#2B7ECC';
    ctx.fillRect(-375, -148, 750, 42);
    ctx.fillStyle = '#47A4EB';
    ctx.fillRect(-375, -148, 750, 10);
    // Crisp pixel wave highlights
    ctx.fillStyle = '#A8E2FF';
    for (let wy = -144; wy <= -114; wy += 6) {
      for (let wx = -360 + ((wy * 13) % 24); wx < 360; wx += 32) {
        ctx.fillRect(wx, wy, 9, 1);
        ctx.fillRect(wx + 14, wy + 2, 5, 1);
      }
    }

    // 2. Stepped 16-bit Pixel Sun (upper right)
    ctx.fillStyle = '#FFF09E';
    ctx.fillRect(128, -172, 24, 24);
    ctx.fillRect(124, -168, 32, 16);
    ctx.fillRect(132, -176, 16, 32);
    ctx.fillStyle = '#FFD038';
    ctx.fillRect(131, -169, 18, 18);
    ctx.fillRect(128, -166, 24, 12);

    // 3. Layered 16-bit Valparaíso Green Hills (stepped pixel silhouette)
    ctx.fillStyle = '#48994B';
    for (let x = -375; x < 375; x += 2) {
      const hillY =
        -118 -
        Math.round(Math.sin((x + 120) * 0.011) * 18 + Math.cos(x * 0.022) * 9);
      ctx.fillRect(x, hillY, 2, -88 - hillY);
    }
    ctx.fillStyle = '#60B856';
    for (let x = -375; x < 375; x += 2) {
      const hillY =
        -112 -
        Math.round(Math.sin((x + 250) * 0.013) * 14 + Math.cos(x * 0.018) * 7);
      ctx.fillRect(x, hillY, 2, -88 - hillY);
    }

    // 4. Colorful Stepped Valparaíso Cerro Houses in crisp 16-bit pixel art!
    const houses = [
      { x: -292, y: -130, w: 30, h: 30, col: '#F26449', shade: '#C4432E', roof: '#7D3B2B' },
      { x: -256, y: -128, w: 30, h: 30, col: '#2E8CE6', shade: '#1D62AD', roof: '#A63A28' },
      { x: -218, y: -138, w: 29, h: 38, col: '#FFCA3A', shade: '#D69918', roof: '#7A422B' },
      { x: -182, y: -127, w: 32, h: 30, col: '#F25244', shade: '#B82E25', roof: '#5E3829' },
      { x: -142, y: -140, w: 30, h: 40, col: '#2BC4B4', shade: '#1A8C82', roof: '#8E3E2F' },
      { x: -104, y: -130, w: 32, h: 32, col: '#F25F8C', shade: '#BD3763', roof: '#693C2C' },
      { x: -65, y: -142, w: 31, h: 40, col: '#4F7AE0', shade: '#3152A8', roof: '#9E4229' },
      { x: -26, y: -131, w: 33, h: 33, col: '#FF8A33', shade: '#CC5C12', roof: '#6E3E2B' },
      { x: 14, y: -140, w: 30, h: 38, col: '#3CC272', shade: '#248A4D', roof: '#8F3E2D' },
      { x: 52, y: -129, w: 32, h: 32, col: '#FFD23F', shade: '#D19A15', roof: '#78412C' },
      { x: 90, y: -141, w: 30, h: 39, col: '#E84848', shade: '#B02528', roof: '#5C3828' },
      { x: 128, y: -130, w: 32, h: 32, col: '#2E95CC', shade: '#1B6694', roof: '#853D2A' },
      { x: 168, y: -138, w: 30, h: 36, col: '#A464D9', shade: '#743CA3', roof: '#6E3D2D' },
      { x: 205, y: -128, w: 31, h: 31, col: '#FF923B', shade: '#C96318', roof: '#783E2B' },
      { x: 242, y: -137, w: 31, h: 36, col: '#2EB898', shade: '#1C806A', roof: '#8C3F2D' },
    ];

    for (const hObj of houses) {
      // Dark pixel outline
      ctx.fillStyle = INK;
      ctx.fillRect(hObj.x - 1, hObj.y - 1, hObj.w + 2, hObj.h + 2);
      // Main painted corrugated tin wall
      ctx.fillStyle = hObj.col;
      ctx.fillRect(hObj.x, hObj.y, hObj.w, hObj.h);
      // Right shadow column + subtle horizontal tin siding ridges
      ctx.fillStyle = hObj.shade;
      ctx.fillRect(hObj.x + hObj.w - 4, hObj.y, 4, hObj.h);
      for (let sy = hObj.y + 4; sy < hObj.y + hObj.h; sy += 4) {
        ctx.fillRect(hObj.x, sy, hObj.w, 1);
      }

      // Stepped 16-bit pixel pitched roof with roof-tile ridges
      const roofH = 10;
      for (let ry = 0; ry < roofH; ry++) {
        const inset = Math.floor(((roofH - 1 - ry) * (hObj.w / 2)) / roofH);
        const rx = hObj.x - 2 + inset;
        const rw = hObj.w + 4 - inset * 2;
        ctx.fillStyle = INK;
        ctx.fillRect(rx - 1, hObj.y - roofH + ry, rw + 2, 1);
        ctx.fillStyle = ry % 2 === 0 ? hObj.roof : '#A8523A';
        ctx.fillRect(rx, hObj.y - roofH + ry, rw, 1);
      }
      ctx.fillStyle = INK;
      ctx.fillRect(hObj.x - 3, hObj.y, hObj.w + 6, 1);

      // Warm lit SNES pixel windows with wooden sill & cross mullions
      for (const wx of [hObj.x + 5, hObj.x + hObj.w - 12]) {
        ctx.fillStyle = INK;
        ctx.fillRect(wx - 1, hObj.y + 6, 8, 10);
        ctx.fillStyle = '#FFF5CC';
        ctx.fillRect(wx, hObj.y + 7, 6, 8);
        ctx.fillStyle = '#FFE082';
        ctx.fillRect(wx, hObj.y + 11, 6, 4);
        ctx.fillStyle = '#7A4C2A';
        ctx.fillRect(wx + 2, hObj.y + 7, 1, 8);
        ctx.fillRect(wx, hObj.y + 10, 6, 1);
        ctx.fillRect(wx - 1, hObj.y + 15, 8, 1);
      }
    }

    // 5. Foreground 16-bit Pixel Foliage Ridge & Bush Clusters
    ctx.fillStyle = '#388A3F';
    ctx.fillRect(-375, -108, 750, 18);
    for (let bx = -360; bx <= 360; bx += 22) {
      const tall = (bx / 22) % 2 === 0;
      ctx.fillStyle = INK;
      ctx.fillRect(bx - 1, -114 - (tall ? 2 : 0), 18, 10);
      ctx.fillStyle = tall ? '#45A848' : '#58C452';
      ctx.fillRect(bx, -113 - (tall ? 2 : 0), 16, 9);
      ctx.fillStyle = '#8AE874';
      ctx.fillRect(bx + 2, -112 - (tall ? 2 : 0), 6, 2);
    }

    // 6. Upper Beveled Brick Sidewalk Curb
    ctx.fillStyle = '#F2E2C2';
    ctx.fillRect(-375, -93, 750, 12);
    ctx.fillStyle = '#FFF5E0';
    ctx.fillRect(-375, -93, 750, 2);
    ctx.fillStyle = '#C9B38D';
    ctx.fillRect(-375, -83, 750, 2);
    for (let cx = -375; cx < 375; cx += 16) {
      ctx.fillRect(cx, -93, 1, 12);
    }
    ctx.fillStyle = INK;
    ctx.fillRect(-375, -81, 750, 1);

    // 7. Authentic 16-bit SNES Beveled Cobblestone Street!
    ctx.fillStyle = '#6E7A85'; // dark mortar base
    ctx.fillRect(-375, -80, 750, 198);
    for (let row = 0; row < 16; row++) {
      const y = -78 + row * 12;
      const offset = (row % 2) * 8;
      for (let col = -24; col <= 24; col++) {
        const x = col * 16 + offset;
        const hash = Math.abs((row * 17 + col * 31) % 3);
        const stoneCol = hash === 0 ? '#97A3AE' : hash === 1 ? '#8C98A3' : '#9FA9B3';
        // Stone body (notched pixel corners)
        ctx.fillStyle = stoneCol;
        ctx.fillRect(x + 1, y, 12, 10);
        ctx.fillRect(x, y + 1, 14, 8);
        // Top-left sunlit pixel highlight
        ctx.fillStyle = '#B8C4CE';
        ctx.fillRect(x + 1, y + 1, 10, 1);
        ctx.fillRect(x + 1, y + 1, 1, 6);
        // Bottom-right shade edge
        ctx.fillStyle = '#74808B';
        ctx.fillRect(x + 2, y + 9, 11, 1);
        ctx.fillRect(x + 13, y + 2, 1, 7);
      }
    }

    // 8. Lower Sunny Sidewalk Promenade with Pixel Pavers
    ctx.fillStyle = INK;
    ctx.fillRect(-375, 117, 750, 1);
    ctx.fillStyle = '#F5E6C8';
    ctx.fillRect(-375, 118, 750, 68);
    ctx.fillStyle = '#FFF6E3';
    ctx.fillRect(-375, 118, 750, 2);
    ctx.fillStyle = '#D4BE96';
    for (let py = 132; py < 185; py += 16) {
      ctx.fillRect(-375, py, 750, 1);
    }
    for (let px = -375; px < 375; px += 20) {
      ctx.fillRect(px, 118, 1, 68);
    }

    return off;
  }

  private drawCloudsAndStaticBackdrop2D(ctx: CanvasRenderingContext2D) {
    // 1. Blit pre-baked crisp 16-bit Valparaíso backdrop (pixel-sharp nearest-neighbor 4x!)
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.staticBgCanvas, -1500, -760, 3000, 1500);

    // 2. Animated twinkling ocean glints (modern 16-bit living world detail)
    ctx.fillStyle = '#FFFFFF';
    const shimmerPhase = Math.floor(this.elapsed * 3);
    for (let i = 0; i < 14; i++) {
      const gx = -1280 + ((i * 207 + shimmerPhase * 28) % 2560);
      const gy = -568 + (i % 4) * 28;
      const w = (i + shimmerPhase) % 2 === 0 ? 16 : 8;
      ctx.fillRect(gx, gy, w, 4);
    }

    // 3. Crisp 16-bit Puffy Pixel Clouds drifting gently across the sky
    for (let i = 0; i < 5; i++) {
      const cx = Math.round(-1100 + ((i * 520 + this.elapsed * 12) % 2400));
      const cy = -712 + (i % 2) * 32;
      // Soft cloud underside shadow
      ctx.fillStyle = '#D6EEF9';
      ctx.fillRect(cx - 24, cy + 12, 116, 12);
      // Main bright cloud pixels
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(cx - 20, cy + 4, 108, 12);
      ctx.fillRect(cx - 8, cy - 8, 84, 16);
      ctx.fillRect(cx + 8, cy - 20, 48, 16);
    }
  }

  private drawNeighborStall2D(
    ctx: CanvasRenderingContext2D,
    wx: number,
    wz: number,
    stripeA: string,
    stripeAShade: string,
    stripeB: string,
  ) {
    const x = Math.round(wx * PX_PER_M);
    const y = Math.round(wz * PX_PER_M);
    ctx.save();
    ctx.translate(x, y);

    // 16-bit wooden floor
    drawSnesBox(ctx, -140, -140, 280, 320, {
      fill: '#C99C66',
      border: INK,
      highlight: '#E3BA86',
      shade: '#9C6D3D',
      px: 4,
    });

    // 16-bit striped awning with pixel scalloped valence
    const stripes = 7;
    const sw = 280 / stripes;
    for (let i = 0; i < stripes; i++) {
      const sx = Math.round(-140 + i * sw);
      const w = Math.ceil(sw);
      ctx.fillStyle = i % 2 === 0 ? stripeA : stripeB;
      ctx.fillRect(sx, -210, w, 82);
      ctx.fillStyle = i % 2 === 0 ? stripeAShade : '#DFD2B8';
      ctx.fillRect(sx, -128, w, 12);
      ctx.fillRect(sx + 4, -116, w - 8, 6);
    }
    ctx.fillStyle = INK;
    ctx.fillRect(-144, -214, 288, 4);
    ctx.fillRect(-144, -214, 4, 100);
    ctx.fillRect(140, -214, 4, 100);

    // Neighbor pixel produce crates
    const crateColors = ['#F2992E', '#4BB547', '#E64B3C'];
    for (let i = 0; i < 3; i++) {
      drawSnesBox(ctx, -115 + i * 82, 40, 68, 52, {
        fill: '#A36835',
        border: INK,
        highlight: '#CC8D52',
        shade: '#75461F',
        px: 3,
      });
      drawSnesBox(ctx, -99 + i * 82, 52, 36, 26, {
        fill: crateColors[i],
        border: INK,
        highlight: '#FFF6D8',
        px: 3,
      });
    }
    ctx.restore();
  }

  private drawStallFloorAndBackwall2D(ctx: CanvasRenderingContext2D) {
    const tier = this.save.upgrades.stallTier;
    const minX = Math.round((tier >= 2 ? -12.6 : -7.5) * PX_PER_M);
    const maxX = Math.round((tier >= 3 ? 12.6 : 7.5) * PX_PER_M);
    const floorW = maxX - minX;
    const floorTop = Math.round(-5.5 * PX_PER_M);
    const floorH = Math.round(9.9 * PX_PER_M);

    ctx.save();

    // Grounded 16-bit pixel drop shadow under timber deck
    ctx.fillStyle = 'rgba(18, 34, 24, 0.28)';
    ctx.fillRect(minX + 8, floorTop + 10, floorW, floorH);

    // Warm 16-bit beveled golden wood plank deck
    drawSnesBox(ctx, minX, floorTop, floorW, floorH, {
      fill: '#E0B57E',
      border: INK,
      highlight: '#F5D5A6',
      shade: '#B8874F',
      px: 4,
    });

    // Crisp pixel wood plank seams, vertical board joints & tiny iron nails
    for (let py = floorTop + 32; py < floorTop + floorH - 12; py += 32) {
      ctx.fillStyle = '#BA8952';
      ctx.fillRect(minX + 6, py, floorW - 12, 3);
      ctx.fillStyle = '#F2CD9B';
      ctx.fillRect(minX + 6, py + 3, floorW - 12, 2);

      // Alternating plank joints + nail pixels
      const rowIdx = Math.floor((py - floorTop) / 32);
      const jointStart = minX + 68 + (rowIdx % 2) * 84;
      for (let jx = jointStart; jx < maxX - 32; jx += 168) {
        ctx.fillStyle = '#A87641';
        ctx.fillRect(jx, py - 29, 3, 29);
        ctx.fillStyle = '#6E4822';
        ctx.fillRect(jx - 6, py - 22, 3, 3);
        ctx.fillRect(jx + 6, py - 10, 3, 3);
      }
    }

    // Soft shaded storage lane mat under top crates
    ctx.fillStyle = 'rgba(156, 102, 46, 0.22)';
    ctx.fillRect(minX + 24, floorTop + 18, floorW - 48, 96);

    // Vibrant 16-bit Woven Chilean Feria Pixel Runner Rug across central aisle!
    const rugX = -320;
    const rugY = -168;
    const rugW = 640;
    const rugH = 44;
    drawSnesBox(ctx, rugX, rugY, rugW, rugH, {
      fill: '#FDF6E7',
      border: '#3B2819',
      highlight: '#FFFFFF',
      shade: '#DFD2B8',
      px: 3,
    });
    // Classic Chilean woven stripes + diamond pixel motif
    ctx.fillStyle = '#2B8544';
    ctx.fillRect(rugX + 12, rugY + 6, rugW - 24, 6);
    ctx.fillStyle = '#E04432';
    ctx.fillRect(rugX + 12, rugY + 16, rugW - 24, 12);
    ctx.fillStyle = '#F5BE2E';
    ctx.fillRect(rugX + 12, rugY + 32, rugW - 24, 6);
    // Crisp white/gold pixel diamonds along center red stripe
    for (let dx = rugX + 28; dx < rugX + rugW - 28; dx += 24) {
      ctx.fillStyle = '#FFF5D6';
      ctx.fillRect(dx, rugY + 18, 8, 8);
      ctx.fillStyle = '#2B8544';
      ctx.fillRect(dx + 2, rugY + 20, 4, 4);
    }

    // Crisp pixel floor zone stencil labels
    ctx.fillStyle = 'rgba(84, 48, 18, 0.56)';
    ctx.font = '700 12px "Silkscreen", "Plus Jakarta Sans", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('BODEGA', minX + 32, floorTop + 130);
    ctx.textAlign = 'right';
    ctx.fillText('CAJA', maxX - 32, floorTop + 130);

    // Awning cast shadow along top of timber deck
    ctx.fillStyle = 'rgba(18, 36, 24, 0.16)';
    ctx.fillRect(minX + 4, floorTop + 4, floorW - 8, 20);

    // Back wooden wall panel with vertical timber slats
    drawSnesBox(ctx, minX + 4, floorTop - 44, floorW - 8, 56, {
      fill: '#9C6233',
      border: INK,
      highlight: '#BA7C46',
      shade: '#6E401D',
      px: 4,
    });
    ctx.fillStyle = '#754621';
    for (let bx = minX + 36; bx < maxX - 24; bx += 36) {
      ctx.fillRect(bx, floorTop - 40, 3, 48);
    }

    // Iconic Forest-Green & Warm-Cream Striped 16-bit Pixel Scalloped Feria Awning!
    const awningY = floorTop - 132;
    const awningH = 94;
    const stripeCount = Math.max(12, Math.round(floorW / 44));
    const sw = floorW / stripeCount;

    // Outer pixel outline frame for awning roof
    ctx.fillStyle = INK;
    ctx.fillRect(minX - 4, awningY - 4, floorW + 8, awningH - 10);

    for (let i = 0; i < stripeCount; i++) {
      const sx = Math.round(minX + i * sw);
      const w = Math.ceil(sw);
      const isGreen = i % 2 === 0;
      const topCol = isGreen ? '#298A4B' : '#FFFBF0';
      const midCol = isGreen ? '#1D6B38' : '#F5EBD6';
      const darkCol = isGreen ? '#144D28' : '#D9CCB0';

      // Sunlit upper slope
      ctx.fillStyle = topCol;
      ctx.fillRect(sx, awningY, w, 24);
      // Main awning body
      ctx.fillStyle = midCol;
      ctx.fillRect(sx, awningY + 24, w, awningH - 42);
      // Stepped pixel scalloped bottom flap
      ctx.fillStyle = INK;
      ctx.fillRect(sx - 2, awningY + awningH - 18, w + 4, 14);
      ctx.fillRect(sx + 4, awningY + awningH - 4, w - 8, 6);
      ctx.fillStyle = darkCol;
      ctx.fillRect(sx + 2, awningY + awningH - 18, w - 4, 10);
      ctx.fillRect(sx + 6, awningY + awningH - 8, w - 12, 6);
      // Crisp stripe divider line
      ctx.fillStyle = INK;
      ctx.fillRect(sx, awningY, 2, awningH - 18);
    }

    // Prominent 16-bit Pixel-Framed LAS LILIS Signboard + Real Uploaded Logo Medallion!
    const signW = 432;
    const signH = 94;
    const signX = Math.round(-signW / 2 - 42);
    const signY = awningY - 68;

    // Signboard drop shadow
    ctx.fillStyle = 'rgba(18, 36, 24, 0.34)';
    ctx.fillRect(signX + 6, signY + 8, signW, signH);

    // Emerald & gold SNES RPG nameplate frame
    drawSnesBox(ctx, signX, signY, signW, signH, {
      fill: '#1F5E34',
      border: INK,
      highlight: '#3EA35C',
      shade: '#133D21',
      px: 4,
    });
    drawSnesBox(ctx, signX + 8, signY + 8, signW - 16, signH - 16, {
      fill: '#FDF6E7',
      border: '#E59C24',
      highlight: '#FFFFFF',
      shade: '#E5D8BC',
      px: 3,
    });

    // Crisp 16-bit tomato & carrot pixel icons flanking the title
    drawProduce2D(ctx, 'tomate', signX + 46, signY + 47, 17);
    drawProduce2D(ctx, 'zanahoria', signX + signW - 44, signY + 48, 17);

    // Crisp SNES pixel display typography for LAS LILIS
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 36px "Silkscreen", "Fredoka", monospace';
    ctx.fillStyle = '#D9CCB0';
    ctx.fillText('LAS LILIS', signX + signW / 2 + 2, signY + 40);
    ctx.fillStyle = '#19572E';
    ctx.fillText('LAS LILIS', signX + signW / 2, signY + 38);

    ctx.fillStyle = '#C9442A';
    ctx.font = '700 11px "Silkscreen", "Plus Jakarta Sans", monospace';
    ctx.fillText('PUESTO DE VERDURAS · VALPARAÍSO', signX + signW / 2, signY + 71);

    // Pixel-Framed Medallion displaying the user's actual LAS LILIS logo!
    const medX = signX + signW + 58;
    const medY = signY + signH / 2;
    const medR = 52;
    drawSnesBox(ctx, medX - medR - 6, medY - medR - 6, (medR + 6) * 2, (medR + 6) * 2, {
      fill: '#1F5E34',
      border: INK,
      highlight: '#E8B84B',
      shade: '#123B20',
      px: 4,
    });
    drawSnesBox(ctx, medX - medR, medY - medR, medR * 2, medR * 2, {
      fill: '#FDF6E7',
      border: '#E8B84B',
      px: 3,
    });

    if (this.logoLoaded) {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.beginPath();
      ctx.rect(medX - medR + 4, medY - medR + 4, (medR - 4) * 2, (medR - 4) * 2);
      ctx.clip();
      ctx.drawImage(this.logoImg, medX - medR + 4, medY - medR + 4, (medR - 4) * 2, (medR - 4) * 2);
      ctx.restore();
    }

    // Decor Level 1: Colorful swaying 16-bit Valparaíso pixel bunting flags (Guirnaldas)
    if (this.save.upgrades.decorLevel >= 1) {
      const flagColors = ['#E84533', '#F7C931', '#2E8CE0', '#42B84E', '#F2852E'];
      const flagCount = 16;
      for (let i = 0; i < flagCount; i++) {
        const t = i / (flagCount - 1);
        const fx = Math.round(minX + 26 + t * (floorW - 52));
        const fy = Math.round(awningY + awningH + 2 + Math.sin(t * Math.PI) * 18);
        const sway = Math.round(Math.sin(this.elapsed * 3.2 + i * 0.6) * 3);
        ctx.fillStyle = INK;
        ctx.fillRect(fx - 12, fy - 2, 24, 10);
        ctx.fillRect(fx - 8 + sway, fy + 8, 16, 8);
        ctx.fillRect(fx - 4 + sway, fy + 16, 8, 6);
        ctx.fillStyle = flagColors[i % flagColors.length];
        ctx.fillRect(fx - 9, fy, 18, 8);
        ctx.fillRect(fx - 5 + sway, fy + 8, 10, 6);
        ctx.fillRect(fx - 2 + sway, fy + 14, 4, 4);
      }
    }

    // Decor Level 3: Warm glowing modern-SNES feria lantern string
    if (this.save.upgrades.decorLevel >= 3) {
      const bulbs = 9;
      for (let i = 0; i < bulbs; i++) {
        const t = (i + 0.5) / bulbs;
        const bx = Math.round(minX + 30 + t * (floorW - 60));
        const by = awningY + awningH + 8;
        ctx.fillStyle = 'rgba(255, 224, 112, 0.32)';
        ctx.fillRect(bx - 12, by - 12, 24, 24);
        drawSnesBox(ctx, bx - 7, by - 7, 14, 14, {
          fill: '#FFE87A',
          border: INK,
          highlight: '#FFFFFF',
          px: 2,
        });
      }
    }

    // Crisp 16-bit green operator zone frame behind Cash Register
    const opX = Math.round(REGISTER_OPERATOR_POS.x * PX_PER_M);
    const opY = Math.round(REGISTER_OPERATOR_POS.z * PX_PER_M);
    const pulse = Math.round(Math.sin(this.elapsed * 4) * 3);
    const zw = 64 + pulse * 2;
    const zh = 36 + pulse;
    ctx.fillStyle = 'rgba(56, 201, 88, 0.18)';
    ctx.fillRect(opX - zw / 2, opY - zh / 2, zw, zh);
    ctx.fillStyle = '#3BD65B';
    ctx.fillRect(opX - zw / 2, opY - zh / 2, zw, 4);
    ctx.fillRect(opX - zw / 2, opY + zh / 2 - 4, zw, 4);
    ctx.fillRect(opX - zw / 2, opY - zh / 2, 4, zh);
    ctx.fillRect(opX + zw / 2 - 4, opY - zh / 2, 4, zh);

    ctx.restore();
  }

  private drawStorageCrate2D(
    ctx: CanvasRenderingContext2D,
    id: ProduceId,
    wx: number,
    wz: number,
    stock: number,
    highlight: boolean,
  ) {
    const prod = PRODUCE_MAP[id];
    const x = Math.round(wx * PX_PER_M);
    const y = Math.round(wz * PX_PER_M);

    ctx.save();
    ctx.translate(x, y);

    if (highlight) {
      drawSnesBox(ctx, -40, -32, 80, 64, {
        fill: 'rgba(66, 227, 107, 0.24)',
        border: '#42E36B',
        px: 3,
      });
    }

    // Pixel shadow
    ctx.fillStyle = 'rgba(18, 34, 24, 0.26)';
    ctx.fillRect(-30, -16, 66, 48);

    // 16-bit wooden crate body
    drawSnesBox(ctx, -34, -24, 68, 50, {
      fill: '#B87A40',
      border: INK,
      highlight: '#DEA364',
      shade: '#825023',
      px: 3,
    });

    // Colored top produce-ID trim
    drawSnesBox(ctx, -31, -24, 62, 13, {
      fill: prod.color,
      border: INK,
      highlight: 'rgba(255,255,255,0.35)',
      px: 2,
    });

    // Dark recessed inner wooden crate hollow
    ctx.fillStyle = '#6E411C';
    ctx.fillRect(-27, -11, 54, 27);
    ctx.fillStyle = '#573112';
    ctx.fillRect(-27, -11, 54, 4);

    // Stacked crisp 16-bit pixel vegetables inside crate
    const shown = Math.min(stock, 6);
    for (let i = 0; i < shown; i++) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      drawProduce2D(ctx, id, (col - 1) * 16, -2 + row * 11, 8.8);
    }

    // Pixel stock count tag at bottom-right corner
    drawSnesBox(ctx, 10, 10, 28, 20, {
      fill: stock === 0 ? '#D93B2B' : '#182E1E',
      border: '#FDF6E7',
      px: 2,
    });
    ctx.fillStyle = '#FDF6E7';
    ctx.font = '700 10px "Silkscreen", "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(stock), 24, 20.5);

    ctx.restore();
  }

  private drawDisplayStand2D(
    ctx: CanvasRenderingContext2D,
    id: ProduceId,
    wx: number,
    wz: number,
    stock: number,
    highlight: boolean,
  ) {
    const prod = PRODUCE_MAP[id];
    const x = Math.round(wx * PX_PER_M);
    const y = Math.round(wz * PX_PER_M);

    ctx.save();
    ctx.translate(x, y);

    if (highlight) {
      drawSnesBox(ctx, -48, -38, 96, 76, {
        fill: 'rgba(255, 210, 63, 0.28)',
        border: '#FFD23F',
        px: 3,
      });
    }

    // Pixel shadow
    ctx.fillStyle = 'rgba(18, 34, 24, 0.28)';
    ctx.fillRect(-38, -14, 82, 54);

    // Wooden stand base (front apron)
    drawSnesBox(ctx, -42, -12, 84, 48, {
      fill: '#8F5829',
      border: INK,
      highlight: '#B8783E',
      shade: '#633A17',
      px: 3,
    });

    // Slanted 16-bit wooden produce tray
    drawSnesBox(ctx, -42, -32, 84, 44, {
      fill: '#C98A4B',
      border: INK,
      highlight: '#EBBA7C',
      shade: '#99622B',
      px: 3,
    });

    // Recessed bed
    ctx.fillStyle = '#9E652E';
    ctx.fillRect(-35, -25, 70, 30);
    ctx.fillStyle = '#7D4C1E';
    ctx.fillRect(-35, -25, 70, 4);

    // Stacked crisp 16-bit pixel vegetables!
    const shown = Math.min(stock, 8);
    for (let i = 0; i < shown; i++) {
      const col = i % 4;
      const row = Math.floor(i / 4);
      drawProduce2D(ctx, id, -22 + col * 14.5, -14 + row * 12, 9.4);
    }

    // 16-bit dark chalkboard label strip on front of stand
    drawSnesBox(ctx, -36, 12, 72, 19, {
      fill: '#18241C',
      border: prod.color,
      px: 2,
    });
    ctx.fillStyle = '#FDF6E7';
    ctx.font = '700 8px "Silkscreen", "Plus Jakarta Sans", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(prod.shortName.toUpperCase(), 0, 22);

    // Bouncing 16-bit empty alert badge
    if (stock === 0) {
      const bob = Math.round(Math.sin(this.elapsed * 6) * 3);
      drawSnesBox(ctx, 22, -38 + bob, 22, 22, {
        fill: '#E03B2A',
        border: '#FDF6E7',
        highlight: '#FF8575',
        px: 2,
      });
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 13px "Silkscreen", monospace';
      ctx.fillText('!', 33, -26 + bob);
    }

    ctx.restore();
  }

  private drawCashRegister2D(ctx: CanvasRenderingContext2D) {
    const x = Math.round(REGISTER_POS.x * PX_PER_M);
    const y = Math.round(REGISTER_POS.z * PX_PER_M);

    ctx.save();
    ctx.translate(x, y);

    // Pixel shadow
    ctx.fillStyle = 'rgba(18, 34, 24, 0.28)';
    ctx.fillRect(-50, -18, 108, 60);

    // 16-bit wooden counter body
    drawSnesBox(ctx, -54, -24, 108, 60, {
      fill: '#9C6130',
      border: INK,
      highlight: '#C78548',
      shade: '#6E401C',
      px: 3,
    });

    // Counter tabletop
    drawSnesBox(ctx, -56, -34, 112, 34, {
      fill: '#D9A062',
      border: INK,
      highlight: '#F5C98E',
      shade: '#A8733B',
      px: 3,
    });

    // Pixel paper grocery bags on left
    drawSnesBox(ctx, -46, -44, 26, 24, {
      fill: '#DEB77E',
      border: INK,
      highlight: '#F5D9A8',
      shade: '#B08750',
      px: 2,
    });

    // Vintage 16-bit emerald cash register
    drawSnesBox(ctx, -4, -54, 48, 38, {
      fill: '#237A45',
      border: INK,
      highlight: '#4AB86D',
      shade: '#144D2A',
      px: 3,
    });

    // Glowing green LED pixel display
    drawSnesBox(ctx, 4, -48, 32, 14, {
      fill: '#6BFF8A',
      border: '#123820',
      highlight: '#C2FFD0',
      px: 2,
    });

    // Crisp pixel keypad
    ctx.fillStyle = '#FDF6E7';
    for (let i = 0; i < 3; i++) {
      ctx.fillRect(6 + i * 9, -28, 6, 5);
    }

    // Active checkout bouncing 16-bit pixel coin & progress bar when customer queues!
    const front = this.getFrontQueueCustomer();
    if (front && this.phase === 'playing') {
      const bob = Math.round(Math.sin(this.elapsed * 6) * 5);
      drawSnesBox(ctx, 5, -90 + bob, 28, 28, {
        fill: '#FFD23F',
        border: INK,
        highlight: '#FFF6A8',
        shade: '#CC8E12',
        px: 3,
      });
      ctx.fillStyle = '#7A4704';
      ctx.font = '700 15px "Silkscreen", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', 19, -75 + bob);

      if (front.checkoutProgress > 0.02) {
        drawSnesBox(ctx, -8, -104 + bob, 54, 10, {
          fill: '#142419',
          border: INK,
          px: 2,
        });
        ctx.fillStyle = '#4FE062';
        ctx.fillRect(-5, -101 + bob, Math.round(48 * Math.min(1, front.checkoutProgress)), 4);
      }
    }

    ctx.restore();
  }

  private drawChalkboard2D(ctx: CanvasRenderingContext2D, wx: number, wz: number, l1: string, l2: string) {
    const x = Math.round(wx * PX_PER_M);
    const y = Math.round(wz * PX_PER_M);
    ctx.save();
    ctx.translate(x, y);
    drawSnesBox(ctx, -26, -48, 52, 54, {
      fill: '#8A5628',
      border: INK,
      highlight: '#BA7E44',
      shade: '#5E3715',
      px: 3,
    });
    ctx.fillStyle = '#1E2E23';
    ctx.fillRect(-20, -42, 40, 40);
    ctx.fillStyle = '#FFD23F';
    ctx.font = '700 8px "Silkscreen", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(l1, 0, -25);
    ctx.fillStyle = '#FDF6E7';
    ctx.fillText(l2, 0, -11);
    ctx.restore();
  }

  private drawFlowerPot2D(ctx: CanvasRenderingContext2D, wx: number, wz: number) {
    const x = Math.round(wx * PX_PER_M);
    const y = Math.round(wz * PX_PER_M);
    ctx.save();
    ctx.translate(x, y);

    // Pixel terracotta pot
    drawSnesBox(ctx, -14, -18, 28, 22, {
      fill: '#CF5D38',
      border: INK,
      highlight: '#F28B63',
      shade: '#943B1F',
      px: 3,
    });
    // Pixel leafy bush
    drawSnesBox(ctx, -18, -42, 36, 26, {
      fill: '#3BA644',
      border: INK,
      highlight: '#7EE06E',
      shade: '#216B2A',
      px: 3,
    });
    // Crisp pixel blossoms
    for (const [fx, fy, fc] of [
      [-10, -35, '#FFD23F'],
      [4, -33, '#FF6B7B'],
      [-2, -25, '#FFD23F'],
    ] as const) {
      ctx.fillStyle = INK;
      ctx.fillRect(fx - 1, fy - 1, 8, 8);
      ctx.fillStyle = fc;
      ctx.fillRect(fx, fy, 6, 6);
    }
    ctx.restore();
  }

  private drawParticlesAndPopups2D(ctx: CanvasRenderingContext2D) {
    for (const p of this.particles) {
      if (!p.active) continue;
      const sx = Math.round(p.x * PX_PER_M);
      const sy = Math.round(p.z * PX_PER_M - p.yOffset);
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.kind === 'coin') {
        // Spinning 16-bit gold pixel coin
        const spinW = Math.max(4, Math.round(Math.abs(Math.cos(p.life * 14)) * 12));
        ctx.fillStyle = INK;
        ctx.fillRect(sx - spinW / 2 - 2, sy - 8, spinW + 4, 16);
        ctx.fillStyle = p.color;
        ctx.fillRect(sx - spinW / 2, sy - 6, spinW, 12);
        ctx.fillStyle = '#FFF9C4';
        ctx.fillRect(sx - spinW / 2, sy - 6, Math.max(2, spinW / 2), 4);
      } else {
        // Crisp 4-point 16-bit sparkle pixel cross
        ctx.fillStyle = INK;
        ctx.fillRect(sx - 5, sy - 2, 10, 4);
        ctx.fillRect(sx - 2, sy - 5, 4, 10);
        ctx.fillStyle = p.color;
        ctx.fillRect(sx - 4, sy - 1, 8, 2);
        ctx.fillRect(sx - 1, sy - 4, 2, 8);
      }
      ctx.restore();
    }

    for (const pop of this.popups) {
      const sx = Math.round(pop.x * PX_PER_M);
      const sy = Math.round(pop.z * PX_PER_M - pop.yOffset);
      const alpha = Math.max(0, 1 - pop.life / pop.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '700 15px "Silkscreen", "Fredoka", monospace';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#18241C';
      ctx.strokeText(pop.text, sx, sy);
      ctx.fillStyle = '#FFF6C4';
      ctx.fillText(pop.text, sx, sy);
      ctx.restore();
    }
  }

  private emitHud() {
    const diff = DIFFICULTIES[this.save.difficulty];
    const mission = MISSIONS[this.save.currentMissionIndex];
    const mProgress = mission ? evaluateMissionProgress(this.save) : 1;
    const mTarget = mission ? getMissionTarget(this.save.currentMissionIndex, this.save.difficulty) : 1;

    const emptyDisplayProduce: ProduceId[] = [];
    const lowStockProduce: ProduceId[] = [];
    for (const id of this.save.unlockedProduce) {
      if ((this.save.displayStock[id] || 0) === 0) emptyDisplayProduce.push(id);
      if ((this.save.storageStock[id] || 0) <= 3) lowStockProduce.push(id);
    }

    const snapshot: HudSnapshot = {
      phase: this.phase,
      difficulty: this.save.difficulty,
      character: this.save.character,
      money: this.save.money,
      level: this.save.level,
      xp: this.save.xp,
      xpToNext: getXpToNextLevel(this.save.level),
      reputation: this.save.reputation,
      activeCustomers: this.customers.length,
      maxCustomers: diff.maxCustomers,
      queueLength: this.getQueueCustomers().length,
      happyCustomers: this.save.happyCustomers,
      angryWalkouts: this.save.angryWalkouts,
      maxAngryWalkouts: diff.maxAngryWalkoutsBeforeFail,
      carrying: [...this.playerCarrying],
      maxCarry: getMaxCarryCapacity(this.save.upgrades),
      lowStockProduce,
      emptyDisplayProduce,
      unlockedProduce: [...this.save.unlockedProduce],
      displayStock: { ...this.save.displayStock },
      storageStock: { ...this.save.storageStock },
      displayMaxCapacity: getDisplayMaxCapacity(this.save.upgrades),
      upgrades: { ...this.save.upgrades },
      workers: {
        reponedor: { ...this.save.workers.reponedor },
        cajero: { ...this.save.workers.cajero },
        bodeguero: { ...this.save.workers.bodeguero },
      },
      currentMission: mission
        ? {
            title: mission.title,
            description: mission.description,
            progress: Math.min(mProgress, mTarget),
            target: mTarget,
            rewardMoney: mission.rewardMoney,
            completedAll: false,
          }
        : {
            title: '¡Maestro de Valparaíso!',
            description: 'Completaste todas las metas de Las Lilis. ¡Sigue creciendo!',
            progress: 1,
            target: 1,
            rewardMoney: 0,
            completedAll: true,
          },
      proximity: { ...this.proximity },
      toast: this.activeToast ? { ...this.activeToast } : null,
      gameOverReason: this.gameOverReason,
      totalEarned: this.save.totalEarned,
      salesCount: this.save.salesCount,
    };

    this.onHudUpdate(snapshot);
  }

  public dispose() {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.delayTimerId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.canvas.removeEventListener('pointerdown', this.handleCanvasPointerDown);
    window.removeEventListener('pointermove', this.handleCanvasPointerMove);
    window.removeEventListener('pointerup', this.handleCanvasPointerUp);
    this.audio.dispose();
    if (this.canvas.parentElement === this.container) {
      this.container.removeChild(this.canvas);
    }
  }
}

export { UPGRADE_COSTS };
