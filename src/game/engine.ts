import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CUSTOMER_ARCHETYPES,
  DEFAULT_SETTINGS,
  DIFFICULTIES,
  MISSIONS,
  PLAYER_SPAWN_POS,
  PRODUCE_LIST,
  PRODUCE_MAP,
  REGISTER_OPERATOR_POS,
  REGISTER_POS,
  REGISTER_QUEUE_START,
  SAVE_STORAGE_KEY,
  UPGRADE_COSTS,
  WORKER_CONFIGS,
} from './config';
import { FeriaAudio } from './audio';
import {
  animateCharacterRig,
  createCustomerCharacter,
  createEmotionSprite,
  createPlayableCharacter,
  createWorkerCharacter,
  type AnimatedCharacterRig,
} from './models/characters';
import {
  createMarketWorld,
  syncProduceVisualStack,
  type MarketWorldRefs,
} from './models/environment';
import { createProduceMesh } from './models/vegetables';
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
  rig: AnimatedCharacterRig;
  x: number;
  z: number;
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
  bubble?: THREE.Sprite;
  bubbleTimer: number;
}

interface WorkerEntity {
  type: WorkerTypeId;
  rig: AnimatedCharacterRig;
  x: number;
  z: number;
  carrying: ProduceId[];
  targetProduce: ProduceId | null;
  state: 'idle' | 'to_crate' | 'to_display' | 'patrol';
  actionTimer: number;
  patrolDir: number;
}

interface Particle {
  mesh: THREE.Mesh;
  active: boolean;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

// Reusable scratch vectors (zero GC in render loop)
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class FeriaGameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private world: MarketWorldRefs;
  private audio = new FeriaAudio();
  private isSoftwareGl: boolean;

  private phase: GamePhase = 'title';
  private save: SaveData;
  private settings: GameSettings = { ...DEFAULT_SETTINGS };

  // Player state
  private playerRig: AnimatedCharacterRig;
  private playerX = PLAYER_SPAWN_POS.x;
  private playerZ = PLAYER_SPAWN_POS.z;
  private playerYaw = 0;
  private playerCarrying: ProduceId[] = [];
  private restockTimer = 0;
  private pickupBounce = 0;

  // Input state
  private keys = new Set<string>();
  private joyX = 0;
  private joyY = 0;
  private sprintHeld = false;
  private cameraYawOffset = 0;
  private cameraZoomPreset = 0; // 0 = default, 1 = closer, 2 = wider
  private isDraggingCamera = false;
  private dragStartX = 0;
  private dragStartYaw = 0;

  // Dynamic entities
  private customers: CustomerEntity[] = [];
  private nextCustomerId = 1;
  private spawnTimer = 2.0;
  private workers = new Map<WorkerTypeId, WorkerEntity>();
  private particles: Particle[] = [];
  private particleCursor = 0;

  // Loop & timers
  private frameId = 0;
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
    this.isSoftwareGl = detectSoftwareWebGL();

    // Load existing save for preview or default normal stall
    const existing = this.loadSavedProgress();
    this.save = existing || createInitialSaveData('normal', 'lili');

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.applyGraphicsQuality();
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Scene & coastal Valparaíso sky atmosphere
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x7fc4eb);
    this.scene.fog = new THREE.FogExp2(0x8ecbeb, 0.0115);

    // Mandatory studio environment map for crisp PBR speculars
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Camera (isometric-feel slightly elevated 3rd person perspective)
    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.5, 130);
    this.camera.position.set(0, 12.5, 16.5);
    this.camera.lookAt(0, 1.2, 0);

    // Warm Valparaíso afternoon sun + cool coastal sky hemisphere fill
    const hemi = new THREE.HemisphereLight(0xd9f2ff, 0x8a6d4b, 0.65);
    hemi.position.set(0, 40, 0);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff0d4, 1.42);
    this.sunLight.position.set(16, 26, 15);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 65;
    const d = 17;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);

    // Subtle warm fill rim light from the front-west
    const rimLight = new THREE.DirectionalLight(0xffd7a8, 0.45);
    rimLight.position.set(-14, 10, 12);
    this.scene.add(rimLight);

    // Build Valparaíso Market World
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.world = createMarketWorld(this.scene, maxAniso);

    // Player character rig
    this.playerRig = createPlayableCharacter(this.save.character);
    this.playerRig.root.position.set(this.playerX, 0, this.playerZ);
    this.scene.add(this.playerRig.root);

    // Pooled particles (coins & sparkles)
    this.initParticlePool();

    // Sync world visuals to save state
    this.syncWorldToSave();

    // Pre-spawn 2 friendly ambient caseros for lively title screen
    this.spawnCustomer();
    this.spawnCustomer();

    // Pre-warm shaders on GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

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

  private initParticlePool() {
    const coinGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.05, 10);
    coinGeo.rotateZ(Math.PI / 2);
    const sparkleGeo = new THREE.OctahedronGeometry(0.1, 0);
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xffd13b,
      emissive: 0xd69614,
      emissiveIntensity: 0.4,
      metalness: 0.7,
      roughness: 0.25,
    });
    const sparkleMat = new THREE.MeshStandardMaterial({
      color: 0x5be36b,
      emissive: 0x2ea843,
      emissiveIntensity: 0.4,
      roughness: 0.3,
    });

    for (let i = 0; i < 60; i++) {
      const isCoin = i < 30;
      const mesh = new THREE.Mesh(isCoin ? coinGeo : sparkleGeo, isCoin ? coinMat : sparkleMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.6,
      });
    }
  }

  private spawnParticles(x: number, y: number, z: number, count: number, kind: 'coin' | 'sparkle') {
    const startIdx = kind === 'coin' ? 0 : 30;
    const endIdx = kind === 'coin' ? 30 : 60;
    let spawned = 0;
    for (let attempt = 0; attempt < 30 && spawned < count; attempt++) {
      const idx = startIdx + ((this.particleCursor + attempt) % (endIdx - startIdx));
      const p = this.particles[idx];
      if (!p.active) {
        p.active = true;
        p.mesh.visible = true;
        p.mesh.position.set(x, y, z);
        p.mesh.scale.setScalar(1);
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.2 + Math.random() * 2.2;
        p.vx = Math.cos(angle) * speed;
        p.vy = 2.8 + Math.random() * 2.4;
        p.vz = Math.sin(angle) * speed;
        p.life = 0;
        p.maxLife = 0.55 + Math.random() * 0.28;
        spawned += 1;
      }
    }
    this.particleCursor = (this.particleCursor + spawned) % 30;
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.handleCanvasPointerDown);
    window.addEventListener('pointermove', this.handleCanvasPointerMove);
    window.addEventListener('pointerup', this.handleCanvasPointerUp);
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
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
    if (document.hidden) {
      this.handleWindowBlur();
    }
  };

  private handleCanvasPointerDown = (e: PointerEvent) => {
    if (this.phase !== 'playing') return;
    this.isDraggingCamera = true;
    this.dragStartX = e.clientX;
    this.dragStartYaw = this.cameraYawOffset;
  };

  private handleCanvasPointerMove = (e: PointerEvent) => {
    if (!this.isDraggingCamera || this.phase !== 'playing') return;
    const dx = e.clientX - this.dragStartX;
    this.cameraYawOffset = THREE.MathUtils.clamp(this.dragStartYaw - dx * 0.0055, -0.75, 0.75);
  };

  private handleCanvasPointerUp = () => {
    this.isDraggingCamera = false;
  };

  // --- Public API for React Shell ---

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
      // Ignore storage quota errors cleanly
    }
  }

  public startNewGame(difficulty: DifficultyId, character: CharacterId) {
    this.audio.unlock();
    this.audio.playUpgrade();
    this.save = createInitialSaveData(difficulty, character);
    this.gameOverReason = undefined;
    this.resetSessionEntities();
    this.rebuildPlayerRig(character);
    this.syncWorldToSave();
    this.phase = 'playing';
    this.cameraYawOffset = 0;
    this.spawnCustomer();
    this.spawnCustomer();
    this.persistSave();
    this.showToast(`¡Bienvenidos a Las Lilis! Modo ${DIFFICULTIES[difficulty].subtitle}`, 'info');
    this.emitHud();
  }

  public continueGame() {
    this.audio.unlock();
    this.audio.playClick();
    const saved = this.loadSavedProgress();
    if (saved) {
      this.save = saved;
    }
    this.gameOverReason = undefined;
    this.resetSessionEntities();
    this.rebuildPlayerRig(this.save.character);
    this.syncWorldToSave();
    this.phase = 'playing';
    this.cameraYawOffset = 0;
    this.spawnCustomer();
    this.spawnCustomer();
    this.showToast(`¡De vuelta en la feria! Nivel ${this.save.level}`, 'info');
    this.emitHud();
  }

  public setPhase(next: GamePhase) {
    if (next === 'playing') {
      this.audio.unlock();
      this.keys.clear();
    } else if (next === 'paused') {
      this.persistSave();
      this.keys.clear();
    } else if (next === 'title') {
      this.persistSave();
      this.keys.clear();
    }
    this.phase = next;
    this.emitHud();
  }

  public updateSettings(next: GameSettings) {
    this.settings = { ...next };
    this.audio.configure(next.soundEnabled, next.musicEnabled, next.sfxVolume);
    this.applyGraphicsQuality();
  }

  private applyGraphicsQuality() {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      return;
    }
    const q = this.settings.graphicsQuality;
    const isMobile = window.innerWidth < 768;
    if (q === 'baja') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
    } else if (q === 'media' || (q === 'auto' && isMobile)) {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
  }

  public setJoystickVector(x: number, y: number) {
    this.joyX = THREE.MathUtils.clamp(x, -1, 1);
    this.joyY = THREE.MathUtils.clamp(y, -1, 1);
  }

  public setSprintHeld(held: boolean) {
    this.sprintHeld = held;
  }

  public cycleCameraZoom() {
    this.cameraZoomPreset = (this.cameraZoomPreset + 1) % 3;
    this.cameraYawOffset = 0;
    this.audio.playClick();
  }

  public triggerPrimaryAction() {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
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
      return;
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
    const crate = this.world.storageCrates.get(produceId);
    if (crate) {
      this.spawnParticles(crate.x, 1.0, crate.z, 8, 'sparkle');
    }
    this.showToast(`+${qty} ${PRODUCE_MAP[produceId].name} en bodega`, 'success');
    this.syncProduceStacks();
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
    const stand = this.world.displayStands.get(produceId);
    if (stand) {
      this.spawnParticles(stand.x, 1.1, stand.z, 14, 'sparkle');
    }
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
    this.spawnParticles(this.playerX, 1.5, this.playerZ, 14, 'coin');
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
    // Return carried items back to their storage crates so nothing is wasted
    for (const id of this.playerCarrying) {
      this.save.storageStock[id] = (this.save.storageStock[id] || 0) + 1;
    }
    this.playerCarrying = [];
    this.syncPlayerCarryVisuals();
    this.syncProduceStacks();
    this.audio.playClick();
    this.showToast('Verduras devueltas a bodega', 'info');
    this.emitHud();
  }

  // --- Internal World Synchronization ---

  private rebuildPlayerRig(characterId: CharacterId) {
    this.scene.remove(this.playerRig.root);
    this.playerRig = createPlayableCharacter(characterId);
    this.playerRig.root.position.set(this.playerX, 0, this.playerZ);
    this.scene.add(this.playerRig.root);
    this.syncPlayerCarryVisuals();
  }

  private resetSessionEntities() {
    this.playerX = PLAYER_SPAWN_POS.x;
    this.playerZ = PLAYER_SPAWN_POS.z;
    this.playerYaw = 0;
    this.playerCarrying = [];
    this.syncPlayerCarryVisuals();

    for (const c of this.customers) {
      this.scene.remove(c.rig.root);
    }
    this.customers = [];
    this.spawnTimer = 1.6;

    for (const w of this.workers.values()) {
      this.scene.remove(w.rig.root);
    }
    this.workers.clear();
  }

  private syncWorldToSave() {
    this.world.updateExpansionVisibility(
      this.save.upgrades.stallTier,
      this.save.unlockedProduce,
      this.save.upgrades.decorLevel,
    );
    this.syncProduceStacks();
    this.syncWorkersToSave();
  }

  private syncProduceStacks() {
    for (const prod of PRODUCE_LIST) {
      const stand = this.world.displayStands.get(prod.id)!;
      const dCount = this.save.displayStock[prod.id] || 0;
      if (stand.renderedCount !== dCount) {
        syncProduceVisualStack(stand.itemsGroup, prod.id, dCount, 12);
        stand.renderedCount = dCount;
      }

      const crate = this.world.storageCrates.get(prod.id)!;
      const cCount = this.save.storageStock[prod.id] || 0;
      if (crate.renderedCount !== cCount) {
        syncProduceVisualStack(crate.itemsGroup, prod.id, cCount, 9);
        crate.renderedCount = cCount;
      }
    }
  }

  private syncPlayerCarryVisuals() {
    const anchor = this.playerRig.carryAnchor;
    while (anchor.children.length > 0) {
      anchor.remove(anchor.children[anchor.children.length - 1]);
    }
    this.playerCarrying.forEach((id, i) => {
      const mesh = createProduceMesh(id, 0.92);
      mesh.position.set(0, i * 0.21, 0);
      mesh.rotation.y = i * 0.7;
      anchor.add(mesh);
    });
  }

  private syncWorkerCarryVisuals(worker: WorkerEntity) {
    const anchor = worker.rig.carryAnchor;
    while (anchor.children.length > 0) {
      anchor.remove(anchor.children[anchor.children.length - 1]);
    }
    worker.carrying.forEach((id, i) => {
      const mesh = createProduceMesh(id, 0.88);
      mesh.position.set(0, i * 0.2, 0);
      anchor.add(mesh);
    });
  }

  private syncWorkersToSave() {
    (['reponedor', 'cajero', 'bodeguero'] as WorkerTypeId[]).forEach((type) => {
      const shouldExist = this.save.workers[type].hired;
      const exists = this.workers.has(type);
      if (shouldExist && !exists) {
        const rig = createWorkerCharacter(type);
        let startX = -3.2;
        let startZ = -2.4;
        if (type === 'cajero') {
          startX = REGISTER_OPERATOR_POS.x;
          startZ = REGISTER_OPERATOR_POS.z;
        } else if (type === 'bodeguero') {
          startX = 0;
          startZ = -3.2;
        }
        rig.root.position.set(startX, 0, startZ);
        this.scene.add(rig.root);
        this.workers.set(type, {
          type,
          rig,
          x: startX,
          z: startZ,
          carrying: [],
          targetProduce: null,
          state: type === 'bodeguero' ? 'patrol' : 'idle',
          actionTimer: 0,
          patrolDir: 1,
        });
      } else if (!shouldExist && exists) {
        const w = this.workers.get(type)!;
        this.scene.remove(w.rig.root);
        this.workers.delete(type);
      }
    });
  }

  // --- Core Simulation Loop ---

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
        if (this.toastTimer <= 0) {
          this.activeToast = null;
        }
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
      // Paused or GameOver: gentle visual coin spin without advancing simulation
      this.updateParticles(dt * 0.2);
    }

    // Animate register coin indicator
    const hasQueue = this.getFrontQueueCustomer() !== null;
    this.world.registerCoinGlow.visible = hasQueue && this.phase === 'playing';
    if (this.world.registerCoinGlow.visible) {
      this.world.registerCoinGlow.rotation.y += dt * 3.2;
      this.world.registerCoinGlow.position.y = 2.25 + Math.sin(this.elapsed * 4.5) * 0.14;
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = window.requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateTitleCamera(_dt: number) {
    // Frame Puesto LAS LILIS cleanly to the right of the left-anchored Title card on desktop,
    // and centered on portrait mobile, showcasing the signboard, vegetables & colorful Valparaíso houses!
    const t = this.elapsed * 0.22;
    const isWide = this.camera.aspect > 1.1;
    const xBias = isWide ? -4.2 : 0;
    const cx = xBias + Math.sin(t) * 3.4;
    const cz = isWide ? 16.5 + Math.cos(t * 0.6) * 1.0 : 21.0;
    const cy = isWide ? 7.6 + Math.sin(t * 0.45) * 0.45 : 9.4;
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(xBias * 0.85, 2.2, -3.2);
  }

  private updatePlayCamera(dt: number) {
    const portraitFactor = this.camera.aspect < 0.85 ? 1.48 : 1.0;
    const baseDist = this.cameraZoomPreset === 0 ? 11.8 : this.cameraZoomPreset === 1 ? 9.0 : 14.8;
    const baseHeight = this.cameraZoomPreset === 0 ? 10.2 : this.cameraZoomPreset === 1 ? 8.0 : 12.6;
    const zoomDist = baseDist * portraitFactor;
    const zoomHeight = baseHeight * (this.camera.aspect < 0.85 ? 1.32 : 1.0);

    const sinY = Math.sin(this.cameraYawOffset);
    const cosY = Math.cos(this.cameraYawOffset);

    _camDesired.set(
      this.playerX * 0.72 + sinY * zoomDist,
      zoomHeight,
      this.playerZ * 0.55 + cosY * zoomDist,
    );
    _camTarget.set(this.playerX * 0.68, 1.1, this.playerZ * 0.45 - 1.2);

    const k = 1 - Math.exp(-7.5 * dt);
    this.camera.position.lerp(_camDesired, k);
    this.camera.lookAt(_camTarget);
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
    let actualSpeed = 0;

    if (mag > 0.08) {
      const clampedMag = Math.min(1, mag);
      const nx = moveX / mag;
      const nz = moveZ / mag;

      // Rotate movement vector by camera yaw offset so controls always match screen directions!
      const cosY = Math.cos(this.cameraYawOffset);
      const sinY = Math.sin(this.cameraYawOffset);
      const worldDirX = nx * cosY + nz * sinY;
      const worldDirZ = -nx * sinY + nz * cosY;

      const speed = getPlayerMoveSpeed(this.save.upgrades, sprinting) * clampedMag;
      const nextPos = resolveCircleAABBCollision(
        this.playerX + worldDirX * speed * dt,
        this.playerZ + worldDirZ * speed * dt,
        0.46,
        this.world.obstacles,
        this.world.playBounds,
      );

      actualSpeed = Math.hypot(nextPos.x - this.playerX, nextPos.z - this.playerZ) / Math.max(dt, 0.001);
      this.playerX = nextPos.x;
      this.playerZ = nextPos.z;

      const targetYaw = Math.atan2(worldDirX, worldDirZ);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * (1 - Math.exp(-14 * dt));
    }

    this.playerRig.root.position.set(this.playerX, 0, this.playerZ);
    this.playerRig.root.rotation.y = this.playerYaw;

    // Subtle squash-and-stretch feedback on pickup/restock
    if (this.pickupBounce > 0) {
      this.pickupBounce = Math.max(0, this.pickupBounce - dt * 5.5);
      const s = 1 + Math.sin(this.pickupBounce * Math.PI) * 0.14;
      this.playerRig.bodyGroup.scale.set(2 - s, s, 2 - s);
    } else {
      this.playerRig.bodyGroup.scale.set(1, 1, 1);
    }

    animateCharacterRig(
      this.playerRig,
      actualSpeed,
      dt,
      this.playerCarrying.length > 0,
    );
  }

  private updateProximityAndAutoActions(dt: number) {
    this.restockTimer = Math.max(0, this.restockTimer - dt);

    // Clear highlight rings
    for (const s of this.world.displayStands.values()) {
      (s.highlightRing.material as THREE.MeshBasicMaterial).opacity = 0;
    }
    for (const c of this.world.storageCrates.values()) {
      (c.highlightRing.material as THREE.MeshBasicMaterial).opacity = 0;
    }

    let nextProx: ProximityAction = { type: 'none', label: '' };

    // 1. Check Cash Register proximity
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

    // 2. Check nearest visible Display Stand
    let closestStandDist = 1.68;
    let closestStandId: ProduceId | null = null;
    for (const id of this.save.unlockedProduce) {
      const stand = this.world.displayStands.get(id);
      if (!stand || !stand.group.visible) continue;
      const dist = Math.hypot(this.playerX - stand.x, this.playerZ - stand.z);
      if (dist < closestStandDist) {
        closestStandDist = dist;
        closestStandId = id;
      }
    }

    if (closestStandId) {
      const stand = this.world.displayStands.get(closestStandId)!;
      const maxCap = getDisplayMaxCapacity(this.save.upgrades);
      const currentStock = this.save.displayStock[closestStandId] || 0;
      const hasMatching = this.playerCarrying.includes(closestStandId);
      if (hasMatching && currentStock < maxCap) {
        (stand.highlightRing.material as THREE.MeshBasicMaterial).opacity = 0.72;
        nextProx = {
          type: 'restock_display',
          label: `Reponer ${PRODUCE_MAP[closestStandId].name}`,
          sublabel: `${currentStock}/${maxCap}`,
          produceId: closestStandId,
        };
        if (this.restockTimer <= 0) {
          this.tryRestockDisplay(closestStandId, false);
        }
        this.proximity = nextProx;
        return;
      }
    }

    // 3. Check nearest visible Storage Crate
    let closestCrateDist = 1.65;
    let closestCrateId: ProduceId | null = null;
    for (const id of this.save.unlockedProduce) {
      const crate = this.world.storageCrates.get(id);
      if (!crate || !crate.group.visible) continue;
      const dist = Math.hypot(this.playerX - crate.x, this.playerZ - crate.z);
      if (dist < closestCrateDist) {
        closestCrateDist = dist;
        closestCrateId = id;
      }
    }

    if (closestCrateId) {
      const crate = this.world.storageCrates.get(closestCrateId)!;
      const stock = this.save.storageStock[closestCrateId] || 0;
      const maxCarry = getMaxCarryCapacity(this.save.upgrades);
      (crate.highlightRing.material as THREE.MeshBasicMaterial).opacity = 0.75;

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
        if (this.restockTimer <= 0) {
          this.tryPickupFromCrate(closestCrateId, false);
        }
      } else {
        nextProx = {
          type: 'none',
          label: 'Brazos llenos · Lleva al exhibidor',
        };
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
    for (let i = 0; i < count; i++) {
      this.playerCarrying.push(produceId);
    }
    this.restockTimer = getRestockCooldown(this.save.difficulty, this.save.upgrades);
    this.pickupBounce = 1;
    this.audio.playPickup();
    this.syncPlayerCarryVisuals();
    this.syncProduceStacks();
    this.emitHud();
  }

  private tryRestockDisplay(produceId: ProduceId, burst: boolean) {
    const maxCap = getDisplayMaxCapacity(this.save.upgrades);
    const cur = this.save.displayStock[produceId] || 0;
    if (cur >= maxCap) return;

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
      const stand = this.world.displayStands.get(produceId);
      if (stand) {
        this.spawnParticles(stand.x, 1.15, stand.z, 5, 'sparkle');
      }
      this.syncPlayerCarryVisuals();
      this.syncProduceStacks();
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
    const rig = createCustomerCharacter(archetype);

    const fromLeft = Math.random() < 0.5;
    const startX = fromLeft ? -16.5 : 16.5;
    const startZ = 6.2 + Math.random() * 2.1;
    rig.root.position.set(startX, 0, startZ);
    this.scene.add(rig.root);

    // Build shopping wishlist from unlocked produce
    const baseItems =
      cfg.minItems + Math.floor(Math.random() * (cfg.maxItems - cfg.minItems + 1));
    const itemCount = Math.max(1, Math.min(6, Math.round(baseItems * diff.demandMultiplier)));
    const unlocked = this.save.unlockedProduce;
    const wishlist: ProduceId[] = [];
    for (let i = 0; i < itemCount; i++) {
      wishlist.push(unlocked[Math.floor(Math.random() * unlocked.length)]);
    }

    const firstWant = wishlist.shift() || unlocked[0];
    const stand = this.world.displayStands.get(firstWant)!;
    const maxPatience = cfg.patienceSec * diff.patienceMultiplier;

    const customer: CustomerEntity = {
      id: this.nextCustomerId++,
      archetype,
      rig,
      x: startX,
      z: startZ,
      targetX: stand.x + (Math.random() - 0.5) * 0.4,
      targetZ: stand.z + 1.25,
      exitX: fromLeft ? 18.0 : -18.0,
      state: 'shopping',
      wishlist,
      bag: [],
      currentWant: firstWant,
      patience: maxPatience,
      maxPatience,
      waitStockTimer: 0,
      checkoutProgress: 0,
      bubbleTimer: 0,
    };

    this.customers.push(customer);
  }

  private setCustomerBubble(c: CustomerEntity, text: string, bgColor: string, duration = 2.6) {
    if (c.bubble) {
      c.rig.root.remove(c.bubble);
      c.bubble.material.map?.dispose();
      c.bubble.material.dispose();
    }
    const sp = createEmotionSprite(text, bgColor);
    sp.position.set(0, 2.52, 0);
    c.rig.root.add(sp);
    c.bubble = sp;
    c.bubbleTimer = duration;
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
    c.targetZ = 7.4;
    if (c.rig.patienceBarGroup) c.rig.patienceBarGroup.visible = false;
    this.setCustomerBubble(c, `+${formatCLP(total)}`, '#d6f7c8', 2.4);

    this.audio.playCashRegister();
    this.spawnParticles(REGISTER_POS.x, 1.6, REGISTER_POS.z, 12, 'coin');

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
    c.targetZ = 7.6;
    if (c.rig.patienceBarGroup) c.rig.patienceBarGroup.visible = false;
    this.setCustomerBubble(c, reason, '#ffd2cc', 2.8);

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

    // Spawn new caseros
    this.spawnTimer -= dt;
    const cap = titleAmbientOnly ? 4 : diff.maxCustomers;
    if (this.spawnTimer <= 0 && this.customers.length < cap) {
      this.spawnCustomer();
      this.spawnTimer = titleAmbientOnly ? 3.5 : diff.spawnIntervalSec * (0.85 + Math.random() * 0.3);
    }

    const queue = this.getQueueCustomers();

    for (let i = this.customers.length - 1; i >= 0; i--) {
      const c = this.customers[i];
      const cfg = CUSTOMER_ARCHETYPES[c.archetype];

      if (c.bubble && c.bubbleTimer > 0) {
        c.bubbleTimer -= dt;
        if (c.bubbleTimer <= 0) {
          c.rig.root.remove(c.bubble);
          c.bubble.material.map?.dispose();
          c.bubble.material.dispose();
          c.bubble = undefined;
        }
      }

      // Queue target slots line up neatly along +Z/+X from register
      if (c.state === 'queuing') {
        const qIdx = queue.indexOf(c);
        c.targetX = REGISTER_QUEUE_START.x + qIdx * 1.15;
        c.targetZ = REGISTER_QUEUE_START.z + (qIdx > 0 ? 0.55 : 0);
      }

      // Move toward target
      const dx = c.targetX - c.x;
      const dz = c.targetZ - c.z;
      const dist = Math.hypot(dx, dz);
      let movedSpeed = 0;

      if (dist > 0.16) {
        const step = Math.min(dist, cfg.moveSpeed * dt);
        c.x += (dx / dist) * step;
        c.z += (dz / dist) * step;
        movedSpeed = cfg.moveSpeed;
        c.rig.root.rotation.y = Math.atan2(dx, dz);
      } else {
        // Arrived at destination
        if (c.state === 'shopping' && c.currentWant) {
          c.rig.root.rotation.y = Math.PI; // face display
          if (titleAmbientOnly) {
            // In title mode just wander happily
            c.state = 'leaving_happy';
            c.targetX = c.exitX;
            c.targetZ = 7.4;
          } else {
            const avail = this.save.displayStock[c.currentWant] || 0;
            if (avail > 0) {
              this.save.displayStock[c.currentWant] -= 1;
              c.bag.push(c.currentWant);
              const mesh = createProduceMesh(c.currentWant, 0.78);
              mesh.position.set((c.bag.length % 2 - 0.5) * 0.14, Math.floor(c.bag.length / 2) * 0.18, 0);
              c.rig.carryAnchor.add(mesh);
              this.syncProduceStacks();
              this.advanceCustomerWishlist(c);
            } else {
              c.state = 'waiting_stock';
              c.waitStockTimer = 5.5 * diff.patienceMultiplier;
              this.setCustomerBubble(c, `¿${PRODUCE_MAP[c.currentWant].shortName}?`, '#fff0c2', 3.5);
            }
          }
        } else if (c.state === 'waiting_stock' && c.currentWant) {
          const avail = this.save.displayStock[c.currentWant] || 0;
          if (avail > 0) {
            c.state = 'shopping';
          } else {
            c.waitStockTimer -= dt;
            c.patience -= dt * 1.45;
            if (c.waitStockTimer <= 0) {
              this.advanceCustomerWishlist(c);
            }
          }
        } else if (c.state === 'queuing') {
          c.rig.root.rotation.y = Math.PI; // face register
        } else if (c.state === 'leaving_happy' || c.state === 'leaving_angry') {
          this.scene.remove(c.rig.root);
          this.customers.splice(i, 1);
          continue;
        }
      }

      // Patience tick & visual bar during active play
      if (!titleAmbientOnly && (c.state === 'waiting_stock' || c.state === 'queuing')) {
        c.patience -= dt;
        const ratio = THREE.MathUtils.clamp(c.patience / c.maxPatience, 0, 1);
        if (c.rig.patienceBarGroup && c.rig.patienceBarFill) {
          c.rig.patienceBarGroup.visible = true;
          c.rig.patienceBarFill.scale.x = Math.max(0.01, ratio);
          const barMat = c.rig.patienceBarFill.material as THREE.MeshBasicMaterial;
          if (ratio > 0.5) barMat.color.setHex(0x45c257);
          else if (ratio > 0.25) barMat.color.setHex(0xf2b529);
          else barMat.color.setHex(0xe03b2a);
        }
        if (c.patience <= 0) {
          this.handleCustomerAngryLeave(
            c,
            c.state === 'waiting_stock' ? '¡Sin stock!' : '¡Mucha fila!',
          );
        }
      }

      c.rig.root.position.set(c.x, 0, c.z);
      animateCharacterRig(c.rig, movedSpeed, dt, c.bag.length > 0, this.camera.quaternion);
    }
  }

  private advanceCustomerWishlist(c: CustomerEntity) {
    if (c.wishlist.length > 0) {
      const next = c.wishlist.shift()!;
      c.currentWant = next;
      const stand = this.world.displayStands.get(next)!;
      c.state = 'shopping';
      c.targetX = stand.x + (Math.random() - 0.5) * 0.4;
      c.targetZ = stand.z + 1.25;
    } else if (c.bag.length > 0) {
      c.currentWant = null;
      c.state = 'queuing';
    } else {
      // Couldn't find any item in stock
      this.handleCustomerAngryLeave(c, '¡Vacío!');
    }
  }

  // --- Worker AI (Reponedor, Cajero, Bodeguero) ---

  private updateWorkers(dt: number) {
    for (const worker of this.workers.values()) {
      const level = this.save.workers[worker.type].level;
      const speed = 2.6 + level * 0.65;

      if (worker.type === 'cajero') {
        // Stays behind cash register and automatically rings up the front customer
        worker.x = REGISTER_OPERATOR_POS.x;
        worker.z = REGISTER_OPERATOR_POS.z;
        worker.rig.root.position.set(worker.x, 0, worker.z);
        worker.rig.root.rotation.y = 0;

        const front = this.getFrontQueueCustomer();
        if (front) {
          const duration = Math.max(0.55, (1.55 - level * 0.3) * (0.7 + front.bag.length * 0.14));
          front.checkoutProgress += dt / duration;
          if (front.checkoutProgress >= 1) {
            this.completeCustomerCheckout(front);
          }
        }
        animateCharacterRig(worker.rig, 0, dt, false);
        continue;
      }

      if (worker.type === 'bodeguero') {
        // Patrols back aisle and automatically buys stock when storage crates drop low
        worker.actionTimer -= dt;
        const minX = this.world.playBounds.minX + 1.4;
        const maxX = this.world.playBounds.maxX - 1.4;
        worker.x += worker.patrolDir * (speed * 0.55) * dt;
        if (worker.x > maxX) {
          worker.x = maxX;
          worker.patrolDir = -1;
        } else if (worker.x < minX) {
          worker.x = minX;
          worker.patrolDir = 1;
        }
        worker.z = -3.15;
        worker.rig.root.position.set(worker.x, 0, worker.z);
        worker.rig.root.rotation.y = worker.patrolDir > 0 ? Math.PI / 2 : -Math.PI / 2;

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
              const crate = this.world.storageCrates.get(lowCrate);
              if (crate) this.spawnParticles(crate.x, 1.0, crate.z, 5, 'sparkle');
              this.syncProduceStacks();
            }
          }
          worker.actionTimer = Math.max(1.8, 4.4 - level * 0.9);
        }
        animateCharacterRig(worker.rig, speed * 0.55, dt, false);
        continue;
      }

      if (worker.type === 'reponedor') {
        // Picks up produce from crates and restocks the lowest display stand
        let moved = 0;
        if (worker.state === 'idle') {
          const maxCap = getDisplayMaxCapacity(this.save.upgrades);
          let bestId: ProduceId | null = null;
          let lowestRatio = 0.85;
          for (const id of this.save.unlockedProduce) {
            const dStock = this.save.displayStock[id] || 0;
            const cStock = this.save.storageStock[id] || 0;
            const ratio = dStock / maxCap;
            if (cStock > 0 && ratio < lowestRatio) {
              lowestRatio = ratio;
              bestId = id;
            }
          }
          if (bestId) {
            worker.targetProduce = bestId;
            worker.state = 'to_crate';
          }
        } else if (worker.state === 'to_crate' && worker.targetProduce) {
          const crate = this.world.storageCrates.get(worker.targetProduce)!;
          const tx = crate.x;
          const tz = crate.z + 1.05;
          const dx = tx - worker.x;
          const dz = tz - worker.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.2) {
            const step = Math.min(dist, speed * dt);
            worker.x += (dx / dist) * step;
            worker.z += (dz / dist) * step;
            worker.rig.root.rotation.y = Math.atan2(dx, dz);
            moved = speed;
          } else {
            const take = Math.min(2 + level, this.save.storageStock[worker.targetProduce] || 0);
            if (take > 0) {
              this.save.storageStock[worker.targetProduce] -= take;
              for (let k = 0; k < take; k++) worker.carrying.push(worker.targetProduce);
              this.syncWorkerCarryVisuals(worker);
              this.syncProduceStacks();
              worker.state = 'to_display';
            } else {
              worker.state = 'idle';
              worker.targetProduce = null;
            }
          }
        } else if (worker.state === 'to_display' && worker.targetProduce) {
          const stand = this.world.displayStands.get(worker.targetProduce)!;
          const tx = stand.x;
          const tz = stand.z - 1.05;
          const dx = tx - worker.x;
          const dz = tz - worker.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.2) {
            const step = Math.min(dist, speed * dt);
            worker.x += (dx / dist) * step;
            worker.z += (dz / dist) * step;
            worker.rig.root.rotation.y = Math.atan2(dx, dz);
            moved = speed;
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
            this.syncWorkerCarryVisuals(worker);
            this.syncProduceStacks();
            this.spawnParticles(stand.x, 1.1, stand.z, 5, 'sparkle');
            worker.state = 'idle';
            worker.targetProduce = null;
            this.checkMissionCompletion();
          }
        }

        worker.rig.root.position.set(worker.x, 0, worker.z);
        animateCharacterRig(worker.rig, moved, dt, worker.carrying.length > 0);
      }
    }
  }

  private updateParticles(dt: number) {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= 9.2 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.1, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.y += dt * 7;
      const fade = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.05, fade));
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
      this.spawnParticles(this.playerX, 1.8, this.playerZ, 18, 'coin');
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
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.handleCanvasPointerDown);
    window.removeEventListener('pointermove', this.handleCanvasPointerMove);
    window.removeEventListener('pointerup', this.handleCanvasPointerUp);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.audio.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}

export { UPGRADE_COSTS };
