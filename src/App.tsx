import { useEffect, useRef, useState } from 'react';
import {
  Coins,
  Volume2,
  VolumeX,
  Wrench,
  Pause,
  Play,
  RotateCcw,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Gamepad2,
} from 'lucide-react';
import { PinehollowEngine, TouchControlKey } from './game/engine';
import { HudSnapshot, PaintId, UpgradeKey } from './game/types';
import { ShopModal } from './components/ShopModal';

function formatTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PinehollowEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [showTouch, setShowTouch] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0
    );
  });

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    try {
      const engine = new PinehollowEngine(el, (snap) => {
        setHud(snap);
      });
      engineRef.current = engine;
      setWebglError(null);
      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'Unable to start 3D WebGL renderer.');
      return undefined;
    }
  }, []);

  const handleStart = () => engineRef.current?.startShift(hud?.day ?? 1);
  const handleNextDay = () => engineRef.current?.startShift((hud?.day ?? 1) + 1);
  const handleRetry = () => engineRef.current?.restartShift();
  const handleResume = () => engineRef.current?.resume();
  const handlePause = () => engineRef.current?.setPhase('paused');
  const handleToggleMute = () => engineRef.current?.toggleMute();
  const handleOpenShop = () => engineRef.current?.setShopOpen(true);
  const handleCloseShop = () => engineRef.current?.setShopOpen(false);
  const handleBuyUpgrade = (k: UpgradeKey) => engineRef.current?.buyUpgrade(k);
  const handleSelectPaint = (p: PaintId) => engineRef.current?.selectOrBuyPaint(p);
  const handleReturnTitle = () => engineRef.current?.returnToTitle();
  const handleHorn = () => engineRef.current?.honkHorn();

  const bindTouch = (key: TouchControlKey) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      engineRef.current?.setTouchControl(key, true);
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      engineRef.current?.setTouchControl(key, false);
    },
    onPointerCancel: () => engineRef.current?.setTouchControl(key, false),
    onPointerLeave: () => engineRef.current?.setTouchControl(key, false),
  });

  const affordableUpgrade =
    hud !== null &&
    hud.phase === 'playing' &&
    ((hud.upgrades.blade < 3 && hud.coins >= [120, 280, 520][hud.upgrades.blade]) ||
      (hud.upgrades.engine < 3 && hud.coins >= [100, 240, 460][hud.upgrades.engine]) ||
      (hud.upgrades.tires < 3 && hud.coins >= [90, 220, 420][hud.upgrades.tires]) ||
      (hud.upgrades.salt < 3 && hud.coins >= [150, 320, 580][hud.upgrades.salt]) ||
      (hud.upgrades.turbo < 3 && hud.coins >= [140, 300, 540][hud.upgrades.turbo]));

  if (webglError) {
    return (
      <div className="flex h-dvh w-screen items-center justify-center bg-[#1e2d3b] p-6 text-center text-[#f7f1e5]">
        <div className="max-w-sm rounded-2xl border border-white/15 bg-[#263848] p-6 shadow-xl">
          <h1
            className="text-2xl font-bold"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Pinehollow Plow
          </h1>
          <p className="mt-2 text-sm text-[#cbd6e0]">
            3D graphics could not initialize on this browser ({webglError}). Try enabling hardware acceleration or opening in Chrome / Safari.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[#d2e3f2]">
      {/* Isolated WebGL canvas host so React HUD updates never disturb the 3D scene */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full touch-none" />

      {/* TITLE SCREEN OVERLAY */}
      {hud && hud.phase === 'title' && (
        <div
          className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-6 sm:p-12"
          style={{
            background:
              'linear-gradient(180deg, rgba(22,38,54,0.44) 0%, rgba(22,38,54,0.0) 42%, rgba(22,38,54,0.56) 100%)',
          }}
        >
          {/* Bespoke inline SVG crest lockup */}
          <div className="max-w-lg">
            <svg
              viewBox="0 0 380 108"
              className="w-64 sm:w-96 drop-shadow-[0_4px_16px_rgba(12,24,38,0.45)]"
              role="img"
              aria-label="Pinehollow Plow"
            >
              <g transform="translate(0, 6)">
                <path
                  d="M28 66 L52 22 L76 66 Z"
                  fill="#eef5fc"
                  stroke="#1f2f3d"
                  strokeWidth="3"
                  strokeLinejoin="round"
                />
                <path
                  d="M44 36 L52 22 L60 36 L55 39 L52 34 L49 39 Z"
                  fill="#d94e28"
                />
                <path
                  d="M12 68 L62 68 L74 52 L82 60 L66 76 L12 76 Z"
                  fill="#f2b82e"
                  stroke="#1f2f3d"
                  strokeWidth="3"
                  strokeLinejoin="round"
                />
                <text
                  x="96"
                  y="49"
                  fill="#fff9ef"
                  fontFamily="Fraunces, Georgia, serif"
                  fontSize="38"
                  fontWeight="700"
                  letterSpacing="-0.5"
                >
                  Pinehollow
                </text>
                <text
                  x="98"
                  y="78"
                  fill="#f6c75a"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                  fontSize="20"
                  fontWeight="700"
                  letterSpacing="5.5"
                >
                  PLOW
                </text>
              </g>
            </svg>
            <p className="mt-2 max-w-sm text-sm font-medium text-[#f5f0e6] drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]">
              Clear snowy alpine streets, chain slick drift combos around the town fountain, and upgrade your rig at the garage.
            </p>
          </div>

          {/* Bottom-left Start CTA + single clean control hint line */}
          <div className="pointer-events-auto flex flex-col items-start gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleStart}
                className="flex items-center gap-2.5 rounded-xl bg-[#d94e28] px-7 py-3.5 text-base font-bold text-white shadow-[0_8px_24px_rgba(24,18,12,0.35)] transition-transform duration-150 hover:scale-[1.03] hover:bg-[#c2421e] active:scale-[0.98] whitespace-nowrap shrink-0"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Start Day {hud.day}</span>
              </button>
              <button
                type="button"
                onClick={handleToggleMute}
                className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/25 text-white transition-colors hover:bg-white/15"
                style={{ backgroundColor: 'rgba(20, 32, 44, 0.58)' }}
                aria-label={hud.muted ? 'Unmute sound' : 'Mute sound'}
              >
                {hud.muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
              </button>
            </div>
            <div className="text-xs font-medium tracking-wide text-[#f2ece0] drop-shadow-[0_1px_4px_rgba(0,0,0,0.6)]">
              WASD / Arrows Drive · Space Drift · Shift Turbo · B Garage · H Horn
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE PLAYING HUD (minimal perimeter clusters, responsive on phones & desktop) */}
      {hud && hud.phase !== 'title' && (
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-2.5 sm:p-5">
          {/* Top row */}
          <div className="flex flex-wrap items-start justify-between gap-2 sm:gap-4">
            {/* Top-left: Shift progress & timer */}
            <div
              className="rounded-xl border border-white/20 px-3 py-2 sm:px-4 sm:py-2.5 text-[#f7f3eb] shadow-lg"
              style={{ backgroundColor: 'rgba(22, 34, 46, 0.84)' }}
            >
              <div className="flex items-baseline gap-2 sm:gap-3">
                <span className="font-mono text-[11px] sm:text-xs font-semibold tracking-wider text-[#f2c65e]">
                  D{hud.day}
                </span>
                <span className="font-mono text-base sm:text-lg font-bold tabular-nums">
                  {Math.round(hud.clearedPct)}%
                </span>
                <span className="text-[11px] sm:text-xs text-[#c7d2dc] tabular-nums">
                  / {hud.targetPct}%
                </span>
                <span className="font-mono text-xs sm:text-sm font-bold text-white tabular-nums">
                  {formatTime(hud.timeLeft)}
                </span>
              </div>
              <div className="relative mt-1.5 h-1.5 sm:h-2 w-36 sm:w-56 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full transition-all duration-150"
                  style={{
                    width: `${Math.min(100, (hud.clearedPct / hud.targetPct) * 100)}%`,
                    backgroundColor: hud.clearedPct >= hud.targetPct ? '#4fd196' : '#f2b82e',
                  }}
                />
              </div>
            </div>

            {/* Top-right: Coins, Score, Garage, Touch Toggle, Mute, Pause */}
            <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
              <div
                className="flex items-center gap-2 rounded-xl border border-white/20 px-2.5 py-2 sm:px-3.5 text-[#f7f3eb] shadow-lg"
                style={{ backgroundColor: 'rgba(22, 34, 46, 0.84)' }}
              >
                <div className="flex items-center gap-1 font-mono text-xs sm:text-sm font-bold text-[#ffd166] tabular-nums">
                  <Coins className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  <span>{hud.coins.toLocaleString()}</span>
                </div>
                <span className="hidden md:inline text-white/25" aria-hidden="true">
                  ·
                </span>
                <div className="hidden md:block font-mono text-sm font-bold tabular-nums">
                  {hud.score.toLocaleString()}
                </div>
              </div>

              <button
                type="button"
                onClick={handleOpenShop}
                className="flex h-9 sm:h-10 items-center gap-1.5 rounded-xl border px-2.5 sm:px-3 text-xs font-bold shadow-lg transition-colors whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: affordableUpgrade ? '#d94e28' : 'rgba(22, 34, 46, 0.84)',
                  borderColor: affordableUpgrade ? '#f5b041' : 'rgba(255,255,255,0.2)',
                  color: '#ffffff',
                }}
              >
                <Wrench className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Garage</span>
              </button>

              <button
                type="button"
                onClick={() => setShowTouch((v) => !v)}
                className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl border border-white/20 text-white shadow-lg transition-colors"
                style={{
                  backgroundColor: showTouch ? 'rgba(42, 111, 89, 0.92)' : 'rgba(22, 34, 46, 0.84)',
                }}
                aria-label="Toggle touch controls"
                title="Touch controls"
              >
                <Gamepad2 className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleToggleMute}
                className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl border border-white/20 text-white shadow-lg transition-colors hover:brightness-125"
                style={{ backgroundColor: 'rgba(22, 34, 46, 0.84)' }}
                aria-label={hud.muted ? 'Unmute sound' : 'Mute sound'}
              >
                {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={handlePause}
                className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl border border-white/20 text-white shadow-lg transition-colors hover:brightness-125"
                style={{ backgroundColor: 'rgba(22, 34, 46, 0.84)' }}
                aria-label="Pause game"
              >
                <Pause className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Center-top: Drift Combo banner (only appears while active) */}
          {(hud.comboMultiplier > 1 || hud.driftPointsPending > 0) && (
            <div className="pointer-events-none flex justify-center pt-1">
              <div
                key={hud.comboMultiplier}
                className="animate-combo-pop rounded-xl border border-[#f2c65e]/60 px-4 py-1.5 text-center shadow-lg"
                style={{ backgroundColor: 'rgba(30, 26, 20, 0.88)' }}
              >
                <div className="flex items-baseline justify-center gap-2">
                  <span
                    className="text-xl sm:text-2xl font-bold text-[#ffd166] tabular-nums"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    x{hud.comboMultiplier}
                  </span>
                  <span className="text-[11px] font-bold tracking-widest text-[#f7f0e2]">
                    {hud.isDrifting ? 'DRIFT' : 'COMBO'}
                  </span>
                </div>
                <div className="mt-1 h-1 w-24 overflow-hidden rounded-full bg-white/20">
                  <div
                    className="h-full bg-[#ffd166]"
                    style={{ width: `${Math.max(0, Math.min(100, hud.comboTimer * 100))}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Ephemeral floating reward callout */}
          {hud.callout && (
            <div
              key={hud.callout.id}
              className="animate-float-up pointer-events-none fixed z-10 text-center"
              style={{ left: `${hud.callout.x}%`, top: `${hud.callout.y}%` }}
            >
              <div
                className="text-lg font-bold tracking-tight drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
                style={{
                  color:
                    hud.callout.tone === 'coin' || hud.callout.tone === 'combo'
                      ? '#ffd166'
                      : hud.callout.tone === 'bonk'
                        ? '#ff9d7a'
                        : '#ffffff',
                }}
              >
                {hud.callout.text}
              </div>
              {hud.callout.subtext && (
                <div className="text-[11px] font-semibold text-[#f3eee3] drop-shadow-[0_1px_4px_rgba(0,0,0,0.7)]">
                  {hud.callout.subtext}
                </div>
              )}
            </div>
          )}

          {/* Bottom area: Touch Controls + Compact Telemetry Strip */}
          <div className="mt-auto flex flex-col gap-2">
            {showTouch && hud.phase === 'playing' && !hud.shopOpen && (
              <div className="pointer-events-none flex items-end justify-between px-1 pb-1">
                {/* Left thumb: Steering */}
                <div className="pointer-events-auto flex items-center gap-2.5 touch-none">
                  <button
                    type="button"
                    {...bindTouch('left')}
                    className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/30 text-white shadow-lg active:scale-95 active:bg-[#d94e28]"
                    style={{ backgroundColor: 'rgba(22, 34, 46, 0.72)' }}
                    aria-label="Steer left"
                  >
                    <ChevronLeft className="h-8 w-8" />
                  </button>
                  <button
                    type="button"
                    {...bindTouch('right')}
                    className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/30 text-white shadow-lg active:scale-95 active:bg-[#d94e28]"
                    style={{ backgroundColor: 'rgba(22, 34, 46, 0.72)' }}
                    aria-label="Steer right"
                  >
                    <ChevronRight className="h-8 w-8" />
                  </button>
                </div>

                {/* Right thumb: Gas, Reverse, Drift, Turbo/Horn */}
                <div className="pointer-events-auto flex flex-col items-end gap-2 touch-none">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleHorn}
                      className="rounded-xl border border-white/25 px-3 py-2 text-[11px] font-bold text-[#f7f3eb] shadow active:scale-95"
                      style={{ backgroundColor: 'rgba(22, 34, 46, 0.72)' }}
                    >
                      Horn
                    </button>
                    {hud.upgrades.turbo > 0 && (
                      <button
                        type="button"
                        {...bindTouch('turbo')}
                        className="rounded-xl border border-[#f5b041]/60 px-3.5 py-2 text-[11px] font-bold text-[#ffd166] shadow active:scale-95 active:bg-[#d48d1c] active:text-white"
                        style={{ backgroundColor: 'rgba(30, 24, 18, 0.8)' }}
                      >
                        Turbo
                      </button>
                    )}
                    <button
                      type="button"
                      {...bindTouch('drift')}
                      className="rounded-xl border border-[#f2c65e]/60 px-4 py-2 text-xs font-bold text-[#ffd166] shadow active:scale-95 active:bg-[#c94a24] active:text-white"
                      style={{ backgroundColor: 'rgba(22, 34, 46, 0.82)' }}
                    >
                      Drift
                    </button>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      {...bindTouch('down')}
                      className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/30 text-white shadow-lg active:scale-95 active:bg-[#495968]"
                      style={{ backgroundColor: 'rgba(22, 34, 46, 0.72)' }}
                      aria-label="Brake or reverse"
                    >
                      <ChevronDown className="h-7 w-7" />
                    </button>
                    <button
                      type="button"
                      {...bindTouch('up')}
                      className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#f5b041]/70 text-white shadow-lg active:scale-95 active:bg-[#b83f1d]"
                      style={{ backgroundColor: 'rgba(217, 78, 40, 0.88)' }}
                      aria-label="Accelerate"
                    >
                      <ChevronUp className="h-9 w-9" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-end justify-center">
              <div
                className="flex items-center gap-3 rounded-xl border border-white/20 px-3.5 py-1.5 text-xs text-[#eef3f8] shadow-lg"
                style={{ backgroundColor: 'rgba(22, 34, 46, 0.82)' }}
              >
                <span className="font-mono text-xs sm:text-sm font-bold text-white tabular-nums">
                  {hud.speedKmh} km/h
                </span>
                {hud.upgrades.turbo > 0 && (
                  <>
                    <span className="text-white/25" aria-hidden="true">
                      ·
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-[#f5b041]">Turbo</span>
                      <div className="h-1.5 w-14 overflow-hidden rounded-full bg-white/20">
                        <div
                          className="h-full bg-[#f5b041]"
                          style={{ width: `${Math.round(hud.turboCharge * 100)}%` }}
                        />
                      </div>
                    </div>
                  </>
                )}
                <span className="hidden md:inline text-white/25" aria-hidden="true">
                  ·
                </span>
                <span className="hidden md:inline text-[11px] text-[#cbd5de]">
                  WASD Drive · Space Drift · B Garage · H Horn
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {hud && hud.phase === 'paused' && !hud.shopOpen && (
        <div
          className="fixed inset-0 z-20 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(18, 28, 38, 0.58)' }}
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#d6cbb7] bg-[#f7f1e5] p-6 text-center text-[#1f2c38] shadow-2xl">
            <h2
              className="text-2xl font-bold"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Paused
            </h2>
            <p className="mt-1 text-xs text-[#5d6872]">
              Day {hud.day} · {Math.round(hud.clearedPct)}% cleared
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleResume}
                className="flex items-center justify-center gap-2 rounded-xl bg-[#d94e28] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#c2421e]"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={handleOpenShop}
                className="flex items-center justify-center gap-2 rounded-xl border border-[#d4c8b2] bg-white px-4 py-2.5 text-sm font-bold text-[#1f2c38] transition-colors hover:bg-[#f0e8d7]"
              >
                <Wrench className="h-4 w-4" />
                <span>Mountain Garage</span>
              </button>
              <button
                type="button"
                onClick={handleRetry}
                className="flex items-center justify-center gap-2 rounded-xl border border-[#d4c8b2] bg-white px-4 py-2.5 text-sm font-bold text-[#1f2c38] transition-colors hover:bg-[#f0e8d7]"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Restart Day {hud.day}</span>
              </button>
              <button
                type="button"
                onClick={handleReturnTitle}
                className="mt-1 text-xs font-semibold text-[#606c76] underline-offset-4 hover:underline"
              >
                Back to Title
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SHIFT COMPLETE / TIME UP MODAL */}
      {hud && (hud.phase === 'shiftComplete' || hud.phase === 'timeUp') && !hud.shopOpen && (
        <div
          className="fixed inset-0 z-20 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(18, 28, 38, 0.62)' }}
        >
          <div className="w-full max-w-md rounded-2xl border border-[#d6cbb7] bg-[#f7f1e5] p-6 text-[#1f2c38] shadow-2xl">
            <div className="text-center">
              <div className="text-xs font-bold tracking-widest text-[#2a6f59]">
                {hud.phase === 'shiftComplete' ? 'TOWN CLEARED' : 'SHIFT OVER'}
              </div>
              <h2
                className="mt-1 text-3xl font-bold text-[#1c2a36]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {hud.phase === 'shiftComplete' ? `Day ${hud.day} Complete!` : 'Storm Caught Up'}
              </h2>
              <p className="mt-1 text-xs text-[#5d6872]">
                {hud.phase === 'shiftComplete'
                  ? 'Pinehollow streets are crisp and clear.'
                  : `Cleared ${Math.round(hud.clearedPct)}% of the ${hud.targetPct}% goal. Upgrade and retry!`}
              </p>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-[#dfd4c0] bg-[#fcf9f3] p-4 text-sm">
              <div>
                <div className="text-[11px] text-[#66717b]">Score</div>
                <div className="font-mono text-lg font-bold tabular-nums">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#66717b]">Coins Earned</div>
                <div className="font-mono text-lg font-bold text-[#b8670a] tabular-nums">
                  +{hud.sessionCoins.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#66717b]">Best Drift</div>
                <div className="font-mono text-base font-bold tabular-nums">
                  x{hud.bestCombo}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#66717b]">
                  {hud.phase === 'shiftComplete' ? 'Time Bonus' : 'Deep Drifts'}
                </div>
                <div className="font-mono text-base font-bold tabular-nums">
                  {hud.phase === 'shiftComplete' ? `+${hud.timeBonus}` : hud.driftsCleared}
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2.5">
              {hud.phase === 'shiftComplete' ? (
                <button
                  type="button"
                  onClick={handleNextDay}
                  className="flex items-center justify-center gap-2 rounded-xl bg-[#d94e28] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#c2421e]"
                >
                  <span>Start Day {hud.day + 1}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleRetry}
                  className="flex items-center justify-center gap-2 rounded-xl bg-[#d94e28] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#c2421e]"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Retry Day {hud.day}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleOpenShop}
                className="flex items-center justify-center gap-2 rounded-xl border border-[#d4c8b2] bg-white px-4 py-2.5 text-sm font-bold text-[#1f2c38] transition-colors hover:bg-[#f0e8d7]"
              >
                <Wrench className="h-4 w-4" />
                <span>Open Garage ({hud.coins.toLocaleString()} coins)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MOUNTAIN GARAGE SHOP MODAL */}
      {hud && hud.shopOpen && (
        <ShopModal
          snapshot={hud}
          onClose={handleCloseShop}
          onBuyUpgrade={handleBuyUpgrade}
          onSelectPaint={handleSelectPaint}
        />
      )}
    </div>
  );
}
