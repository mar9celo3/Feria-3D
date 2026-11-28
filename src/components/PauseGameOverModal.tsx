import React from 'react';
import { Home, Play, RotateCcw, Settings } from 'lucide-react';
import { DIFFICULTIES } from '../game/config';
import { formatCLP } from '../game/rules';
import type { HudSnapshot } from '../game/types';

interface PauseGameOverModalProps {
  mode: 'paused' | 'gameover';
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onReturnToTitle: () => void;
}

export const PauseGameOverModal: React.FC<PauseGameOverModalProps> = ({
  mode,
  hud,
  onResume,
  onRestart,
  onOpenSettings,
  onReturnToTitle,
}) => {
  const isPause = mode === 'paused';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isPause ? 'Juego en pausa' : 'Fin de la jornada'}
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-4 safe-area-inset"
    >
      <div className="w-full max-w-sm bg-[#FDF6E7] border-2 border-[#1F5E34] rounded-2xl p-5 shadow-2xl text-[#19281D]">
        <h2 className="font-display font-bold text-2xl text-center text-[#1F5E34]">
          {isPause ? 'Feria en Pausa' : '¡Jornada Terminada!'}
        </h2>
        <p className="mt-1 text-center text-xs text-[#4C6251]">
          {isPause
            ? `Puesto Las Lilis · Modo ${DIFFICULTIES[hud.difficulty].subtitle}`
            : hud.gameOverReason === 'bankrupt'
              ? 'Te quedaste sin mercadería ni fondos para reponer en modo Difícil.'
              : 'Se marcharon demasiados caseros impacientes en modo Difícil.'}
        </p>

        {/* Run Metrics */}
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="p-2.5 rounded-xl bg-[#F3E9D4]">
            <div className="text-[10px] font-bold uppercase text-[#566C5C]">Nivel</div>
            <div className="font-mono-num font-bold text-lg text-[#19281D]">{hud.level}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-[#F3E9D4]">
            <div className="text-[10px] font-bold uppercase text-[#566C5C]">Ventas</div>
            <div className="font-mono-num font-bold text-lg text-[#19281D]">{hud.salesCount}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-[#F3E9D4]">
            <div className="text-[10px] font-bold uppercase text-[#566C5C]">Recaudado</div>
            <div className="font-mono-num font-bold text-sm text-[#1F5E34] mt-1">
              {formatCLP(hud.totalEarned)}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2">
          {isPause ? (
            <button
              type="button"
              onClick={onResume}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-[#1F5E34] hover:bg-[#174A28] text-[#FDF6E7] font-display font-bold text-base cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" aria-hidden="true" />
              <span>Reanudar</span>
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-[#D94832] hover:bg-[#B83824] text-white font-display font-bold text-base cursor-pointer"
            >
              <RotateCcw className="w-5 h-5" aria-hidden="true" />
              <span>Intentar de Nuevo</span>
            </button>
          )}

          {isPause && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#EFE4CC] hover:bg-[#E4D6B8] text-[#1D3022] font-semibold text-sm cursor-pointer"
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
              <span>Configuración</span>
            </button>
          )}

          <button
            type="button"
            onClick={onReturnToTitle}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#EFE4CC] hover:bg-[#E4D6B8] text-[#1D3022] font-semibold text-sm cursor-pointer"
          >
            <Home className="w-4 h-4" aria-hidden="true" />
            <span>Menú Principal</span>
          </button>
        </div>
      </div>
    </div>
  );
};
