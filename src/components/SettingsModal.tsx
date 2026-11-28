import React from 'react';
import { Monitor, Music, Smartphone, Volume2, X } from 'lucide-react';
import type { GameSettings, GraphicsQuality } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onChange,
  onClose,
}) => {
  const update = (patch: Partial<GameSettings>) => {
    onChange({ ...settings, ...patch });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Configuración del juego"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4 safe-area-inset"
    >
      <div className="w-full max-w-md bg-[#FDF6E7] border-2 border-[#1F5E34] rounded-2xl shadow-2xl overflow-hidden text-[#19281D]">
        <div className="flex items-center justify-between px-4 py-3 bg-[#1F5E34] text-[#FDF6E7]">
          <h2 className="font-display font-bold text-lg">Configuración</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar configuración"
            className="w-8 h-8 rounded-lg bg-[#FDF6E7]/15 hover:bg-[#FDF6E7]/25 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-4">
          {/* Audio toggles */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Volume2 className="w-5 h-5 text-[#1F5E34]" aria-hidden="true" />
              <span className="font-semibold text-sm">Efectos de sonido</span>
            </div>
            <button
              type="button"
              onClick={() => update({ soundEnabled: !settings.soundEnabled })}
              className={`px-3.5 py-1.5 rounded-xl font-bold text-xs cursor-pointer transition-colors ${
                settings.soundEnabled
                  ? 'bg-[#1F5E34] text-[#FDF6E7]'
                  : 'bg-[#E5DAC2] text-[#5B5346]'
              }`}
            >
              {settings.soundEnabled ? 'Activado' : 'Desactivado'}
            </button>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Music className="w-5 h-5 text-[#1F5E34]" aria-hidden="true" />
              <span className="font-semibold text-sm">Música de feria</span>
            </div>
            <button
              type="button"
              onClick={() => update({ musicEnabled: !settings.musicEnabled })}
              className={`px-3.5 py-1.5 rounded-xl font-bold text-xs cursor-pointer transition-colors ${
                settings.musicEnabled
                  ? 'bg-[#1F5E34] text-[#FDF6E7]'
                  : 'bg-[#E5DAC2] text-[#5B5346]'
              }`}
            >
              {settings.musicEnabled ? 'Activada' : 'Desactivada'}
            </button>
          </div>

          {/* Volume Slider */}
          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-[#3B5241] mb-1.5">
              <label htmlFor="sfx-volume-slider">Volumen general</label>
              <span className="font-mono-num">{Math.round(settings.sfxVolume * 100)}%</span>
            </div>
            <input
              id="sfx-volume-slider"
              type="range"
              min={0}
              max={100}
              value={Math.round(settings.sfxVolume * 100)}
              onChange={(e) => update({ sfxVolume: Number(e.target.value) / 100 })}
              className="w-full accent-[#1F5E34] cursor-pointer"
            />
          </div>

          {/* Graphics Quality */}
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#3B5241] mb-2">
              <Monitor className="w-4 h-4 text-[#1F5E34]" aria-hidden="true" />
              <span>Calidad gráfica (rendimiento móvil)</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {(['auto', 'alta', 'media', 'baja'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => update({ graphicsQuality: q })}
                  className={`py-2 rounded-xl text-xs font-bold capitalize cursor-pointer transition-colors ${
                    settings.graphicsQuality === q
                      ? 'bg-[#1F5E34] text-[#FDF6E7]'
                      : 'bg-[#EFE4CC] text-[#2F4435] hover:bg-[#E4D5B7]'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Touch Controls Visibility */}
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#3B5241] mb-2">
              <Smartphone className="w-4 h-4 text-[#1F5E34]" aria-hidden="true" />
              <span>Controles táctiles en pantalla</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'auto', label: 'Visible' },
                  { id: 'always', label: 'Siempre' },
                  { id: 'hidden', label: 'Ocultar' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => update({ showTouchControls: opt.id })}
                  className={`py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                    settings.showTouchControls === opt.id
                      ? 'bg-[#1F5E34] text-[#FDF6E7]'
                      : 'bg-[#EFE4CC] text-[#2F4435] hover:bg-[#E4D5B7]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="mt-1 w-full py-2.5 rounded-xl bg-[#1F5E34] hover:bg-[#174A28] text-[#FDF6E7] font-display font-bold text-sm cursor-pointer"
          >
            Guardar y Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
