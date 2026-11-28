import React, { useState } from 'react';
import { Play, RotateCcw, Settings, ShieldAlert, Sparkles, Flame, Leaf } from 'lucide-react';
import { ASSET_PATHS, DIFFICULTIES } from '../game/config';
import { formatCLP } from '../game/rules';
import type { CharacterId, DifficultyId } from '../game/types';

interface SavedSummary {
  difficulty: DifficultyId;
  level: number;
  money: number;
  character: CharacterId;
}

interface TitleScreenProps {
  savedSummary: SavedSummary | null;
  selectedDifficulty: DifficultyId;
  selectedCharacter: CharacterId;
  onSelectDifficulty: (d: DifficultyId) => void;
  onSelectCharacter: (c: CharacterId) => void;
  onStartNewGame: () => void;
  onContinueGame: () => void;
  onOpenSettings: () => void;
}

const DIFF_ORDER: DifficultyId[] = ['facil', 'normal', 'dificil'];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  savedSummary,
  selectedDifficulty,
  selectedCharacter,
  onSelectDifficulty,
  onSelectCharacter,
  onStartNewGame,
  onContinueGame,
  onOpenSettings,
}) => {
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);

  const handleNewGameClick = () => {
    if (savedSummary) {
      setConfirmOverwrite(true);
    } else {
      onStartNewGame();
    }
  };

  const activeDiff = DIFFICULTIES[selectedDifficulty];

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between safe-area-inset p-3 sm:p-6 overflow-y-auto">
      {/* Main Content Split: Panel on Left, Sunny 3D Feria Vista on Right */}
      <div className="my-auto w-full max-w-6xl mx-auto flex flex-col lg:flex-row items-center lg:items-stretch justify-between gap-4">
        <div className="pointer-events-auto w-full max-w-[464px] bg-[#FDF6E7]/96 snes-panel rounded-lg p-4 sm:p-5 text-[#19281D]">
          {/* Brand Lockup with User's Las Lilis Logo */}
          <div className="flex items-center gap-3.5 pb-3.5 border-b-2 border-[#1F5E34]/20">
            <div className="w-16 h-16 sm:w-20 sm:h-20 shrink-0 rounded-md overflow-hidden border-[3px] border-[#16241B] bg-[#FDF6E7] shadow-[0_3px_0_#16241B]">
              <img
                src={ASSET_PATHS.logo}
                alt="Logo Puesto de Verduras Las Lilis"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <h1 className="font-pixel text-2xl sm:text-3xl font-bold tracking-tight text-[#1F5E34] leading-none drop-shadow-[0_2px_0_#E5D7B8]">
                LAS LILIS
              </h1>
              <p className="font-pixel text-[11px] sm:text-xs font-bold text-[#B8472A] mt-1.5">
                Mini Feria · Valparaíso
              </p>
              <p className="text-xs text-[#425948] mt-0.5 font-medium">
                ¡La feria más entretenida de Valparaíso!
              </p>
            </div>
          </div>

          {/* Character Selector (Attached Artworks) */}
          <div className="mt-3.5">
            <span className="block text-xs font-bold text-[#35523D] mb-2">
              Elige tu feriante
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { id: 'lili', name: 'Lili', role: 'Dueña del puesto', img: ASSET_PATHS.lili },
                  { id: 'marcelo', name: 'Marcelo', role: 'Maestro feriante', img: ASSET_PATHS.marcelo },
                ] as const
              ).map((ch) => {
                const active = selectedCharacter === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onSelectCharacter(ch.id)}
                    className={`flex items-center gap-2.5 p-2 rounded-xl border-2 text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#E9F5E8] border-[#1F5E34] shadow-sm'
                        : 'bg-[#F6EEDB] border-[#1F5E34]/15 hover:border-[#1F5E34]/45'
                    }`}
                  >
                    <img
                      src={ch.img}
                      alt={ch.name}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-lg object-cover object-top bg-[#FDF6E7] border border-[#1F5E34]/20 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="font-display font-bold text-sm text-[#19281D] truncate">
                        {ch.name}
                      </div>
                      <div className="text-[11px] text-[#4A6351] truncate">{ch.role}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Difficulty Selector */}
          <div className="mt-3.5">
            <span className="block text-xs font-bold text-[#35523D] mb-2">
              Dificultad de la partida
            </span>
            <div className="grid grid-cols-3 gap-2">
              {DIFF_ORDER.map((diffId) => {
                const d = DIFFICULTIES[diffId];
                const active = selectedDifficulty === diffId;
                const Icon = diffId === 'facil' ? Leaf : diffId === 'normal' ? Sparkles : Flame;
                return (
                  <button
                    key={diffId}
                    type="button"
                    onClick={() => onSelectDifficulty(diffId)}
                    className={`flex flex-col items-center justify-center py-2 px-2 rounded-xl border-2 transition-colors cursor-pointer ${
                      active
                        ? diffId === 'dificil'
                          ? 'bg-[#FCE8E4] border-[#C93B2B] text-[#8F2115]'
                          : diffId === 'facil'
                            ? 'bg-[#E6F5E7] border-[#267339] text-[#184F27]'
                            : 'bg-[#FDF1D6] border-[#D18317] text-[#7D4B06]'
                        : 'bg-[#F6EEDB] border-[#1F5E34]/15 text-[#344A3A] hover:border-[#1F5E34]/40'
                    }`}
                  >
                    <Icon className="w-4 h-4 mb-0.5" aria-hidden="true" />
                    <span className="font-display font-bold text-sm leading-tight whitespace-nowrap">
                      {d.label}
                    </span>
                    <span className="text-[10px] font-medium opacity-80 truncate max-w-full">
                      {d.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="mt-2 px-3 py-2 rounded-xl bg-[#F4EAD4] text-xs text-[#2E4334] leading-snug">
              <div className="font-semibold text-[#19281D]">{activeDiff.subtitle}</div>
              <p className="mt-0.5">{activeDiff.description}</p>
              <div className="mt-1.5 flex items-center flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] text-[#455F4C] font-mono-num">
                <span>Inicio {formatCLP(activeDiff.startingMoney)}</span>
                <span aria-hidden="true">·</span>
                <span>Máx. {activeDiff.maxCustomers} caseros</span>
                <span aria-hidden="true">·</span>
                <span>Ganancia {Math.round(activeDiff.retailPriceMultiplier * 100)}%</span>
              </div>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="mt-4 flex flex-col gap-2">
            {savedSummary ? (
              <>
                <button
                  type="button"
                  data-start="true"
                  onClick={onContinueGame}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-md bg-[#1F6E3B] hover:bg-[#195C31] text-[#FDF6E7] font-pixel font-bold text-sm sm:text-base snes-btn cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-5 h-5 fill-current" aria-hidden="true" />
                  <span>Continuar Partida</span>
                </button>
                <div className="text-center text-[11px] text-[#465E4D] font-mono-num">
                  Nivel {savedSummary.level} · {formatCLP(savedSummary.money)} ·{' '}
                  {DIFFICULTIES[savedSummary.difficulty].label}
                </div>
                <div className="grid grid-cols-2 gap-2 mt-0.5">
                  <button
                    type="button"
                    onClick={handleNewGameClick}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-md bg-[#EFE4CC] hover:bg-[#E5D7B8] text-[#1D3022] font-bold text-xs sm:text-sm border-2 border-[#16241B] shadow-[0_3px_0_#16241B] active:translate-y-0.5 transition-all cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    <span>Nueva Partida</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-md bg-[#EFE4CC] hover:bg-[#E5D7B8] text-[#1D3022] font-bold text-xs sm:text-sm border-2 border-[#16241B] shadow-[0_3px_0_#16241B] active:translate-y-0.5 transition-all cursor-pointer whitespace-nowrap"
                  >
                    <Settings className="w-4 h-4" aria-hidden="true" />
                    <span>Configuración</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-start="true"
                  onClick={handleNewGameClick}
                  className="flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-md bg-[#1F6E3B] hover:bg-[#195C31] text-[#FDF6E7] font-pixel font-bold text-sm sm:text-base snes-btn cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-5 h-5 fill-current" aria-hidden="true" />
                  <span>Nueva Partida</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  aria-label="Configuración"
                  className="flex items-center justify-center p-3 rounded-md bg-[#EFE4CC] hover:bg-[#E5D7B8] text-[#1D3022] border-[3px] border-[#16241B] shadow-[0_4px_0_#16241B] active:translate-y-0.5 transition-all cursor-pointer"
                >
                  <Settings className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Clean Single-Line Control Hint */}
      <div className="mt-2 flex justify-center">
        <div className="px-4 py-1.5 rounded-md bg-[#16261C]/92 border-2 border-[#E7B64C] shadow-[0_3px_0_#0D1811] text-center text-[11px] sm:text-xs font-semibold text-[#FDF6E7] tracking-wide">
          WASD / Joystick Mover · Shift Correr · E / Espacio Acción · Arrastrar Mover Cámara · P Pausa
        </div>
      </div>

      {/* Overwrite Confirmation Modal */}
      {confirmOverwrite && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar nueva partida"
          className="fixed inset-0 z-40 pointer-events-auto flex items-center justify-center bg-black/55 p-4"
        >
          <div className="w-full max-w-sm bg-[#FDF6E7] border-2 border-[#C93B2B] rounded-2xl p-5 shadow-2xl text-[#19281D]">
            <div className="flex items-center gap-2.5 text-[#B83224]">
              <ShieldAlert className="w-6 h-6 shrink-0" aria-hidden="true" />
              <h2 className="font-display font-bold text-xl">¿Empezar de cero?</h2>
            </div>
            <p className="mt-2 text-sm text-[#394E3E]">
              Ya tienes una partida guardada en Nivel {savedSummary?.level} ({formatCLP(savedSummary?.money || 0)}).
              Si inicias una nueva partida en <strong>{activeDiff.label}</strong>, se sobrescribirá tu progreso anterior.
            </p>
            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmOverwrite(false)}
                className="flex-1 py-2.5 px-3 rounded-xl bg-[#EFE4CC] hover:bg-[#E4D6B8] font-semibold text-sm text-[#1D3022] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmOverwrite(false);
                  onStartNewGame();
                }}
                className="flex-1 py-2.5 px-3 rounded-xl bg-[#C93B2B] hover:bg-[#AE2E20] font-bold text-sm text-white cursor-pointer"
              >
                Sobrescribir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
