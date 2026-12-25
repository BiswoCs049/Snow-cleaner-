import { X, Check, Coins } from 'lucide-react';
import {
  HudSnapshot,
  PAINT_CATALOG,
  PaintId,
  UPGRADE_CATALOG,
  UpgradeKey,
} from '../game/types';

interface ShopModalProps {
  snapshot: HudSnapshot;
  onClose: () => void;
  onBuyUpgrade: (key: UpgradeKey) => void;
  onSelectPaint: (paintId: PaintId) => void;
}

export function ShopModal({
  snapshot,
  onClose,
  onBuyUpgrade,
  onSelectPaint,
}: ShopModalProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(18, 28, 38, 0.62)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-2xl border border-[#d6cbb7] bg-[#f7f1e5] text-[#1f2c38] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#dfd4c0] px-6 py-4">
          <div>
            <h2
              className="text-2xl font-bold tracking-tight text-[#1c2a36]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Mountain Garage
            </h2>
            <p className="text-xs text-[#5f6b75]">
              Day {snapshot.day} · Upgrades apply to your truck immediately
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5 font-mono text-base font-bold text-[#a35a08] tabular-nums">
              <Coins className="h-4 w-4 text-[#d48d1c]" />
              <span>{snapshot.coins.toLocaleString()}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#d6cbb7] bg-white text-[#24323f] transition-colors hover:bg-[#efe6d4]"
              aria-label="Close garage"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Upgrades Grid */}
        <div className="px-6 py-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {UPGRADE_CATALOG.map((u) => {
              const level = snapshot.upgrades[u.key];
              const isMax = level >= u.maxLevel;
              const nextCost = isMax ? 0 : u.costs[level];
              const canAfford = !isMax && snapshot.coins >= nextCost;

              return (
                <div
                  key={u.key}
                  className="flex flex-col justify-between rounded-xl border border-[#dfd4c0] bg-[#fcf9f3] p-4"
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#1c2a36]">{u.name}</h3>
                      <span className="font-mono text-xs text-[#64707a] tabular-nums">
                        {u.tierLabels[level]} · {level}/{u.maxLevel}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#5c6873]">
                      {u.description}
                    </p>

                    {/* Clean tier bars */}
                    <div className="mt-3 flex gap-1.5">
                      {[0, 1, 2].map((idx) => (
                        <div
                          key={idx}
                          className="h-1.5 flex-1 rounded-sm transition-colors"
                          style={{
                            backgroundColor: idx < level ? '#2a6f59' : '#e3d9c6',
                          }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-[#ebe3d3] pt-3">
                    <span className="font-mono text-xs font-medium text-[#3b4b58] tabular-nums">
                      {isMax
                        ? u.effectSummary[level]
                        : `${u.effectSummary[level]} → ${u.effectSummary[level + 1]}`}
                    </span>
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => onBuyUpgrade(u.key)}
                      className={`whitespace-nowrap shrink-0 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
                        isMax
                          ? 'bg-[#e5dfd2] text-[#6d767d] cursor-default'
                          : canAfford
                            ? 'bg-[#c94a24] text-white hover:bg-[#b23d1b]'
                            : 'bg-[#e5dfd2] text-[#838b91] cursor-not-allowed'
                      }`}
                    >
                      {isMax ? 'Maxed' : `${nextCost} coins`}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Paint Liveries */}
          <div className="mt-5 border-t border-[#dfd4c0] pt-4">
            <div className="mb-3 flex items-baseline justify-between">
              <h3 className="text-sm font-bold text-[#1c2a36]">Truck Paint</h3>
              <span className="text-xs text-[#64707a]">Pick a finish for your rig</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {PAINT_CATALOG.map((paint) => {
                const owned = snapshot.ownedPaints.includes(paint.id);
                const active = snapshot.activePaint === paint.id;
                const canAfford = snapshot.coins >= paint.cost;

                return (
                  <button
                    key={paint.id}
                    type="button"
                    disabled={!owned && !canAfford}
                    onClick={() => onSelectPaint(paint.id)}
                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                      active
                        ? 'border-[#1f2c38] bg-[#efe7d6]'
                        : owned || canAfford
                          ? 'border-[#dfd4c0] bg-[#fcf9f3] hover:bg-[#f2ebdc]'
                          : 'border-[#e6ddd0] bg-[#f4eee2] opacity-60 cursor-not-allowed'
                    }`}
                  >
                    <span
                      className="h-6 w-6 shrink-0 rounded-md border border-black/15"
                      style={{
                        background: `linear-gradient(135deg, ${paint.hex} 62%, ${paint.accentHex} 62%)`,
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-bold text-[#1f2c38]">
                        {paint.name}
                      </div>
                      <div className="flex items-center gap-1 font-mono text-[11px] text-[#5e6a74] tabular-nums">
                        {active ? (
                          <>
                            <Check className="h-3 w-3 text-[#2a6f59]" />
                            <span>Equipped</span>
                          </>
                        ) : owned ? (
                          <span>Equip</span>
                        ) : (
                          <span>{paint.cost} coins</span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-[#dfd4c0] px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#24323f] px-5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#1a2631] whitespace-nowrap shrink-0"
          >
            Back to Town
          </button>
        </div>
      </div>
    </div>
  );
}
