export type WeaponId = 'assault_rifle' | 'pistol' | 'baseball_bat' | 'knife';

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type DifficultyLabel = 'Easy' | 'Normal' | 'Hard' | 'Nightmare';

export interface WeaponSpec {
  id: WeaponId;
  slot: 1 | 2 | 3 | 4;
  name: string;
  shortName: string;
  kind: 'firearm' | 'melee';
  fireRate: number; // shots or swings per second
  automatic: boolean;
  range: number;
  meleeArcCos?: number;
  magSize: number; // 0 for melee
  reloadDuration: number; // seconds
  recoilKick: number;
  spread: number;
}

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  assault_rifle: {
    id: 'assault_rifle',
    slot: 1,
    name: 'Assault Rifle',
    shortName: 'Rifle',
    kind: 'firearm',
    fireRate: 8.5,
    automatic: true,
    range: 130,
    magSize: 30,
    reloadDuration: 1.35,
    recoilKick: 0.045,
    spread: 0.012,
  },
  pistol: {
    id: 'pistol',
    slot: 2,
    name: 'Tactical Pistol',
    shortName: 'Pistol',
    kind: 'firearm',
    fireRate: 4.5,
    automatic: false,
    range: 100,
    magSize: 15,
    reloadDuration: 1.0,
    recoilKick: 0.06,
    spread: 0.005,
  },
  baseball_bat: {
    id: 'baseball_bat',
    slot: 3,
    name: 'Baseball Bat',
    shortName: 'Bat',
    kind: 'melee',
    fireRate: 1.8,
    automatic: false,
    range: 3.2,
    meleeArcCos: 0.45,
    magSize: 0,
    reloadDuration: 0,
    recoilKick: 0.09,
    spread: 0,
  },
  knife: {
    id: 'knife',
    slot: 4,
    name: 'Combat Knife',
    shortName: 'Knife',
    kind: 'melee',
    fireRate: 3.4,
    automatic: false,
    range: 2.35,
    meleeArcCos: 0.6,
    magSize: 0,
    reloadDuration: 0,
    recoilKick: 0.04,
    spread: 0,
  },
};

export const WEAPON_ORDER: WeaponId[] = [
  'assault_rifle',
  'pistol',
  'baseball_bat',
  'knife',
];

export interface WaveConfig {
  wave: number;
  difficulty: DifficultyLabel;
  totalEnemies: number;
  maxConcurrent: number;
  spawnInterval: number;
  moveSpeed: number;
  attackCooldown: number;
}

export function getWaveConfig(wave: number): WaveConfig {
  if (wave === 1) {
    return {
      wave: 1,
      difficulty: 'Easy',
      totalEnemies: 6,
      maxConcurrent: 4,
      spawnInterval: 2.3,
      moveSpeed: 3.45,
      attackCooldown: 0.9,
    };
  }
  if (wave === 2) {
    return {
      wave: 2,
      difficulty: 'Normal',
      totalEnemies: 11,
      maxConcurrent: 6,
      spawnInterval: 1.65,
      moveSpeed: 4.55,
      attackCooldown: 0.72,
    };
  }
  if (wave === 3) {
    return {
      wave: 3,
      difficulty: 'Hard',
      totalEnemies: 18,
      maxConcurrent: 9,
      spawnInterval: 1.15,
      moveSpeed: 5.75,
      attackCooldown: 0.58,
    };
  }
  const extra = wave - 3;
  return {
    wave,
    difficulty: 'Nightmare',
    totalEnemies: 18 + extra * 7,
    maxConcurrent: Math.min(18, 9 + extra * 2),
    spawnInterval: Math.max(0.55, 1.15 - extra * 0.14),
    moveSpeed: Math.min(8.4, 6.2 + extra * 0.42),
    attackCooldown: Math.max(0.42, 0.56 - extra * 0.03),
  };
}

export interface HudSnapshot {
  phase: GamePhase;
  health: number;
  maxHealth: number;
  wave: number;
  difficulty: DifficultyLabel;
  enemiesRemaining: number;
  enemiesTotalInWave: number;
  kills: number;
  shotsFired: number;
  shotsHit: number;
  elapsedSeconds: number;
  activeWeapon: WeaponId;
  ammo: Record<'assault_rifle' | 'pistol', number>;
  isReloading: boolean;
  reloadProgress: number;
  flashlightOn: boolean;
  pointerLocked: boolean;
  waveBannerText: string | null;
  damageFlashAt: number;
  killMarkerAt: number;
  nearestEnemyDistance: number;
  muted: boolean;
  webglError: string | null;
}
