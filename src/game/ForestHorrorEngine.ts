import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HorrorAudioEngine } from './audio';
import {
  ARENA_RADIUS,
  createForestEnvironment,
  createSharedSahurAssets,
  createTungTungSahurModel,
  createWeaponViewModels,
  ForestEnvironmentAssets,
  groundHeightAt,
  ObstacleCollider,
  SharedSahurAssets,
  TungTungModelParts,
  WeaponViewModelRig,
} from './models';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import {
  GamePhase,
  getWaveConfig,
  HudSnapshot,
  WEAPON_ORDER,
  WeaponId,
  WEAPONS,
} from './types';

interface ActiveEnemy {
  id: number;
  model: TungTungModelParts;
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  walkPhase: number;
  attackTimer: number;
  windupTimer: number;
  isWindingUp: boolean;
  chantTimer: number;
  chantStep: number;
  speedJitter: number;
}

interface SplinterParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  life: number;
  maxLife: number;
}

interface TracerLine {
  line: THREE.Line;
  life: number;
}

// Pre-allocated math helpers (zero GC inside animation loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const testCanvas = document.createElement('canvas');
    const gl = testCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class ForestHorrorEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private isSoftwareGl: boolean;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: ProceduralTextureSet;
  private forest!: ForestEnvironmentAssets;
  private sahurAssets!: SharedSahurAssets;
  private weaponRig!: WeaponViewModelRig;
  private flashlight!: THREE.SpotLight;
  private muzzleFlashLight!: THREE.PointLight;
  private audio = new HorrorAudioEngine();

  private raycaster = new THREE.Raycaster();
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  // Shared particle/tracer resources
  private splinterGeo = new THREE.BoxGeometry(0.09, 0.24, 0.08);
  private splinterMat = new THREE.MeshStandardMaterial({
    color: 0x9b6539,
    roughness: 0.72,
  });
  private tracerMat = new THREE.LineBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.85,
  });
  private splinters: SplinterParticle[] = [];
  private tracers: TracerLine[] = [];

  // Game state
  private phase: GamePhase = 'title';
  private health = 100;
  private maxHealth = 100;
  private wave = 1;
  private kills = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private elapsedSeconds = 0;
  private waveSpawned = 0;
  private waveKilled = 0;
  private spawnTimer = 0;
  private waveBreakTimer = 0;
  private waveBannerText: string | null = null;
  private waveBannerTimer = 0;
  private nextEnemyId = 1;
  private enemies: ActiveEnemy[] = [];
  private previewEnemies: TungTungModelParts[] = [];

  // Player state
  private playerX = 0;
  private playerY = 1.72;
  private playerZ = 0;
  private playerVy = 0;
  private isGrounded = true;
  private yaw = 0;
  private pitch = 0;
  private bobPhase = 0;
  private flashlightOn = true;
  private damageFlashAt = 0;
  private killMarkerAt = 0;
  private cameraFlinch = 0;

  // Weapon state
  private activeWeapon: WeaponId = 'assault_rifle';
  private ammo: Record<'assault_rifle' | 'pistol', number> = {
    assault_rifle: WEAPONS.assault_rifle.magSize,
    pistol: WEAPONS.pistol.magSize,
  };
  private fireCooldown = 0;
  private isReloading = false;
  private reloadTimer = 0;
  private recoilOffset = 0;
  private meleeSwingTimer = 0;
  private meleeSwingDuration = 0.25;
  private muzzleFlashTimer = 0;
  private isFiringHeld = false;
  private isDragLooking = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Input state
  private keys: Record<string, boolean> = {};
  private pointerLocked = false;
  private hudSyncTimer = 0;
  private globalChantCountThisFrame = 0;
  private webglError: string | null = null;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.initScene();
    this.bindEvents();
    this.spawnTitlePreviewEntities();
    this.emitHud();
    this.startLoop();
  }

  private initScene(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      this.webglError = 'WebGL is unavailable in this browser environment.';
      return;
    }

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050811);
    this.scene.fog = new THREE.FogExp2(0x050811, 0.036);

    this.camera = new THREE.PerspectiveCamera(72, width / height, 0.1, 150);
    this.camera.position.set(0, 1.72, 0);
    this.scene.add(this.camera);

    // Studio/environment reflection map for metallic weapons & wet surfaces
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(
      new RoomEnvironment(),
      0.04
    ).texture;
    pmremGenerator.dispose();

    // Cool moonlight Hemisphere + Directional key light
    const hemiLight = new THREE.HemisphereLight(0x3b5998, 0x0b100b, 0.48);
    this.scene.add(hemiLight);

    const moonLight = new THREE.DirectionalLight(0x9cb8e8, 0.72);
    moonLight.position.set(-28, 42, -36);
    if (!this.isSoftwareGl) {
      moonLight.castShadow = true;
      moonLight.shadow.mapSize.set(1024, 1024);
      moonLight.shadow.camera.near = 2;
      moonLight.shadow.camera.far = 110;
      const d = 38;
      moonLight.shadow.camera.left = -d;
      moonLight.shadow.camera.right = d;
      moonLight.shadow.camera.top = d;
      moonLight.shadow.camera.bottom = -d;
      moonLight.shadow.bias = -0.0005;
      moonLight.shadow.normalBias = 0.02;
    }
    this.scene.add(moonLight);

    // Player flashlight attached to camera
    this.flashlight = new THREE.SpotLight(
      0xfff3d6,
      5.2,
      46,
      Math.PI / 5.2,
      0.52,
      1.35
    );
    this.flashlight.position.set(0.14, -0.08, 0);
    this.flashlight.target.position.set(0, -0.15, -14);
    if (!this.isSoftwareGl) {
      this.flashlight.castShadow = true;
      this.flashlight.shadow.mapSize.set(1024, 1024);
      this.flashlight.shadow.camera.near = 0.3;
      this.flashlight.shadow.camera.far = 46;
      this.flashlight.shadow.bias = -0.0003;
    }
    this.camera.add(this.flashlight);
    this.camera.add(this.flashlight.target);

    // Muzzle flash point light
    this.muzzleFlashLight = new THREE.PointLight(0xffb74d, 0, 12, 2);
    this.muzzleFlashLight.position.set(0.24, -0.15, -1.1);
    this.camera.add(this.muzzleFlashLight);

    // Build procedural textures, forest, enemies, and first-person weapons
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.forest = createForestEnvironment(this.scene, this.textures, this.isSoftwareGl);
    this.sahurAssets = createSharedSahurAssets(this.textures);
    this.weaponRig = createWeaponViewModels();
    this.weaponRig.root.visible = false; // hidden on title screen
    this.camera.add(this.weaponRig.root);

    this.raycaster.layers.set(1);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private spawnTitlePreviewEntities(): void {
    this.clearTitlePreviewEntities();
    const spots = [
      { x: -4.2, z: -12.5, yaw: 0.3 },
      { x: 5.1, z: -15.0, yaw: -0.35 },
      { x: 0.4, z: -20.5, yaw: 0.02 },
    ];
    for (let i = 0; i < spots.length; i++) {
      const m = createTungTungSahurModel(this.sahurAssets, -1 - i);
      const s = spots[i];
      m.group.position.set(s.x, groundHeightAt(s.x, s.z), s.z);
      m.group.rotation.y = s.yaw;
      this.scene.add(m.group);
      this.previewEnemies.push(m);
    }
  }

  private clearTitlePreviewEntities(): void {
    for (const m of this.previewEnemies) {
      this.scene.remove(m.group);
    }
    this.previewEnemies = [];
  }

  public startNewGame(): void {
    this.audio.init();
    this.clearTitlePreviewEntities();
    this.clearActiveEnemies();
    this.clearParticles();

    this.phase = 'playing';
    this.health = 100;
    this.maxHealth = 100;
    this.wave = 1;
    this.kills = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.elapsedSeconds = 0;

    this.playerX = 0;
    this.playerZ = 0;
    this.playerY = groundHeightAt(0, 0) + 1.72;
    this.playerVy = 0;
    this.isGrounded = true;
    this.yaw = 0;
    this.pitch = 0;
    this.flashlightOn = true;
    this.flashlight.intensity = 5.2;

    this.activeWeapon = 'assault_rifle';
    this.ammo = {
      assault_rifle: WEAPONS.assault_rifle.magSize,
      pistol: WEAPONS.pistol.magSize,
    };
    this.isReloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0;
    this.recoilOffset = 0;
    this.meleeSwingTimer = 0;
    this.weaponRig.root.visible = true;
    this.syncWeaponVisibility();

    this.beginWave(1);
    this.requestPointerLock();
    this.emitHud();
  }

  public resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.audio.init();
    this.phase = 'playing';
    this.requestPointerLock();
    this.emitHud();
  }

  public pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.isFiringHeld = false;
    this.keys = {};
    if (document.pointerLockElement === this.renderer?.domElement) {
      document.exitPointerLock();
    }
    this.emitHud();
  }

  public toggleMute(): void {
    this.audio.init();
    this.audio.setMuted(!this.audio.isMuted());
    this.emitHud();
  }

  public selectWeapon(id: WeaponId): void {
    if (this.activeWeapon === id) return;
    this.activeWeapon = id;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.meleeSwingTimer = 0;
    this.syncWeaponVisibility();
    this.emitHud();
  }

  public toggleFlashlight(): void {
    if (this.phase !== 'playing') return;
    this.flashlightOn = !this.flashlightOn;
    this.audio.playFlashlightClick();
    this.emitHud();
  }

  private syncWeaponVisibility(): void {
    for (const id of WEAPON_ORDER) {
      this.weaponRig.models[id].visible = id === this.activeWeapon;
    }
  }

  private beginWave(waveNum: number): void {
    this.wave = waveNum;
    const cfg = getWaveConfig(waveNum);
    this.waveSpawned = 0;
    this.waveKilled = 0;
    this.spawnTimer = 0.6;
    this.waveBreakTimer = 0;
    this.waveBannerText = `Wave ${cfg.wave} — ${cfg.difficulty}`;
    this.waveBannerTimer = 2.8;
    this.audio.playWaveHorn();
  }

  private requestPointerLock(): void {
    try {
      const canvas = this.renderer?.domElement;
      if (canvas && document.pointerLockElement !== canvas) {
        const res = canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            // Pointer lock may be restricted inside some sandboxed frames; drag/cursor fallback remains active.
          });
        }
      }
    } catch {
      // Ignore pointer lock rejection
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    document.addEventListener('pointerlockchange', this.onPointerLockChange);

    if (this.renderer) {
      const canvas = this.renderer.domElement;
      canvas.addEventListener('webglcontextlost', this.onContextLost);
      canvas.addEventListener('webglcontextrestored', this.onContextRestored);
      canvas.addEventListener('mousedown', this.onMouseDown);
      window.addEventListener('mouseup', this.onMouseUp);
      window.addEventListener('mousemove', this.onMouseMove);
      canvas.addEventListener('contextmenu', this.onContextMenu);
    }
  }

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.webglError = 'WebGL rendering context was lost.';
    this.emitHud();
  };

  private onContextRestored = (): void => {
    this.webglError = null;
    this.emitHud();
  };

  private onResize = (): void => {
    if (!this.renderer || !this.camera) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private onPointerLockChange = (): void => {
    const locked = document.pointerLockElement === this.renderer?.domElement;
    this.pointerLocked = locked;
    this.emitHud();
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    this.keys[e.code] = true;

    if (this.phase === 'playing') {
      if (e.code === 'Digit1') this.selectWeapon('assault_rifle');
      else if (e.code === 'Digit2') this.selectWeapon('pistol');
      else if (e.code === 'Digit3') this.selectWeapon('baseball_bat');
      else if (e.code === 'Digit4') this.selectWeapon('knife');
      else if (e.code === 'KeyF') this.toggleFlashlight();
      else if (e.code === 'KeyR') this.startReload();
      else if (e.code === 'KeyP') this.pauseGame();
    } else if (this.phase === 'paused' && (e.code === 'KeyP' || e.code === 'Escape')) {
      this.resumeGame();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys[e.code] = false;
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.phase !== 'playing') return;
    const idx = WEAPON_ORDER.indexOf(this.activeWeapon);
    const dir = e.deltaY > 0 ? 1 : -1;
    const nextIdx = (idx + dir + WEAPON_ORDER.length) % WEAPON_ORDER.length;
    this.selectWeapon(WEAPON_ORDER[nextIdx]);
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (this.phase !== 'playing') return;
    this.audio.init();

    if (!this.pointerLocked) {
      this.requestPointerLock();
    }

    if (e.button === 0) {
      this.isFiringHeld = true;
      this.tryAttack();
    } else if (e.button === 2) {
      this.isDragLooking = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.isFiringHeld = false;
    } else if (e.button === 2) {
      this.isDragLooking = false;
    }
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.phase !== 'playing') return;
    const sensitivity = 0.0022;
    if (this.pointerLocked) {
      this.yaw -= e.movementX * sensitivity;
      this.pitch -= e.movementY * sensitivity;
    } else if (this.isDragLooking) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.yaw -= dx * sensitivity * 1.45;
      this.pitch -= dy * sensitivity * 1.45;
    }
    this.pitch = THREE.MathUtils.clamp(this.pitch, -1.38, 1.38);
  };

  private startReload(): void {
    const spec = WEAPONS[this.activeWeapon];
    if (spec.kind !== 'firearm' || this.isReloading) return;
    const key = this.activeWeapon as 'assault_rifle' | 'pistol';
    if (this.ammo[key] >= spec.magSize) return;
    this.isReloading = true;
    this.reloadTimer = spec.reloadDuration;
    this.audio.playReload();
    this.emitHud();
  }

  private tryAttack(): void {
    if (this.phase !== 'playing' || this.fireCooldown > 0 || this.isReloading) return;
    const spec = WEAPONS[this.activeWeapon];

    if (spec.kind === 'firearm') {
      const key = this.activeWeapon as 'assault_rifle' | 'pistol';
      if (this.ammo[key] <= 0) {
        this.startReload();
        return;
      }
      this.ammo[key] -= 1;
      this.shotsFired += 1;
      this.fireCooldown = 1 / spec.fireRate;
      this.recoilOffset = Math.min(0.14, this.recoilOffset + spec.recoilKick);
      this.muzzleFlashTimer = 0.045;
      this.muzzleFlashLight.intensity = 4.5;
      this.audio.playWeaponFire(this.activeWeapon);

      this.performFirearmShot(spec.range, spec.spread);

      if (this.ammo[key] <= 0) {
        this.startReload();
      }
    } else {
      // Melee (baseball bat or knife)
      this.fireCooldown = 1 / spec.fireRate;
      this.meleeSwingDuration = this.activeWeapon === 'baseball_bat' ? 0.3 : 0.18;
      this.meleeSwingTimer = this.meleeSwingDuration;
      this.audio.playWeaponFire(this.activeWeapon);
      this.performMeleeStrike(spec.range, spec.meleeArcCos ?? 0.5);
    }

    this.emitHud();
  }

  private performFirearmShot(range: number, spread: number): void {
    // Raycast from camera center with tiny firearm spread
    _rayOrigin.copy(this.camera.position);
    _rayDir.set(
      (Math.random() - 0.5) * spread,
      (Math.random() - 0.5) * spread,
      -1
    );
    _rayDir.normalize();
    _rayDir.applyQuaternion(this.camera.quaternion);

    this.raycaster.set(_rayOrigin, _rayDir);
    this.raycaster.near = 0.15;
    this.raycaster.far = range;

    const hitboxes = this.enemies.map((e) => e.model.hitbox);
    const hits = this.raycaster.intersectObjects(hitboxes, false);

    // Visual tracer end point
    let tracerEnd = _vec3A.copy(_rayOrigin).addScaledVector(_rayDir, Math.min(range, 48));

    if (hits.length > 0) {
      const hit = hits[0];
      tracerEnd = hit.point;
      const enemyId = hit.object.userData.enemyId as number | undefined;
      if (enemyId !== undefined) {
        const idx = this.enemies.findIndex((e) => e.id === enemyId);
        if (idx !== -1) {
          this.shotsHit += 1;
          this.killEnemyAtIndex(idx);
        }
      }
    }

    // Spawn brief bullet tracer from muzzle
    const muzzleWorld = _vec3B;
    this.weaponRig.muzzlePoint.getWorldPosition(muzzleWorld);
    this.spawnTracer(muzzleWorld, tracerEnd);
  }

  private performMeleeStrike(range: number, minDot: number): void {
    _forward.set(0, 0, -1).applyAxisAngle(_vec3A.set(0, 1, 0), this.yaw);

    const hitIndices: number[] = [];
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      const dx = e.x - this.playerX;
      const dz = e.z - this.playerZ;
      const dist = Math.hypot(dx, dz);
      if (dist > range) continue;

      if (dist < 0.4) {
        hitIndices.push(i);
        continue;
      }
      const dot = (dx / dist) * _forward.x + (dz / dist) * _forward.z;
      if (dot >= minDot) {
        hitIndices.push(i);
      }
    }

    // Kill struck enemies (from highest index down so splice stays valid)
    for (let k = hitIndices.length - 1; k >= 0; k--) {
      this.killEnemyAtIndex(hitIndices[k]);
    }
  }

  private killEnemyAtIndex(index: number): void {
    const enemy = this.enemies[index];
    if (!enemy) return;

    const groundY = groundHeightAt(enemy.x, enemy.z);
    this.spawnWoodSplinters(enemy.x, groundY + 1.25, enemy.z);
    this.scene.remove(enemy.model.group);
    this.enemies.splice(index, 1);

    this.kills += 1;
    this.waveKilled += 1;
    this.killMarkerAt = performance.now();
    this.audio.playEnemyKill();

    const cfg = getWaveConfig(this.wave);
    if (this.waveKilled >= cfg.totalEnemies && this.enemies.length === 0) {
      this.waveBreakTimer = 2.6;
      this.waveBannerText = `Wave ${this.wave} Cleared!`;
      this.waveBannerTimer = 2.4;
    }
  }

  private spawnEnemy(): void {
    const cfg = getWaveConfig(this.wave);
    if (this.waveSpawned >= cfg.totalEnemies || this.enemies.length >= cfg.maxConcurrent) {
      return;
    }

    // Pick a spawn point around the player at 24m..36m inside arena
    let sx = 0;
    let sz = 0;
    for (let attempt = 0; attempt < 10; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 22 + Math.random() * 14;
      sx = THREE.MathUtils.clamp(
        this.playerX + Math.cos(angle) * dist,
        -(ARENA_RADIUS - 4),
        ARENA_RADIUS - 4
      );
      sz = THREE.MathUtils.clamp(
        this.playerZ + Math.sin(angle) * dist,
        -(ARENA_RADIUS - 4),
        ARENA_RADIUS - 4
      );
      if (Math.hypot(sx - this.playerX, sz - this.playerZ) > 16) break;
    }

    const id = this.nextEnemyId++;
    const model = createTungTungSahurModel(this.sahurAssets, id);
    const sy = groundHeightAt(sx, sz);
    model.group.position.set(sx, sy, sz);
    this.scene.add(model.group);

    this.enemies.push({
      id,
      model,
      x: sx,
      z: sz,
      vx: 0,
      vz: 0,
      yaw: Math.atan2(this.playerX - sx, this.playerZ - sz),
      walkPhase: Math.random() * Math.PI * 2,
      attackTimer: 0.35,
      windupTimer: 0,
      isWindingUp: false,
      chantTimer: 0.1 + Math.random() * 0.45,
      chantStep: Math.floor(Math.random() * 4),
      speedJitter: 0.92 + Math.random() * 0.18,
    });

    this.waveSpawned += 1;
  }

  private spawnWoodSplinters(x: number, y: number, z: number): void {
    const count = 14;
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.splinterGeo, this.splinterMat);
      mesh.position.set(
        x + (Math.random() - 0.5) * 0.35,
        y + (Math.random() - 0.5) * 0.55,
        z + (Math.random() - 0.5) * 0.35
      );
      const s = 0.6 + Math.random() * 0.9;
      mesh.scale.set(s, s, s);
      this.scene.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 5.0;
      this.splinters.push({
        mesh,
        vx: Math.cos(angle) * spd,
        vy: 2.2 + Math.random() * 4.5,
        vz: Math.sin(angle) * spd,
        rx: (Math.random() - 0.5) * 12,
        ry: (Math.random() - 0.5) * 12,
        life: 0.75 + Math.random() * 0.35,
        maxLife: 1.1,
      });
    }
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3): void {
    const geo = new THREE.BufferGeometry().setFromPoints([start.clone(), end.clone()]);
    const line = new THREE.Line(geo, this.tracerMat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.065 });
  }

  private clearActiveEnemies(): void {
    for (const e of this.enemies) {
      this.scene.remove(e.model.group);
    }
    this.enemies = [];
  }

  private clearParticles(): void {
    for (const p of this.splinters) {
      this.scene.remove(p.mesh);
    }
    this.splinters = [];
    for (const t of this.tracers) {
      this.scene.remove(t.line);
      t.line.geometry.dispose();
    }
    this.tracers = [];
  }

  private resolveCircleColliders(
    x: number,
    z: number,
    actorRadius: number,
    colliders: ObstacleCollider[]
  ): { x: number; z: number } {
    let rx = x;
    let rz = z;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      const dx = rx - c.x;
      const dz = rz - c.z;
      const minDist = actorRadius + c.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const push = minDist - dist;
        rx += (dx / dist) * push;
        rz += (dz / dist) * push;
      }
    }
    // Keep within natural forest perimeter
    const distFromCenter = Math.hypot(rx, rz);
    if (distFromCenter > ARENA_RADIUS - actorRadius) {
      const scale = (ARENA_RADIUS - actorRadius) / distFromCenter;
      rx *= scale;
      rz *= scale;
    }
    return { x: rx, z: rz };
  }

  private startLoop(): void {
    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        this.frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (this.disposed || !this.renderer) return;
      const dt = Math.min(0.05, this.clock.getDelta());
      this.update(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    this.clock.start();
    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private update(dt: number): void {
    const elapsed = this.clock.elapsedTime;

    // Gentle drift of forest mist motes in all states
    this.forest.motes.rotation.y += dt * 0.015;

    if (this.phase === 'title') {
      // Atmospheric idle camera pan in the moonlit clearing
      this.camera.position.set(
        Math.sin(elapsed * 0.14) * 1.4,
        1.78 + Math.sin(elapsed * 0.5) * 0.04,
        Math.cos(elapsed * 0.14) * 1.4
      );
      this.camera.lookAt(0, 1.55, -14);
      this.flashlight.intensity = 4.6 + Math.sin(elapsed * 7.5) * 0.18;

      for (let i = 0; i < this.previewEnemies.length; i++) {
        const pe = this.previewEnemies[i];
        pe.bodyPivot.rotation.z = Math.sin(elapsed * 2.1 + i) * 0.05;
        pe.rightArm.rotation.x = -0.35 + Math.sin(elapsed * 3.0 + i) * 0.12;
      }
      return;
    }

    if (this.phase !== 'playing') {
      return;
    }

    this.elapsedSeconds += dt;
    this.globalChantCountThisFrame = 0;

    // Keyboard look fallback (Q/E or ArrowLeft/ArrowRight)
    if (this.keys['KeyQ'] || this.keys['ArrowLeft']) this.yaw += 2.1 * dt;
    if (this.keys['KeyE'] || this.keys['ArrowRight']) this.yaw -= 2.1 * dt;

    // Player movement
    const isSprinting = Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight']);
    const moveSpeed = isSprinting ? 8.2 : 5.4;

    let moveForward = 0;
    let moveStrafe = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) moveForward += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) moveForward -= 1;
    if (this.keys['KeyA']) moveStrafe -= 1;
    if (this.keys['KeyD']) moveStrafe += 1;

    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    _vec3A.set(0, 0, 0);
    _vec3A.addScaledVector(_forward, moveForward);
    _vec3A.addScaledVector(_right, moveStrafe);

    const isMoving = _vec3A.lengthSq() > 0.01;
    if (isMoving) {
      _vec3A.normalize().multiplyScalar(moveSpeed * dt);
      const nextPos = this.resolveCircleColliders(
        this.playerX + _vec3A.x,
        this.playerZ + _vec3A.z,
        0.55,
        this.forest.colliders
      );
      this.playerX = nextPos.x;
      this.playerZ = nextPos.z;
      this.bobPhase += dt * (isSprinting ? 13 : 9);
    }

    // Jump & terrain height following
    const groundY = groundHeightAt(this.playerX, this.playerZ);
    if (this.keys['Space'] && this.isGrounded) {
      this.playerVy = 6.2;
      this.isGrounded = false;
    }
    if (!this.isGrounded) {
      this.playerVy -= 17.5 * dt;
      this.playerY += this.playerVy * dt;
      if (this.playerY <= groundY + 1.72) {
        this.playerY = groundY + 1.72;
        this.playerVy = 0;
        this.isGrounded = true;
      }
    } else {
      this.playerY = THREE.MathUtils.damp(this.playerY, groundY + 1.72, 14, dt);
    }

    // Camera transform + subtle walk bob + hit flinch
    const bobOffset = isMoving && this.isGrounded ? Math.sin(this.bobPhase) * 0.055 : 0;
    this.cameraFlinch = THREE.MathUtils.damp(this.cameraFlinch, 0, 12, dt);
    this.camera.position.set(this.playerX, this.playerY + bobOffset, this.playerZ);
    _euler.set(
      this.pitch + this.recoilOffset * 0.35 + this.cameraFlinch * 0.08,
      this.yaw,
      this.cameraFlinch * 0.06,
      'YXZ'
    );
    this.camera.quaternion.setFromEuler(_euler);

    // Weapon cooldown, automatic fire & reload
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        const key = this.activeWeapon as 'assault_rifle' | 'pistol';
        this.ammo[key] = WEAPONS[this.activeWeapon].magSize;
      }
    } else if (this.isFiringHeld && WEAPONS[this.activeWeapon].automatic) {
      this.tryAttack();
    }

    // Muzzle flash decay
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) {
        this.muzzleFlashLight.intensity = 0;
      }
    }

    // First-person weapon viewmodel animation (bob, recoil, melee swing, reload dip)
    this.recoilOffset = THREE.MathUtils.damp(this.recoilOffset, 0, 16, dt);
    const activeModel = this.weaponRig.models[this.activeWeapon];
    const swayX = isMoving ? Math.cos(this.bobPhase * 0.5) * 0.012 : Math.sin(elapsed * 1.4) * 0.003;
    const swayY = isMoving ? Math.abs(Math.sin(this.bobPhase)) * -0.014 : Math.cos(elapsed * 1.8) * 0.003;

    if (this.activeWeapon === 'assault_rifle' || this.activeWeapon === 'pistol') {
      const baseZ = this.activeWeapon === 'assault_rifle' ? -0.42 : -0.44;
      const baseY = this.activeWeapon === 'assault_rifle' ? -0.22 : -0.21;
      const reloadDip = this.isReloading ? -0.14 : 0;
      activeModel.position.set(
        (this.activeWeapon === 'assault_rifle' ? 0.24 : 0.23) + swayX,
        baseY + swayY + reloadDip,
        baseZ + this.recoilOffset * 0.5
      );
      activeModel.rotation.set(this.recoilOffset * 1.6, 0, this.isReloading ? -0.35 : 0);
    } else {
      // Melee swing animation for baseball bat & knife
      let swingT = 0;
      if (this.meleeSwingTimer > 0) {
        this.meleeSwingTimer = Math.max(0, this.meleeSwingTimer - dt);
        swingT = Math.sin((1 - this.meleeSwingTimer / this.meleeSwingDuration) * Math.PI);
      }
      if (this.activeWeapon === 'baseball_bat') {
        activeModel.position.set(0.32 + swayX - swingT * 0.28, -0.34 + swayY + swingT * 0.08, -0.46 - swingT * 0.15);
        activeModel.rotation.set(-0.42 - swingT * 1.25, 0.2 + swingT * 0.9, 0.26 + swingT * 0.8);
      } else {
        activeModel.position.set(0.27 + swayX - swingT * 0.18, -0.25 + swayY + swingT * 0.05, -0.44 - swingT * 0.22);
        activeModel.rotation.set(-0.68 - swingT * 0.9, -0.35 + swingT * 0.7, 0.25 + swingT * 0.45);
      }
    }

    // Wave spawning & progression
    const waveCfg = getWaveConfig(this.wave);
    if (this.waveBannerTimer > 0) {
      this.waveBannerTimer -= dt;
      if (this.waveBannerTimer <= 0) {
        this.waveBannerText = null;
      }
    }

    if (this.waveBreakTimer > 0) {
      this.waveBreakTimer -= dt;
      if (this.waveBreakTimer <= 0) {
        this.beginWave(this.wave + 1);
      }
    } else if (this.waveSpawned < waveCfg.totalEnemies) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnEnemy();
        this.spawnTimer = waveCfg.spawnInterval;
      }
    }

    // Update chasing Tung Tung Sahur entities
    let nearestDist = 999;
    this.updateEnemies(dt, waveCfg.moveSpeed, waveCfg.attackCooldown, (d) => {
      if (d < nearestDist) nearestDist = d;
    });

    // Horror flashlight flicker when a Tung Tung Sahur gets very close
    if (!this.flashlightOn) {
      this.flashlight.intensity = 0;
    } else if (nearestDist < 7.5) {
      const flicker = Math.sin(elapsed * 38) * Math.cos(elapsed * 23) > 0.35 ? 2.1 : 5.2;
      this.flashlight.intensity = flicker;
    } else {
      this.flashlight.intensity = 5.2;
    }

    this.audio.updateAmbience(nearestDist);

    // Update wood splinters & bullet tracers
    this.updateParticles(dt);

    // Periodic HUD sync (15 Hz) so React HUD stays crisp without per-frame re-renders
    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.065) {
      this.hudSyncTimer = 0;
      this.emitHud(nearestDist);
    }
  }

  private updateEnemies(
    dt: number,
    baseSpeed: number,
    attackCooldown: number,
    onDist: (d: number) => void
  ): void {
    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      const toPlayerX = this.playerX - e.x;
      const toPlayerZ = this.playerZ - e.z;
      const dist = Math.hypot(toPlayerX, toPlayerZ);
      onDist(dist);

      const dirX = dist > 0.001 ? toPlayerX / dist : 0;
      const dirZ = dist > 0.001 ? toPlayerZ / dist : 1;

      // Separation force from sibling Tung Tung Sahurs
      let sepX = 0;
      let sepZ = 0;
      for (let j = 0; j < this.enemies.length; j++) {
        if (i === j) continue;
        const other = this.enemies[j];
        const sx = e.x - other.x;
        const sz = e.z - other.z;
        const sd = Math.hypot(sx, sz);
        if (sd > 0.001 && sd < 1.65) {
          const push = (1.65 - sd) / 1.65;
          sepX += (sx / sd) * push * 1.8;
          sepZ += (sz / sd) * push * 1.8;
        }
      }

      // Steer around nearby trees/boulders smoothly
      let avoidX = 0;
      let avoidZ = 0;
      for (let c = 0; c < this.forest.colliders.length; c++) {
        const col = this.forest.colliders[c];
        const ox = e.x - col.x;
        const oz = e.z - col.z;
        const od = Math.hypot(ox, oz);
        const safeR = col.radius + 1.25;
        if (od < safeR && od > 0.001) {
          const strength = (safeR - od) / safeR;
          avoidX += (ox / od) * strength * 3.0;
          avoidZ += (oz / od) * strength * 3.0;
        }
      }

      // Chase movement until within strike range
      const strikeRange = 1.85;
      if (dist > strikeRange) {
        const steerX = dirX + sepX + avoidX;
        const steerZ = dirZ + sepZ + avoidZ;
        const steerLen = Math.hypot(steerX, steerZ) || 1;
        const spd = baseSpeed * e.speedJitter;
        e.vx = (steerX / steerLen) * spd;
        e.vz = (steerZ / steerLen) * spd;

        const resolved = this.resolveCircleColliders(
          e.x + e.vx * dt,
          e.z + e.vz * dt,
          0.46,
          this.forest.colliders
        );
        e.x = resolved.x;
        e.z = resolved.z;
      }

      // Smoothly face player
      const targetYaw = Math.atan2(dirX, dirZ);
      let diff = targetYaw - e.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      e.yaw += diff * Math.min(1, dt * 10);

      // Update mesh position & menacing run animation
      const gy = groundHeightAt(e.x, e.z);
      e.walkPhase += dt * (dist > strikeRange ? baseSpeed * 2.5 : 3.0);
      const bounce = Math.abs(Math.sin(e.walkPhase)) * 0.08;
      e.model.group.position.set(e.x, gy + bounce, e.z);
      e.model.group.rotation.y = e.yaw;

      const stride = dist > strikeRange ? Math.sin(e.walkPhase) * 0.72 : 0;
      e.model.leftLeg.rotation.x = stride;
      e.model.rightLeg.rotation.x = -stride;
      e.model.leftArm.rotation.x = -stride * 0.85;
      e.model.bodyPivot.rotation.z = Math.sin(e.walkPhase) * 0.065;

      // Attack / Hit logic (1 hit = -1 HP from player)
      e.attackTimer = Math.max(0, e.attackTimer - dt);
      if (e.isWindingUp) {
        e.windupTimer -= dt;
        // Raise bat overhead during windup, then slam down
        e.model.rightArm.rotation.x = -2.2 + (1 - Math.max(0, e.windupTimer) / 0.22) * 1.7;
        if (e.windupTimer <= 0) {
          e.isWindingUp = false;
          e.attackTimer = attackCooldown;
          if (dist <= 2.35 && this.phase === 'playing') {
            this.applyPlayerDamage(1);
          }
        }
      } else {
        e.model.rightArm.rotation.x = -0.45 + stride * 0.65;
        if (dist <= 2.0 && e.attackTimer <= 0) {
          e.isWindingUp = true;
          e.windupTimer = 0.22;
        }
      }

      // Spatialized "Tung! Tung! Tung! Sahur!" rhythmic chant while chasing
      e.chantTimer -= dt;
      if (e.chantTimer <= 0) {
        const cadenceInterval = e.chantStep % 4 === 3 ? 0.68 : 0.34;
        e.chantTimer = cadenceInterval * (0.94 + Math.random() * 0.12);
        if (dist < 40 && this.globalChantCountThisFrame < 2) {
          // Stereo pan relative to player's right vector
          const toEnemyX = (e.x - this.playerX) / (dist || 1);
          const toEnemyZ = (e.z - this.playerZ) / (dist || 1);
          const pan = toEnemyX * _right.x + toEnemyZ * _right.z;
          this.audio.playTungTungSahur(dist, pan, e.chantStep);
          this.globalChantCountThisFrame += 1;
        }
        e.chantStep = (e.chantStep + 1) % 4;
      }
    }
  }

  private applyPlayerDamage(amount: number): void {
    this.health = Math.max(0, this.health - amount);
    this.damageFlashAt = performance.now();
    this.cameraFlinch = 1.0;
    this.audio.playPlayerHit();

    if (this.health <= 0) {
      this.phase = 'gameover';
      this.isFiringHeld = false;
      this.weaponRig.root.visible = false;
      if (document.pointerLockElement === this.renderer?.domElement) {
        document.exitPointerLock();
      }
    }
    this.emitHud();
  }

  private updateParticles(dt: number): void {
    for (let i = this.splinters.length - 1; i >= 0; i--) {
      const p = this.splinters[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.splinters.splice(i, 1);
        continue;
      }
      p.vy -= 14.5 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.rx * dt;
      p.mesh.rotation.y += p.ry * dt;
      const shrink = Math.max(0.05, p.life / p.maxLife);
      p.mesh.scale.setScalar(shrink);
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.line);
        t.line.geometry.dispose();
        this.tracers.splice(i, 1);
      }
    }
  }

  private emitHud(nearestDist = 999): void {
    const cfg = getWaveConfig(this.wave);
    this.onHudUpdate({
      phase: this.phase,
      health: this.health,
      maxHealth: this.maxHealth,
      wave: this.wave,
      difficulty: cfg.difficulty,
      enemiesRemaining: Math.max(0, cfg.totalEnemies - this.waveKilled),
      enemiesTotalInWave: cfg.totalEnemies,
      kills: this.kills,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      elapsedSeconds: Math.floor(this.elapsedSeconds),
      activeWeapon: this.activeWeapon,
      ammo: { ...this.ammo },
      isReloading: this.isReloading,
      reloadProgress:
        this.isReloading && WEAPONS[this.activeWeapon].reloadDuration > 0
          ? 1 - this.reloadTimer / WEAPONS[this.activeWeapon].reloadDuration
          : 0,
      flashlightOn: this.flashlightOn,
      pointerLocked: this.pointerLocked,
      waveBannerText: this.waveBannerText,
      damageFlashAt: this.damageFlashAt,
      killMarkerAt: this.killMarkerAt,
      nearestEnemyDistance: nearestDist,
      muted: this.audio.isMuted(),
      webglError: this.webglError,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);

    if (this.renderer) {
      const canvas = this.renderer.domElement;
      canvas.removeEventListener('webglcontextlost', this.onContextLost);
      canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
      canvas.removeEventListener('mousedown', this.onMouseDown);
      canvas.removeEventListener('contextmenu', this.onContextMenu);
      if (canvas.parentElement === this.container) {
        this.container.removeChild(canvas);
      }
      this.renderer.dispose();
    }

    this.clearActiveEnemies();
    this.clearTitlePreviewEntities();
    this.clearParticles();
    this.splinterGeo.dispose();
    this.splinterMat.dispose();
    this.tracerMat.dispose();
    this.forest?.dispose();
    this.sahurAssets?.dispose();
    this.textures?.dispose();
    this.audio.dispose();
  }
}
