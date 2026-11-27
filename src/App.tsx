import { useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Flashlight,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ForestHorrorEngine } from './game/ForestHorrorEngine';
import {
  HudSnapshot,
  WEAPON_ORDER,
  WeaponId,
  WEAPONS,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  health: 100,
  maxHealth: 100,
  wave: 1,
  difficulty: 'Easy',
  enemiesRemaining: 6,
  enemiesTotalInWave: 6,
  kills: 0,
  shotsFired: 0,
  shotsHit: 0,
  elapsedSeconds: 0,
  activeWeapon: 'assault_rifle',
  ammo: {
    assault_rifle: WEAPONS.assault_rifle.magSize,
    pistol: WEAPONS.pistol.magSize,
  },
  isReloading: false,
  reloadProgress: 0,
  flashlightOn: true,
  pointerLocked: false,
  waveBannerText: null,
  damageFlashAt: 0,
  killMarkerAt: 0,
  nearestEnemyDistance: 999,
  muted: false,
  webglError: null,
};

function formatTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ForestHorrorEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [nowMs, setNowMs] = useState<number>(() => performance.now());

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new ForestHorrorEngine(container, (snapshot) => {
      setHud(snapshot);
      setNowMs(performance.now());
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Short timer to clear transient damage flash / kill hitmarker
  useEffect(() => {
    const hasTransient =
      nowMs - hud.damageFlashAt < 320 || nowMs - hud.killMarkerAt < 220;
    if (!hasTransient) return;
    const id = window.setTimeout(() => setNowMs(performance.now()), 90);
    return () => clearTimeout(id);
  }, [nowMs, hud.damageFlashAt, hud.killMarkerAt]);

  const showDamageFlash =
    hud.damageFlashAt > 0 && nowMs - hud.damageFlashAt < 280;
  const showKillMarker =
    hud.killMarkerAt > 0 && nowMs - hud.killMarkerAt < 180;

  const healthPct = Math.max(0, Math.min(100, (hud.health / hud.maxHealth) * 100));
  const activeSpec = WEAPONS[hud.activeWeapon];
  const accuracy =
    hud.shotsFired > 0 ? Math.round((hud.shotsHit / hud.shotsFired) * 100) : 0;

  const handleStart = () => engineRef.current?.startNewGame();
  const handleResume = () => engineRef.current?.resumeGame();
  const handlePause = () => engineRef.current?.pauseGame();
  const handleToggleMute = () => engineRef.current?.toggleMute();
  const handleToggleFlashlight = () => engineRef.current?.toggleFlashlight();
  const handleSelectWeapon = (id: WeaponId) => engineRef.current?.selectWeapon(id);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#05070b] text-zinc-100">
      {/* Isolated WebGL Viewport */}
      <div
        ref={mountRef}
        className="absolute inset-0 w-full h-full cursor-crosshair"
      />

      {/* WebGL Fallback Error */}
      {hud.webglError && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#060910] p-6">
          <div className="max-w-md border border-zinc-800 bg-[#0b1019] p-6 text-center">
            <h2 className="font-display text-2xl font-semibold tracking-wide text-zinc-100">
              3D Renderer Unavailable
            </h2>
            <p className="mt-2 text-sm text-zinc-400">{hud.webglError}</p>
          </div>
        </div>
      )}

      {/* Damage Crimson Edge Flash (when hit for -1 HP) */}
      {hud.phase === 'playing' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-200"
          style={{
            opacity: showDamageFlash ? 0.72 : 0,
            background:
              'radial-gradient(circle at center, transparent 48%, rgba(185, 28, 28, 0.75) 100%)',
          }}
        />
      )}

      {/* Active Gameplay HUD */}
      {hud.phase === 'playing' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-5">
          {/* Top Bar */}
          <div className="flex items-start justify-between gap-4">
            {/* Top-Left: Wave & Kill Counter */}
            <div className="border border-zinc-800/90 bg-[#080b12]/88 px-4 py-2.5">
              <div className="flex items-center gap-3">
                <span className="font-display text-2xl font-bold tracking-wide text-zinc-100">
                  Wave {hud.wave}
                </span>
                <span className="text-zinc-600" aria-hidden="true">
                  ·
                </span>
                <span
                  className={`text-sm font-semibold ${
                    hud.difficulty === 'Easy'
                      ? 'text-emerald-400'
                      : hud.difficulty === 'Normal'
                      ? 'text-amber-400'
                      : hud.difficulty === 'Hard'
                      ? 'text-orange-400'
                      : 'text-red-400'
                  }`}
                >
                  {hud.difficulty}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-3 text-xs text-zinc-400">
                <span className="font-mono-num">
                  Remaining {hud.enemiesRemaining}/{hud.enemiesTotalInWave}
                </span>
                <span className="text-zinc-600" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono-num">Eliminated {hud.kills}</span>
                <span className="text-zinc-600" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono-num">
                  {formatTime(hud.elapsedSeconds)}
                </span>
              </div>
            </div>

            {/* Top-Right: Functional Utility Controls */}
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleFlashlight}
                className={`flex items-center gap-1.5 border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                  hud.flashlightOn
                    ? 'border-amber-500/40 bg-[#14110b]/90 text-amber-200 hover:bg-[#1e1910]'
                    : 'border-zinc-800 bg-[#080b12]/88 text-zinc-400 hover:text-zinc-200'
                }`}
                title="Toggle Flashlight (F)"
              >
                <Flashlight className="h-3.5 w-3.5" />
                <span>Light [F]</span>
              </button>

              <button
                type="button"
                onClick={handleToggleMute}
                className="flex items-center gap-1.5 border border-zinc-800 bg-[#080b12]/88 px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-zinc-400"
                title="Mute or Unmute Audio"
              >
                {hud.muted ? (
                  <VolumeX className="h-3.5 w-3.5 text-red-400" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5 text-zinc-300" />
                )}
                <span>{hud.muted ? 'Muted' : 'Audio'}</span>
              </button>

              <button
                type="button"
                onClick={handlePause}
                className="flex items-center gap-1.5 border border-zinc-800 bg-[#080b12]/88 px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-zinc-400"
                title="Pause Game (P)"
              >
                <Pause className="h-3.5 w-3.5" />
                <span>Pause</span>
              </button>
            </div>
          </div>

          {/* Center Crosshair + Wave Announcement + Look Hint */}
          <div className="relative flex flex-col items-center justify-center">
            {hud.waveBannerText && (
              <div className="mb-10 border border-red-900/60 bg-[#0a0608]/90 px-6 py-2.5 text-center">
                <div className="font-display text-3xl font-bold tracking-wider text-red-100">
                  {hud.waveBannerText}
                </div>
                <div className="mt-0.5 text-xs text-zinc-400">
                  Tung Tung Sahur entities approaching · One shot kills
                </div>
              </div>
            )}

            {/* Minimal Crosshair */}
            <div className="relative flex items-center justify-center">
              <div className="h-1.5 w-1.5 rounded-full bg-zinc-100/90" />
              <div className="absolute h-3 w-[1.5px] -translate-y-2.5 bg-zinc-200/70" />
              <div className="absolute h-3 w-[1.5px] translate-y-2.5 bg-zinc-200/70" />
              <div className="absolute h-[1.5px] w-3 -translate-x-2.5 bg-zinc-200/70" />
              <div className="absolute h-[1.5px] w-3 translate-x-2.5 bg-zinc-200/70" />

              {showKillMarker && (
                <div className="absolute h-5 w-5 rotate-45 border-2 border-red-500/90" />
              )}
            </div>

            {hud.isReloading && (
              <div className="mt-6 w-28">
                <div className="mb-1 text-center text-[11px] font-medium text-amber-300">
                  Reloading
                </div>
                <div className="h-1 w-full bg-zinc-800">
                  <div
                    className="h-full bg-amber-400 transition-all duration-75"
                    style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {!hud.pointerLocked && (
              <div className="mt-7 bg-[#080b12]/80 px-3 py-1 text-[11px] text-zinc-300">
                Click viewport to lock aim · Right-drag or Q / E to turn · Left-click to attack
              </div>
            )}
          </div>

          {/* Bottom HUD: Health (Left) + 4-Weapon Arsenal Dock (Center) */}
          <div className="flex items-end justify-between gap-4">
            {/* Player Health (100 max, -1 per hit) */}
            <div className="w-64 border border-zinc-800/90 bg-[#080b12]/88 px-4 py-3">
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-medium text-zinc-400">
                  Health
                </span>
                <span className="font-mono-num text-lg font-semibold text-zinc-100">
                  {hud.health} / {hud.maxHealth}
                </span>
              </div>
              <div className="mt-2 h-2.5 w-full bg-zinc-800">
                <div
                  className={`h-full transition-all duration-150 ${
                    healthPct > 50
                      ? 'bg-emerald-500'
                      : healthPct > 25
                      ? 'bg-amber-500'
                      : 'bg-red-600'
                  }`}
                  style={{ width: `${healthPct}%` }}
                />
              </div>
            </div>

            {/* 4-Slot Arsenal Dock */}
            <div className="pointer-events-auto flex items-center gap-1.5 border border-zinc-800/90 bg-[#080b12]/90 p-1.5">
              {WEAPON_ORDER.map((id) => {
                const spec = WEAPONS[id];
                const isActive = hud.activeWeapon === id;
                const magCount =
                  spec.kind === 'firearm'
                    ? hud.ammo[id as 'assault_rifle' | 'pistol']
                    : null;

                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectWeapon(id)}
                    className={`flex min-w-[116px] items-center justify-between gap-2 px-3 py-2 text-left transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                      isActive
                        ? 'border border-red-500/60 bg-red-950/55 text-zinc-50'
                        : 'border border-transparent bg-zinc-900/60 text-zinc-400 hover:bg-zinc-800/80 hover:text-zinc-200'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-semibold leading-tight">
                        {spec.slot}. {spec.shortName}
                      </div>
                      <div className="mt-0.5 font-mono-num text-[11px] text-zinc-400">
                        {spec.kind === 'firearm'
                          ? `${magCount}/${spec.magSize}`
                          : 'Melee'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Weapon Ammo Readout */}
            <div className="hidden w-52 border border-zinc-800/90 bg-[#080b12]/88 px-4 py-3 text-right md:block">
              <div className="text-xs font-medium text-zinc-400">
                {activeSpec.name}
              </div>
              <div className="mt-1 font-mono-num text-xl font-semibold text-zinc-100">
                {activeSpec.kind === 'firearm'
                  ? `${hud.ammo[activeSpec.id as 'assault_rifle' | 'pistol']} / ∞`
                  : '1-Hit Melee'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Title Screen Overlay */}
      {hud.phase === 'title' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#04060b]/72 p-6">
          <div className="w-full max-w-2xl border border-zinc-800 bg-[#090d15]/95 p-8">
            <div className="text-xs font-medium text-red-400">
              Midnight Forest Survival
            </div>
            <h1 className="font-display mt-2 text-5xl font-bold tracking-tight text-zinc-50 sm:text-6xl text-balance">
              Sahur Woods
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-zinc-300">
              Survive escalating waves of Tung Tung Sahur entities hunting you
              through the dark forest. Every shot or melee strike kills them
              instantly, and every hit they land costs 1 health out of 100.
            </p>

            <div className="mt-6 grid grid-cols-1 gap-4 border-y border-zinc-800/90 py-5 sm:grid-cols-2">
              <div>
                <div className="text-xs font-semibold text-zinc-200">
                  Starting Arsenal
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                  1. Assault Rifle · 2. Tactical Pistol · 3. Baseball Bat · 4. Combat Knife
                </p>
              </div>
              <div>
                <div className="text-xs font-semibold text-zinc-200">
                  Controls
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                  WASD move · Shift sprint · Space jump · Mouse aim &amp; shoot · 1–4 switch weapon · R reload · F flashlight
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
              <div className="text-xs text-zinc-400">
                Wave 1 Easy · Wave 2 Normal · Wave 3 Hard · Wave 4+ Nightmare
              </div>
              <button
                type="button"
                onClick={handleStart}
                className="flex items-center gap-2 bg-red-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-red-500 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-red-300"
              >
                <Crosshair className="h-4 w-4" />
                <span>Enter Forest</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pause Overlay */}
      {hud.phase === 'paused' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#04060b]/80 p-6">
          <div className="w-full max-w-md border border-zinc-800 bg-[#090d15]/95 p-7">
            <h2 className="font-display text-3xl font-bold text-zinc-100">
              Game Paused
            </h2>
            <p className="mt-2 text-sm text-zinc-400">
              Wave {hud.wave} · {hud.difficulty} · Health {hud.health}/100
            </p>
            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={handleResume}
                className="flex items-center gap-2 bg-red-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-500 whitespace-nowrap shrink-0"
              >
                <Play className="h-4 w-4" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={handleStart}
                className="flex items-center gap-2 border border-zinc-700 bg-zinc-900 px-5 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:bg-zinc-800 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Restart</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Overlay */}
      {hud.phase === 'gameover' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#080305]/85 p-6">
          <div className="w-full max-w-lg border border-red-900/60 bg-[#0c070a]/95 p-8">
            <div className="text-xs font-medium text-red-400">
              Overrun in the Woods
            </div>
            <h2 className="font-display mt-1 text-5xl font-bold text-zinc-50">
              You Died
            </h2>

            <div className="mt-6 grid grid-cols-2 gap-4 border-y border-zinc-800 py-5 sm:grid-cols-4">
              <div>
                <div className="text-xs text-zinc-400">Wave</div>
                <div className="font-mono-num mt-1 text-2xl font-semibold text-zinc-100">
                  {hud.wave}
                </div>
              </div>
              <div>
                <div className="text-xs text-zinc-400">Eliminated</div>
                <div className="font-mono-num mt-1 text-2xl font-semibold text-zinc-100">
                  {hud.kills}
                </div>
              </div>
              <div>
                <div className="text-xs text-zinc-400">Survived</div>
                <div className="font-mono-num mt-1 text-2xl font-semibold text-zinc-100">
                  {formatTime(hud.elapsedSeconds)}
                </div>
              </div>
              <div>
                <div className="text-xs text-zinc-400">Accuracy</div>
                <div className="font-mono-num mt-1 text-2xl font-semibold text-zinc-100">
                  {accuracy}%
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={handleStart}
                className="flex items-center gap-2 bg-red-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-red-500 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Play Again</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
