import React, { useState } from 'react';
import {
  ArrowUpCircle,
  Lock,
  PackagePlus,
  Sparkles,
  Store,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { PRODUCE_LIST, UPGRADE_COSTS, WORKER_CONFIGS } from '../game/config';
import {
  formatCLP,
  getDisplayMaxCapacity,
  getMaxCarryCapacity,
  getRetailItemPrice,
  getUpgradeCost,
  getWholesalePackCost,
  getWorkerActionCost,
} from '../game/rules';
import type { HudSnapshot, ProduceId, WorkerTypeId } from '../game/types';

interface UpgradesModalProps {
  hud: HudSnapshot;
  onClose: () => void;
  onBuyStock: (id: ProduceId, qty: number) => void;
  onUnlockProduce: (id: ProduceId) => void;
  onBuyUpgrade: (
    kind: 'carryCapacity' | 'moveSpeed' | 'restockSpeed' | 'displayCapacity' | 'stallExpansion' | 'decor',
  ) => void;
  onHireOrUpgradeWorker: (id: WorkerTypeId) => void;
}

type TabId = 'productos' | 'mejoras' | 'trabajadores';

export const UpgradesModal: React.FC<UpgradesModalProps> = ({
  hud,
  onClose,
  onBuyStock,
  onUnlockProduce,
  onBuyUpgrade,
  onHireOrUpgradeWorker,
}) => {
  const [tab, setTab] = useState<TabId>('productos');
  const unlockedSet = new Set(hud.unlockedProduce);

  const upgradeCards: Array<{
    kind: 'carryCapacity' | 'moveSpeed' | 'restockSpeed' | 'displayCapacity' | 'stallExpansion' | 'decor';
    title: string;
    desc: string;
    level: number;
    maxLevel: number;
    stat: string;
  }> = [
    {
      kind: 'carryCapacity',
      title: 'Capacidad de Carga',
      desc: 'Lleva más verduras al mismo tiempo en tus brazos.',
      level: hud.upgrades.carryCapacityLevel,
      maxLevel: UPGRADE_COSTS.carryCapacity.length,
      stat: `${getMaxCarryCapacity(hud.upgrades)} unidades`,
    },
    {
      kind: 'moveSpeed',
      title: 'Zapatillas de Feria',
      desc: 'Muévete más rápido entre la bodega, los mesones y la caja.',
      level: hud.upgrades.moveSpeedLevel,
      maxLevel: UPGRADE_COSTS.moveSpeed.length,
      stat: `Nivel ${hud.upgrades.moveSpeedLevel + 1}`,
    },
    {
      kind: 'restockSpeed',
      title: 'Manos Rápidas',
      desc: 'Acelera la reposición de verduras y el cobro en caja.',
      level: hud.upgrades.restockSpeedLevel,
      maxLevel: UPGRADE_COSTS.restockSpeed.length,
      stat: `Nivel ${hud.upgrades.restockSpeedLevel + 1}`,
    },
    {
      kind: 'displayCapacity',
      title: 'Exhibidores Amplios',
      desc: 'Aumenta la cantidad de verduras que caben en cada mesón.',
      level: hud.upgrades.displayCapacityLevel,
      maxLevel: UPGRADE_COSTS.displayCapacity.length,
      stat: `${getDisplayMaxCapacity(hud.upgrades)} máx.`,
    },
    {
      kind: 'stallExpansion',
      title: 'Expansión del Puesto',
      desc:
        hud.upgrades.stallTier === 1
          ? 'Construye el Ala Izquierda para desbloquear Apio, Ajo, Champiñones y Brócoli.'
          : hud.upgrades.stallTier === 2
            ? 'Construye el Ala Derecha para sumar Coliflor, Zapallo Italiano y Cilantro.'
            : '¡Puesto Las Lilis expandido al máximo en Valparaíso!',
      level: hud.upgrades.stallTier - 1,
      maxLevel: UPGRADE_COSTS.stallExpansion.length,
      stat: `Tamaño ${hud.upgrades.stallTier}/3`,
    },
    {
      kind: 'decor',
      title: 'Decoración Porteña',
      desc: 'Instala guirnaldas, pizarras de oferta y maceteros (+8% ganancia por nivel).',
      level: hud.upgrades.decorLevel,
      maxLevel: UPGRADE_COSTS.decor.length,
      stat: `+${hud.upgrades.decorLevel * 8}% ventas`,
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Gestión y mejoras de Las Lilis"
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-2.5 sm:p-5 safe-area-inset"
    >
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col bg-[#FDF6E7] border-2 border-[#1F5E34] rounded-2xl shadow-2xl overflow-hidden text-[#19281D]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#1F5E34] text-[#FDF6E7]">
          <div>
            <h2 className="font-display font-bold text-lg sm:text-xl leading-tight">
              Administración Las Lilis
            </h2>
            <div className="font-mono-num text-xs text-[#F3D27A] font-semibold">
              Disponible: {formatCLP(hud.money)} · Puesto Nivel {hud.upgrades.stallTier}/3
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel de mejoras"
            className="w-9 h-9 rounded-xl bg-[#FDF6E7]/15 hover:bg-[#FDF6E7]/25 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Interactive Tabs */}
        <div className="grid grid-cols-3 gap-1.5 p-2 bg-[#EFE4CC] border-b border-[#1F5E34]/15">
          {(
            [
              { id: 'productos', label: `Verduras (${hud.unlockedProduce.length}/19)`, icon: PackagePlus },
              { id: 'mejoras', label: 'Puesto y Mejoras', icon: Store },
              { id: 'trabajadores', label: 'Trabajadores', icon: Users },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl font-display font-bold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#1F5E34] text-[#FDF6E7] shadow-sm'
                    : 'bg-[#FDF6E7]/70 text-[#2E4334] hover:bg-[#FDF6E7]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto feria-scroll p-3 sm:p-4">
          {tab === 'productos' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {PRODUCE_LIST.map((prod) => {
                const isUnlocked = unlockedSet.has(prod.id);
                const needsExpansion = prod.requiredTier > hud.upgrades.stallTier;
                const packCost = getWholesalePackCost(prod.id, 10, hud.difficulty);
                const sellPrice = getRetailItemPrice(prod.id, hud.difficulty, hud.upgrades.decorLevel);
                const dStock = hud.displayStock[prod.id] || 0;
                const sStock = hud.storageStock[prod.id] || 0;

                return (
                  <div
                    key={prod.id}
                    className={`flex items-center justify-between gap-2.5 p-3 rounded-xl border ${
                      isUnlocked
                        ? 'bg-[#FFFDF7] border-[#1F5E34]/20'
                        : 'bg-[#F3E9D4] border-[#1F5E34]/12'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-9 h-9 rounded-xl shrink-0 border-2 border-[#19281D]/20 shadow-inner"
                        style={{ backgroundColor: prod.color }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="font-display font-bold text-sm text-[#19281D] truncate">
                          {prod.name}
                        </div>
                        {isUnlocked ? (
                          <div className="text-[11px] text-[#435D4A] font-mono-num">
                            Mesón {dStock}/{hud.displayMaxCapacity} · Bodega {sStock}
                          </div>
                        ) : (
                          <div className="text-[11px] text-[#6B573A]">
                            Venta: {formatCLP(sellPrice)} c/u
                            {needsExpansion ? ` · Req. Puesto Nv.${prod.requiredTier}` : ''}
                          </div>
                        )}
                        {isUnlocked && (
                          <div className="text-[10px] text-[#1F5E34] font-semibold font-mono-num">
                            Venta {formatCLP(sellPrice)} c/u
                          </div>
                        )}
                      </div>
                    </div>

                    {isUnlocked ? (
                      <button
                        type="button"
                        disabled={hud.money < packCost}
                        onClick={() => onBuyStock(prod.id, 10)}
                        className={`shrink-0 px-2.5 py-2 rounded-xl font-bold text-xs font-mono-num transition-colors cursor-pointer ${
                          hud.money >= packCost
                            ? 'bg-[#1F5E34] hover:bg-[#194E2B] text-[#FDF6E7]'
                            : 'bg-[#DFD5BE] text-[#7D7565] cursor-not-allowed'
                        }`}
                      >
                        +10 · {formatCLP(packCost)}
                      </button>
                    ) : needsExpansion ? (
                      <div className="shrink-0 flex items-center gap-1 px-2.5 py-2 rounded-xl bg-[#E5DAC2] text-[#6B5B44] text-xs font-semibold">
                        <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Nv.{prod.requiredTier}</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={hud.money < prod.unlockCost}
                        onClick={() => onUnlockProduce(prod.id)}
                        className={`shrink-0 px-2.5 py-2 rounded-xl font-bold text-xs font-mono-num transition-colors cursor-pointer ${
                          hud.money >= prod.unlockCost
                            ? 'bg-[#D94832] hover:bg-[#BA3925] text-white'
                            : 'bg-[#DFD5BE] text-[#7D7565] cursor-not-allowed'
                        }`}
                      >
                        Abrir {formatCLP(prod.unlockCost)}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'mejoras' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {upgradeCards.map((u) => {
                const cost = getUpgradeCost(u.kind, u.level);
                const maxed = cost === null;
                const canAfford = cost !== null && hud.money >= cost;
                return (
                  <div
                    key={u.kind}
                    className="flex flex-col justify-between p-3.5 rounded-xl bg-[#FFFDF7] border border-[#1F5E34]/20"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display font-bold text-sm text-[#19281D]">
                          {u.title}
                        </h3>
                        <span className="font-mono-num text-xs font-bold text-[#1F5E34]">
                          {u.stat}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#465E4D] leading-snug">{u.desc}</p>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono-num text-[#687A6D]">
                        Mejora {u.level}/{u.maxLevel}
                      </span>
                      {maxed ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#1F5E34]">
                          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                          Máximo
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => onBuyUpgrade(u.kind)}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold text-xs font-mono-num transition-colors cursor-pointer ${
                            canAfford
                              ? 'bg-[#1F5E34] hover:bg-[#184B29] text-[#FDF6E7]'
                              : 'bg-[#DFD5BE] text-[#7D7565] cursor-not-allowed'
                          }`}
                        >
                          <ArrowUpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{formatCLP(cost)}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'trabajadores' && (
            <div className="flex flex-col gap-3">
              {(['reponedor', 'cajero', 'bodeguero'] as WorkerTypeId[]).map((wId) => {
                const cfg = WORKER_CONFIGS[wId];
                const st = hud.workers[wId];
                const cost = getWorkerActionCost(wId, st.hired, st.level);
                const maxed = st.hired && cost === null;
                const canAfford = cost !== null && hud.money >= cost;

                return (
                  <div
                    key={wId}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-[#FFFDF7] border border-[#1F5E34]/20"
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className="w-11 h-11 rounded-xl shrink-0 flex items-center justify-center text-white font-display font-bold shadow-sm"
                        style={{ backgroundColor: `#${cfg.vestColor.toString(16).padStart(6, '0')}` }}
                      >
                        <UserCheck className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-display font-bold text-base text-[#19281D]">
                            {cfg.name}
                          </h3>
                          {st.hired && (
                            <span className="text-xs font-mono-num font-bold text-[#1F5E34]">
                              · Nivel {st.level}/{cfg.maxLevel}
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-semibold text-[#B8472A]">{cfg.role}</div>
                        <p className="text-xs text-[#465E4D] mt-0.5 leading-snug">
                          {cfg.description}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 flex justify-end">
                      {maxed ? (
                        <span className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#E6F5E7] text-[#1F5E34] text-xs font-bold">
                          <Sparkles className="w-4 h-4" aria-hidden="true" />
                          Nivel Máximo
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => onHireOrUpgradeWorker(wId)}
                          className={`px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm font-mono-num transition-colors cursor-pointer whitespace-nowrap ${
                            canAfford
                              ? st.hired
                                ? 'bg-[#1F5E34] hover:bg-[#174A28] text-[#FDF6E7]'
                                : 'bg-[#D94832] hover:bg-[#B83724] text-white'
                              : 'bg-[#DFD5BE] text-[#7D7565] cursor-not-allowed'
                          }`}
                        >
                          {st.hired ? `Mejorar · ${formatCLP(cost!)}` : `Contratar · ${formatCLP(cost!)}`}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
