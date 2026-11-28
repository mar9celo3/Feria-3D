import React, { useRef, useState } from 'react';
import {
  Camera,
  Hand,
  Pause,
  Settings,
  ShoppingBag,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  Zap,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { DIFFICULTIES, PRODUCE_MAP } from '../game/config';
import { formatCLP } from '../game/rules';
import type { GameSettings, HudSnapshot } from '../game/types';

interface GameHUDProps {
  hud: HudSnapshot;
  settings: GameSettings;
  onJoystickMove: (x: number, y: number) => void;
  onSprintChange: (sprinting: boolean) => void;
  onPrimaryAction: () => void;
  onClearCarrying: () => void;
  onCycleCamera: () => void;
  onOpenUpgrades: () => void;
  onOpenSettings: () => void;
  onToggleMute: () => void;
  onPause: () => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  settings,
  onJoystickMove,
  onSprintChange,
  onPrimaryAction,
  onClearCarrying,
  onCycleCamera,
  onOpenUpgrades,
  onOpenSettings,
  onToggleMute,
  onPause,
}) => {
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const [knobPos, setKnobPos] = useState({ x: 0, y: 0 });
  const [sprintActive, setSprintActive] = useState(false);

  const showTouch = settings.showTouchControls !== 'hidden';

  const updateJoystickFromPointer = (clientX: number, clientY: number) => {
    const el = joyBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const angle = Math.atan2(dy, dx);
    const kx = dist > 2 ? Math.cos(angle) * clamped : 0;
    const ky = dist > 2 ? Math.sin(angle) * clamped : 0;
    setKnobPos({ x: kx, y: ky });
    onJoystickMove(kx / maxR, ky / maxR);
  };

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    joyPointerId.current = e.pointerId;
    updateJoystickFromPointer(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoystickFromPointer(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    joyPointerId.current = null;
    setKnobPos({ x: 0, y: 0 });
    onJoystickMove(0, 0);
  };

  const xpRatio = Math.min(100, Math.round((hud.xp / Math.max(1, hud.xpToNext)) * 100));
  const missionRatio = Math.min(
    100,
    Math.round((hud.currentMission.progress / Math.max(1, hud.currentMission.target)) * 100),
  );
  const diffLabel = DIFFICULTIES[hud.difficulty].label;
  const hasAlerts = hud.emptyDisplayProduce.length > 0 || hud.lowStockProduce.length > 0;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between safe-area-inset p-2.5 sm:p-4">
      {/* TOP PERIMETER BAR */}
      <div className="flex items-start justify-between gap-1.5 sm:gap-2">
        {/* Top-Left: Cash, Level & Active Objective */}
        <div className="flex flex-col gap-1.5 min-w-0 max-w-[49vw] sm:max-w-[330px]">
          <div className="flex items-center gap-2 bg-[#1B3A24]/92 border-2 border-[#E7B64C] rounded-xl px-2.5 sm:px-3 py-1 sm:py-1.5 shadow-md text-[#FDF6E7]">
            <div className="min-w-0">
              <div className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-[#F3D27A] leading-none truncate">
                {diffLabel}
              </div>
              <div
                data-testid="hud-money"
                className="font-mono-num font-bold text-base sm:text-2xl leading-tight text-[#FDF6E7] whitespace-nowrap"
              >
                {formatCLP(hud.money)}
              </div>
            </div>
            <div className="h-6 sm:h-7 w-px bg-[#FDF6E7]/20 shrink-0" aria-hidden="true" />
            <div className="min-w-[44px] sm:min-w-[68px]">
              <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-bold whitespace-nowrap">
                <span className="text-[#9EE39F]">Nv.{hud.level}</span>
                <span className="hidden sm:inline font-mono-num text-[10px] opacity-80">{xpRatio}%</span>
              </div>
              <div className="mt-1 h-1.5 sm:h-2 w-full bg-[#0F2415] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#5CD663] transition-transform duration-150 origin-left"
                  style={{ transform: `scaleX(${xpRatio / 100})` }}
                />
              </div>
            </div>
          </div>

          {/* Compact Mission Objective */}
          <div className="bg-[#FDF6E7]/92 border border-[#1F5E34]/40 rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 shadow-sm text-[#19281D]">
            <div className="flex items-center justify-between gap-1.5">
              <span className="font-display font-bold text-[11px] sm:text-xs truncate">
                {hud.currentMission.completedAll ? (
                  <span className="inline-flex items-center gap-1 text-[#1F5E34]">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    {hud.currentMission.title}
                  </span>
                ) : (
                  hud.currentMission.title
                )}
              </span>
              {!hud.currentMission.completedAll && (
                <span className="font-mono-num text-[10px] sm:text-[11px] font-bold text-[#1F5E34] shrink-0">
                  {hud.currentMission.progress}/{hud.currentMission.target}
                </span>
              )}
            </div>
            {!hud.currentMission.completedAll && (
              <div className="mt-1 flex items-center gap-1.5">
                <div className="flex-1 h-1.5 bg-[#1F5E34]/15 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#E59824] transition-transform duration-150 origin-left"
                    style={{ transform: `scaleX(${missionRatio / 100})` }}
                  />
                </div>
                <span className="font-mono-num text-[10px] font-bold text-[#9C5C08] shrink-0">
                  +{formatCLP(hud.currentMission.rewardMoney)}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Top-Right: Customers, Upgrades CTA & Utility Icon Buttons */}
        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5">
            {/* Customer count */}
            <div className="flex items-center gap-1 bg-[#1B3A24]/90 border border-[#FDF6E7]/25 rounded-xl px-2 sm:px-2.5 py-1.5 text-[#FDF6E7] shadow-sm">
              <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#F3D27A]" aria-hidden="true" />
              <span data-testid="hud-customers" className="font-mono-num text-[11px] sm:text-sm font-bold whitespace-nowrap">
                {hud.activeCustomers}/{hud.maxCustomers}
              </span>
              {hud.queueLength > 0 && (
                <span className="hidden sm:inline text-[11px] font-bold text-[#FFD166] ml-0.5 whitespace-nowrap">
                  · Caja {hud.queueLength}
                </span>
              )}
            </div>

            {/* Upgrades / Management Shop Button */}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenUpgrades();
              }}
              className="flex items-center gap-1 sm:gap-1.5 bg-[#D94832] hover:bg-[#BE3A26] active:scale-95 text-[#FDF6E7] font-display font-bold text-[11px] sm:text-sm px-2 sm:px-3 py-1.5 sm:py-2 rounded-xl border-2 border-[#FDF6E7]/75 shadow-md transition-all cursor-pointer whitespace-nowrap"
            >
              <ShoppingBag className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              <span>Mejoras</span>
            </button>

            {/* Compact Utility Buttons */}
            <button
              type="button"
              tabIndex={-1}
              aria-label={settings.soundEnabled ? 'Silenciar sonido' : 'Activar sonido'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-xl bg-[#1B3A24]/90 hover:bg-[#275234] text-[#FDF6E7] border border-[#FDF6E7]/25 shadow-sm cursor-pointer shrink-0"
            >
              {settings.soundEnabled ? (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4 text-[#F28B82]" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Configuración"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenSettings();
              }}
              className="hidden sm:flex w-9 h-9 items-center justify-center rounded-xl bg-[#1B3A24]/90 hover:bg-[#275234] text-[#FDF6E7] border border-[#FDF6E7]/25 shadow-sm cursor-pointer shrink-0"
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Pausar juego"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-xl bg-[#1B3A24]/90 hover:bg-[#275234] text-[#FDF6E7] border border-[#FDF6E7]/25 shadow-sm cursor-pointer shrink-0"
            >
              <Pause className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Hard Mode Walkout Warning or Low Stock Alert (concise, only when relevant) */}
          <div className="flex flex-col items-end gap-1">
            {hud.maxAngryWalkouts > 0 && (
              <div className="bg-[#7A1E15]/92 text-[#FFE5E0] text-[10px] sm:text-[11px] font-bold px-2 py-0.5 rounded-lg border border-[#F59E92]/40 font-mono-num">
                Perdidos: {hud.angryWalkouts}/{hud.maxAngryWalkouts}
              </div>
            )}
            {hasAlerts && (
              <div className="flex items-center gap-1 bg-[#4D2D0A]/90 text-[#FFE8B3] text-[10px] sm:text-[11px] font-semibold px-2 py-0.5 rounded-lg border border-[#F5C156]/40 max-w-[175px] sm:max-w-[230px] truncate">
                <AlertTriangle className="w-3 h-3 shrink-0 text-[#FFD166]" aria-hidden="true" />
                <span className="truncate">
                  {hud.emptyDisplayProduce.length > 0
                    ? `Vacío: ${hud.emptyDisplayProduce.slice(0, 2).map((id) => PRODUCE_MAP[id].shortName).join(', ')}`
                    : `Bodega: ${hud.lowStockProduce.slice(0, 2).map((id) => PRODUCE_MAP[id].shortName).join(', ')}`}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* CENTER-TOP TOAST NOTIFICATION (cleared below mobile top HUD) */}
      {hud.toast && (
        <div className="fixed top-28 sm:top-16 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-3 max-w-[92vw]">
          <div
            className={`px-3 py-1.5 rounded-xl font-display font-bold text-xs sm:text-sm shadow-lg border text-center truncate ${
              hud.toast.tone === 'success'
                ? 'bg-[#1F5E34]/95 text-[#FDF6E7] border-[#8BE88E]'
                : hud.toast.tone === 'warning'
                  ? 'bg-[#A62E20]/95 text-[#FFF2EE] border-[#FFABA1]'
                  : 'bg-[#223528]/95 text-[#FDF6E7] border-[#E7B64C]'
            }`}
          >
            {hud.toast.text}
          </div>
        </div>
      )}

      {/* BOTTOM CONTROLS: VIRTUAL JOYSTICK + CONTEXTUAL PROMPT + ACTION / SPRINT */}
      <div className="flex items-end justify-between gap-2 pb-1">
        {/* Bottom-Left: Ergonomic Mobile Virtual Joystick */}
        {showTouch ? (
          <div className="pointer-events-auto flex flex-col items-start gap-1.5">
            <div
              ref={joyBaseRef}
              onPointerDown={handleJoyDown}
              onPointerMove={handleJoyMove}
              onPointerUp={handleJoyUp}
              onPointerCancel={handleJoyUp}
              role="application"
              aria-label="Joystick de movimiento"
              className="relative w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-[#1B3A24]/55 border-2 border-[#FDF6E7]/55 flex items-center justify-center touch-none shadow-lg"
            >
              <div className="w-10 h-10 rounded-full border border-[#FDF6E7]/25" />
              <div
                className="absolute w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#FDF6E7] border-4 border-[#1F5E34] shadow-md pointer-events-none"
                style={{
                  transform: `translate3d(${knobPos.x}px, ${knobPos.y}px, 0)`,
                }}
              />
            </div>
          </div>
        ) : (
          <div />
        )}

        {/* Bottom-Center: Carrying Indicator & Contextual Proximity Cue */}
        <div className="flex flex-col items-center gap-1.5 mb-1 max-w-[44vw]">
          {hud.proximity.label && (
            <div className="bg-[#1B3A24]/92 text-[#FDF6E7] border-2 border-[#E7B64C] rounded-xl px-3 py-1.5 text-center shadow-md">
              <div className="font-display font-bold text-xs sm:text-sm leading-tight">
                {hud.proximity.label}
              </div>
              {hud.proximity.sublabel && (
                <div className="font-mono-num text-[11px] text-[#F3D27A]">
                  {hud.proximity.sublabel}
                </div>
              )}
            </div>
          )}

          {hud.carrying.length > 0 && (
            <div className="pointer-events-auto flex items-center gap-2 bg-[#FDF6E7]/95 border border-[#1F5E34] rounded-xl px-2.5 py-1 text-[#19281D] shadow-sm">
              <span className="text-xs font-bold font-mono-num">
                Brazos {hud.carrying.length}/{hud.maxCarry}
              </span>
              <span className="text-xs text-[#445E4A] truncate max-w-[110px]">
                {PRODUCE_MAP[hud.carrying[hud.carrying.length - 1]].shortName}
              </span>
              <button
                type="button"
                tabIndex={-1}
                aria-label="Devolver verduras a bodega"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onClearCarrying();
                }}
                className="p-1 rounded-lg bg-[#EFE4CC] hover:bg-[#E3D3B3] text-[#8F281C] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {/* Bottom-Right: Thumb-Friendly Action, Run & Camera Buttons */}
        <div className="pointer-events-auto flex items-end gap-2">
          <div className="flex flex-col gap-2 items-center">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Cambiar ángulo de cámara"
              onClick={(e) => {
                e.currentTarget.blur();
                onCycleCamera();
              }}
              className="w-11 h-11 rounded-full bg-[#1B3A24]/88 hover:bg-[#275234] active:scale-95 text-[#FDF6E7] border-2 border-[#FDF6E7]/50 flex items-center justify-center shadow-md cursor-pointer"
            >
              <Camera className="w-5 h-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Correr"
              onPointerDown={(e) => {
                e.stopPropagation();
                setSprintActive(true);
                onSprintChange(true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                setSprintActive(false);
                onSprintChange(false);
              }}
              onPointerLeave={() => {
                if (sprintActive) {
                  setSprintActive(false);
                  onSprintChange(false);
                }
              }}
              onPointerCancel={() => {
                setSprintActive(false);
                onSprintChange(false);
              }}
              className={`w-14 h-14 rounded-full border-2 flex flex-col items-center justify-center shadow-md font-display font-bold text-[10px] transition-transform cursor-pointer touch-none ${
                sprintActive
                  ? 'bg-[#E59824] border-[#FDF6E7] text-[#19281D] scale-95'
                  : 'bg-[#1B3A24]/88 border-[#E7B64C] text-[#FDF6E7]'
              }`}
            >
              <Zap className="w-5 h-5" aria-hidden="true" />
              <span>Correr</span>
            </button>
          </div>

          <button
            type="button"
            tabIndex={-1}
            aria-label={hud.proximity.label || 'Acción'}
            onClick={(e) => {
              e.currentTarget.blur();
              onPrimaryAction();
            }}
            className={`w-20 h-20 sm:w-22 sm:h-22 rounded-full border-[3px] flex flex-col items-center justify-center shadow-xl active:scale-95 transition-transform cursor-pointer ${
              hud.proximity.type === 'checkout'
                ? 'bg-[#2C8E42] border-[#FDF6E7] text-[#FDF6E7]'
                : hud.proximity.type === 'buy_stock'
                  ? 'bg-[#E08A1E] border-[#FDF6E7] text-[#19281D]'
                  : 'bg-[#D94832] border-[#FDF6E7] text-[#FDF6E7]'
            }`}
          >
            <Hand className="w-7 h-7" aria-hidden="true" />
            <span className="font-display font-bold text-xs mt-0.5 leading-none">
              {hud.proximity.type === 'checkout'
                ? 'Cobrar'
                : hud.proximity.type === 'buy_stock'
                  ? 'Comprar'
                  : hud.proximity.type === 'restock_display'
                    ? 'Reponer'
                    : hud.proximity.type === 'pickup_crate'
                      ? 'Recoger'
                      : 'Acción'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
