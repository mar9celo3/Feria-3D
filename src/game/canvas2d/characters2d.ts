import { CUSTOMER_ARCHETYPES, WORKER_CONFIGS } from '../config';
import type { CharacterId, CustomerArchetypeId, ProduceId, WorkerTypeId } from '../types';
import { bakePixelSprite, drawPixelSprite, drawSnesBox } from './pixelArt';
import { drawProduce2D } from './vegetables2d';

// Modern 16-bit SNES RPG chibi character sprites (20x26 pixel grid, 3-frame walk cycle).

const O = '#16211A'; // Crisp dark SNES outline

function hexToCss(num: number): string {
  return `#${num.toString(16).padStart(6, '0')}`;
}

function shadeHex(hex: string, factor: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * factor)));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

export interface CharacterDrawOptions {
  x: number;
  y: number;
  scale?: number;
  walkPhase: number;
  moving: boolean;
  facingX: number; // -1 left, 1 right
  bounceScale?: number; // 0..1 squash/stretch pop
  carrying: ProduceId[];
  bubble?: { text: string; bg: string };
  patienceRatio?: number; // undefined = hidden, 0..1 visible
}

// --- LILI: 20x26 Modern 16-bit SNES Sprite (Matches uploaded Lili artwork) ---
const LILI_PALETTE: Record<string, string> = {
  o: O,
  h: '#272326', // hair dark
  H: '#443E44', // hair sheen highlight
  s: '#F7C79C', // warm skin
  S: '#DB9E72', // skin shadow
  p: '#F28B82', // rosy blush
  e: '#1D1513', // eyes
  w: '#FFFFFF', // eye glint & tank
  r: '#ED3B2D', // red pendant & earrings
  R: '#A61F18', // red earring shade
  k: '#36353B', // black hoodie mid
  K: '#222126', // black hoodie shade
  a: '#4E5159', // charcoal waist apron
  A: '#35383E', // apron pocket shade
  b: '#2E95E8', // bright blue cloth in pockets
  c: '#F5EFE0', // sneaker white sole
};

const LILI_UPPER = [
  '.......oooooo.......',
  '......ohHhhHho......',
  '.....oohhhhhhoo.....',
  '....ohHhhhhhhHho....',
  '...ohhhohhhhoohho...',
  '...ohhsssssssshoo...',
  '...ohsswsssswssh....'.replace(/\.$/, 'o'),
  '...orssessssessro...',
  '...oRsspsssspssRo...',
  '....oSSssSSssSSo....',
  '.....oookwwkooo.....',
  '...ookkkkrrkkkkoo...',
  '..okkkKkkwwkkKkkko..',
  '..okkkKkkkkkkKkkko..',
  '..oskoaaaaaaaaokso..',
  '...ooabAaaaaAbAoo...',
  '....oaAAaaaaAAao....',
  '....oAAAAAAAAAAo....',
  '.....oKKooooKKo.....',
];

const LILI_LEGS_IDLE = [
  '.....oKKo..oKKo.....',
  '.....oKKo..oKKo.....',
  '.....okko..okko.....',
  '.....occo..occo.....',
  '......oo....oo......',
];

const LILI_LEGS_LEFT = [
  '....oKKo....oKKo....',
  '....okko....oKKo....',
  '....occo....okko....',
  '.....oo.....occo....',
  '.............oo.....',
];

const LILI_LEGS_RIGHT = [
  '....oKKo....oKKo....',
  '....oKKo....okko....',
  '....okko....occo....',
  '....occo.....oo.....',
  '.....oo.............',
];

// --- MARCELO: 20x26 Modern 16-bit SNES Sprite (Matches uploaded Marcelo artwork) ---
const MARCELO_PALETTE: Record<string, string> = {
  o: O,
  t: '#32828E', // teal cap mid
  T: '#205B66', // teal cap shade
  L: '#56B3BD', // teal cap highlight
  w: '#FAF4E2', // emblem cream & eye glint
  g: '#3BA349', // leaf emblem green
  h: '#33231A', // dark wavy hair & beard
  H: '#523A2B', // hair highlight
  s: '#F5C294', // warm skin
  S: '#D99B6C', // skin shade
  e: '#1C1412', // eyes
  v: '#689C62', // olive cargo vest
  V: '#497545', // olive vest pocket shade
  l: '#8AC282', // olive vest highlight
  k: '#2A2C33', // charcoal shirt & pants
  K: '#1B1D22', // dark pants shade
  c: '#EFE9D8', // sneaker sole
};

const MARCELO_UPPER = [
  '.....oooooooooo.....',
  '....otLLtwgwLto.....'.replace(/^..../, '....').padEnd(20, '.'),
  '...ottttwggwttTo....',
  '..oTTTTTTTTTTTTTT...',
  '...ohHhhhhhhhhhho...',
  '..ohhsssssssssshho..',
  '..ohsswsssssswshho..',
  '..ohssesssssseshho..',
  '..ohhhsssssssshhho..',
  '...ohhhhswwshhhho...',
  '....ohhhhhhhhhho....',
  '...oolvokwwkovlo....',
  '..oklvvokggkovvko...',
  '..oslvVokkkkoVvso...',
  '..oslvVokkkkoVvso...',
  '..osovVokkkkoVoko...',
  '...ooVVooooooVVoo...',
  '....okkkkkkkkkko....',
  '....okKkoooKkwko....',
];

// Fix Marcelo row 1 length explicitly (exact 20 chars)
MARCELO_UPPER[1] = '....otLLtwgwLtto....';
MARCELO_UPPER[3] = '..oTTTTTTTTTTTTTTo..';

const MARCELO_LEGS_IDLE = [
  '....okKko..oKggo....',
  '....okKko..oKggo....',
  '....oKKko..oKKko....',
  '....occco..occco....',
  '.....ooo....ooo.....',
];

const MARCELO_LEGS_LEFT = [
  '...okKko....oKggo...',
  '...oKKko....oKggo...',
  '...occco....oKKko...',
  '....ooo.....occco...',
  '.............ooo....',
];

const MARCELO_LEGS_RIGHT = [
  '...okKko....oKggo...',
  '...okKko....oKKko...',
  '...oKKko....occco...',
  '...occco.....ooo....',
  '....ooo.............',
];

// --- Generic 20x24 SNES Sprite Builder for Workers & Caseros ---
function buildNpcRows(hasHat: boolean, hasTote: boolean, frame: 0 | 1 | 2): string[] {
  const hatTop = hasHat
    ? [
        '.....oooooooooo.....',
        '....oCCCcCCcCCCo....',
        '...oCCCCCCCCCCCo....',
        '..oBBBBBBBBBBBBBo...',
      ]
    : [
        '......oooooooo......',
        '....oohHhhhhHhoo....',
        '...ohhhhhhhhhhhho...',
        '...ohhhhoooohhhho...',
      ];

  const upper = [
    ...hatTop,
    '...ohssssssssssho...',
    '...osswsssssswsso...',
    '...ossessssssesso...',
    '...osspSssssSpsso...',
    '....oSSssSSssSSo....',
    '....ooXXXXXXXXoo....',
    '...oXXlXXXXXXdXXo...',
    '..osXXlXXXXXXdXXso..',
    hasTote ? '..osXXlXXXXXXdXoTTo.' : '..osXXlXXXXXXdXXso..',
    hasTote ? '...oXXddddddddXoTTo.' : '...oXXddddddddXXo...',
    hasTote ? '....oPPPPPPPPPoTTTo.' : '....oPPPPPPPPPPo....',
    '....oPPPooooPPPo....',
  ];

  const legs =
    frame === 0
      ? [
          '.....oPPo..oPPo.....',
          '.....oPPo..oPPo.....',
          '.....oUUo..oUUo.....',
          '......oo....oo......',
        ]
      : frame === 1
        ? [
            '....oPPo....oPPo....',
            '....oUUo....oPPo....',
            '.....oo.....oUUo....',
            '.............oo.....',
          ]
        : [
            '....oPPo....oPPo....',
            '....oPPo....oUUo....',
            '....oUUo.....oo.....',
            '.....oo.............',
          ];

  return [...upper, ...legs];
}

// Sprite caches (baked once into crisp offscreen pixel canvases!)
type FrameSet = [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement];

const PLAYER_SPRITES: Partial<Record<CharacterId, FrameSet>> = {};
const WORKER_SPRITES: Partial<Record<WorkerTypeId, FrameSet>> = {};
const CUSTOMER_SPRITES: Partial<Record<CustomerArchetypeId, FrameSet>> = {};

function getPlayerFrames(id: CharacterId): FrameSet {
  if (!PLAYER_SPRITES[id]) {
    if (id === 'lili') {
      PLAYER_SPRITES[id] = [
        bakePixelSprite([...LILI_UPPER, ...LILI_LEGS_IDLE], LILI_PALETTE),
        bakePixelSprite([...LILI_UPPER, ...LILI_LEGS_LEFT], LILI_PALETTE),
        bakePixelSprite([...LILI_UPPER, ...LILI_LEGS_RIGHT], LILI_PALETTE),
      ];
    } else {
      PLAYER_SPRITES[id] = [
        bakePixelSprite([...MARCELO_UPPER, ...MARCELO_LEGS_IDLE], MARCELO_PALETTE),
        bakePixelSprite([...MARCELO_UPPER, ...MARCELO_LEGS_LEFT], MARCELO_PALETTE),
        bakePixelSprite([...MARCELO_UPPER, ...MARCELO_LEGS_RIGHT], MARCELO_PALETTE),
      ];
    }
  }
  return PLAYER_SPRITES[id]!;
}

function getWorkerFrames(type: WorkerTypeId): FrameSet {
  if (!WORKER_SPRITES[type]) {
    const vest = hexToCss(WORKER_CONFIGS[type].vestColor);
    const skin = type === 'cajero' ? '#F5C69E' : type === 'reponedor' ? '#E8B287' : '#DEA47A';
    const pal: Record<string, string> = {
      o: O,
      C: vest,
      c: shadeHex(vest, 1.2),
      B: shadeHex(vest, 0.78),
      h: '#2B221D',
      H: '#4D3B32',
      s: skin,
      S: shadeHex(skin, 0.85),
      p: type === 'cajero' ? '#F29285' : skin,
      e: '#1C1412',
      w: '#FFFFFF',
      X: vest,
      l: shadeHex(vest, 1.18),
      d: shadeHex(vest, 0.78),
      P: '#35404D',
      U: '#232830',
      T: '#F2C144',
    };
    WORKER_SPRITES[type] = [
      bakePixelSprite(buildNpcRows(true, false, 0), pal),
      bakePixelSprite(buildNpcRows(true, false, 1), pal),
      bakePixelSprite(buildNpcRows(true, false, 2), pal),
    ];
  }
  return WORKER_SPRITES[type]!;
}

function getCustomerFrames(archetype: CustomerArchetypeId): FrameSet {
  if (!CUSTOMER_SPRITES[archetype]) {
    const cfg = CUSTOMER_ARCHETYPES[archetype];
    const shirt = hexToCss(cfg.shirtColor);
    const skin = hexToCss(cfg.skinColor);
    const hair = hexToCss(cfg.hairColor);
    const hat = cfg.hatColor ? hexToCss(cfg.hatColor) : hair;
    const pal: Record<string, string> = {
      o: O,
      C: hat,
      c: shadeHex(hat, 1.2),
      B: shadeHex(hat, 0.76),
      h: hair,
      H: shadeHex(hair, 1.25),
      s: skin,
      S: shadeHex(skin, 0.85),
      p: archetype === 'senora' ? '#F29285' : skin,
      e: '#1C1412',
      w: '#FFFFFF',
      X: shirt,
      l: shadeHex(shirt, 1.18),
      d: shadeHex(shirt, 0.78),
      P: '#3B4254',
      U: '#29221E',
      T: '#F5C43D',
    };
    CUSTOMER_SPRITES[archetype] = [
      bakePixelSprite(buildNpcRows(Boolean(cfg.hatColor), archetype === 'senora', 0), pal),
      bakePixelSprite(buildNpcRows(Boolean(cfg.hatColor), archetype === 'senora', 1), pal),
      bakePixelSprite(buildNpcRows(Boolean(cfg.hatColor), archetype === 'senora', 2), pal),
    ];
  }
  return CUSTOMER_SPRITES[archetype]!;
}

function getWalkFrameIndex(walkPhase: number, moving: boolean): 0 | 1 | 2 {
  if (!moving) return 0;
  const phase = ((walkPhase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  if (phase < Math.PI * 0.5) return 1;
  if (phase < Math.PI) return 0;
  if (phase < Math.PI * 1.5) return 2;
  return 0;
}

function drawPixelShadow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const px = 3;
  const rx = Math.round(x);
  const ry = Math.round(y);
  const w = Math.round((r * 2) / px) * px;
  const h = Math.round((r * 0.75) / px) * px;
  ctx.fillStyle = 'rgba(18, 34, 24, 0.28)';
  ctx.fillRect(rx - w / 2 + px, ry - h / 2, w - px * 2, h);
  ctx.fillRect(rx - w / 2, ry - h / 2 + px, w, Math.max(px, h - px * 2));
}

function drawCarriedStack(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  carrying: ProduceId[],
  facingDir: number,
) {
  if (carrying.length === 0) return;
  const maxShow = Math.min(carrying.length, 6);
  for (let i = 0; i < maxShow; i++) {
    const id = carrying[i];
    const ox = x + facingDir * 17 * scale;
    const oy = y - (24 + i * 12) * scale;
    drawProduce2D(ctx, id, ox, oy, 10 * scale);
  }
}

function drawSnesBubbleAndPatience(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  bubble?: { text: string; bg: string },
  patienceRatio?: number,
) {
  ctx.save();
  const baseX = Math.round(x);
  let curY = Math.round(y - 74 * scale);

  // Classic 16-bit RPG HP/Patience Meter
  if (typeof patienceRatio === 'number') {
    const w = 48;
    const h = 11;
    drawSnesBox(ctx, baseX - w / 2, curY - h / 2, w, h, {
      fill: '#142219',
      border: '#101A14',
      px: 2,
    });
    const fillW = Math.max(4, Math.round((w - 6) * patienceRatio));
    const mainCol =
      patienceRatio > 0.5 ? '#4FE062' : patienceRatio > 0.25 ? '#FFD13B' : '#F24438';
    const hiCol =
      patienceRatio > 0.5 ? '#A6FA9D' : patienceRatio > 0.25 ? '#FFF29E' : '#FF968A';
    ctx.fillStyle = mainCol;
    ctx.fillRect(baseX - w / 2 + 3, curY - h / 2 + 3, fillW, h - 6);
    ctx.fillStyle = hiCol;
    ctx.fillRect(baseX - w / 2 + 3, curY - h / 2 + 3, fillW, 2);
    curY -= 22;
  }

  // Classic 16-bit SNES Dialog / Emote Bubble
  if (bubble) {
    ctx.font = '700 11px "Silkscreen", "Plus Jakarta Sans", monospace';
    const tw = Math.max(52, Math.ceil(ctx.measureText(bubble.text).width) + 20);
    const bh = 26;

    drawSnesBox(ctx, baseX - tw / 2, curY - bh / 2, tw, bh, {
      fill: bubble.bg,
      border: O,
      highlight: '#FFFFFF',
      shade: 'rgba(24, 42, 30, 0.16)',
      px: 2,
    });

    // Pixel speech pointer tail
    ctx.fillStyle = O;
    ctx.fillRect(baseX - 4, curY + bh / 2, 8, 3);
    ctx.fillRect(baseX - 2, curY + bh / 2 + 3, 4, 3);
    ctx.fillStyle = bubble.bg;
    ctx.fillRect(baseX - 2, curY + bh / 2 - 2, 4, 4);

    ctx.fillStyle = '#18241C';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(bubble.text, baseX, curY + 0.5);
  }

  ctx.restore();
}

export function drawPlayableCharacter2D(
  ctx: CanvasRenderingContext2D,
  characterId: CharacterId,
  opts: CharacterDrawOptions,
) {
  const scale = opts.scale ?? 1.2;
  const frameIdx = getWalkFrameIndex(opts.walkPhase, opts.moving);
  const bob = opts.moving && frameIdx !== 0 ? 3 : 0;
  const pop = opts.bounceScale ? Math.sin(opts.bounceScale * Math.PI) * 0.12 : 0;
  const facingDir = opts.facingX < -0.1 ? -1 : 1;

  drawPixelShadow(ctx, opts.x, opts.y + 1, 20 * scale);

  // Crisp 16-bit gold active-hero floor marker under feet
  const rx = Math.round(opts.x);
  const ry = Math.round(opts.y + 1);
  ctx.fillStyle = '#FFD24C';
  ctx.fillRect(rx - 18, ry - 4, 36, 3);
  ctx.fillRect(rx - 18, ry + 3, 36, 3);
  ctx.fillRect(rx - 21, ry - 1, 3, 4);
  ctx.fillRect(rx + 18, ry - 1, 3, 4);

  const sprite = getPlayerFrames(characterId)[frameIdx];
  const pixelSize = 2.65 * scale * (1 + pop);
  drawPixelSprite(ctx, sprite, opts.x, opts.y - bob * scale, pixelSize, facingDir < 0, 0.96);

  drawCarriedStack(ctx, opts.x, opts.y - bob * scale, scale, opts.carrying, facingDir);
}

export function drawWorker2D(
  ctx: CanvasRenderingContext2D,
  workerType: WorkerTypeId,
  opts: CharacterDrawOptions,
) {
  const scale = opts.scale ?? 1.1;
  const frameIdx = getWalkFrameIndex(opts.walkPhase, opts.moving);
  const bob = opts.moving && frameIdx !== 0 ? 2.5 : 0;
  const facingDir = opts.facingX < -0.1 ? -1 : 1;

  drawPixelShadow(ctx, opts.x, opts.y + 1, 18 * scale);

  const sprite = getWorkerFrames(workerType)[frameIdx];
  const pixelSize = 2.55 * scale;
  drawPixelSprite(ctx, sprite, opts.x, opts.y - bob * scale, pixelSize, facingDir < 0, 0.96);

  drawCarriedStack(ctx, opts.x, opts.y - bob * scale, scale, opts.carrying, facingDir);
}

export function drawCustomer2D(
  ctx: CanvasRenderingContext2D,
  archetype: CustomerArchetypeId,
  opts: CharacterDrawOptions,
) {
  const scale = opts.scale ?? 1.1;
  const frameIdx = getWalkFrameIndex(opts.walkPhase, opts.moving);
  const bob = opts.moving && frameIdx !== 0 ? 2.5 : 0;
  const facingDir = opts.facingX < -0.1 ? -1 : 1;

  drawPixelShadow(ctx, opts.x, opts.y + 1, 18 * scale);

  const sprite = getCustomerFrames(archetype)[frameIdx];
  const pixelSize = 2.55 * scale;
  drawPixelSprite(ctx, sprite, opts.x, opts.y - bob * scale, pixelSize, facingDir < 0, 0.96);

  drawCarriedStack(ctx, opts.x, opts.y - bob * scale, scale, opts.carrying, facingDir);

  if (opts.bubble || typeof opts.patienceRatio === 'number') {
    drawSnesBubbleAndPatience(ctx, opts.x, opts.y, scale, opts.bubble, opts.patienceRatio);
  }
}
