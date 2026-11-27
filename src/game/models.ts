import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';
import { WeaponId } from './types';

export interface ObstacleCollider {
  x: number;
  z: number;
  radius: number;
}

export const ARENA_RADIUS = 56;

export function groundHeightAt(x: number, z: number): number {
  const distFromCenter = Math.hypot(x, z);
  const centerFlat = THREE.MathUtils.smoothstep(distFromCenter, 6, 22);
  const h =
    Math.sin(x * 0.085) * Math.cos(z * 0.085) * 0.75 +
    Math.sin(x * 0.19 + z * 0.14) * 0.28;
  return h * centerFlat;
}

export interface TungTungModelParts {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  hitbox: THREE.Mesh;
}

export interface SharedSahurAssets {
  bodyGeo: THREE.LatheGeometry;
  armGeo: THREE.CylinderGeometry;
  legGeo: THREE.CylinderGeometry;
  footGeo: THREE.BoxGeometry;
  eyeGeo: THREE.SphereGeometry;
  pupilGeo: THREE.SphereGeometry;
  browGeo: THREE.BoxGeometry;
  mouthGeo: THREE.BoxGeometry;
  batGeo: THREE.LatheGeometry;
  hitboxGeo: THREE.CylinderGeometry;
  bodyMat: THREE.MeshStandardMaterial;
  limbMat: THREE.MeshStandardMaterial;
  darkCarveMat: THREE.MeshStandardMaterial;
  eyeWhiteMat: THREE.MeshStandardMaterial;
  pupilMat: THREE.MeshStandardMaterial;
  batMat: THREE.MeshStandardMaterial;
  hitboxMat: THREE.MeshBasicMaterial;
  contactShadowGeo: THREE.PlaneGeometry;
  contactShadowMat: THREE.MeshBasicMaterial;
  dispose: () => void;
}

export function createSharedSahurAssets(textures: ProceduralTextureSet): SharedSahurAssets {
  // Organic carved wooden drum silhouette (height = 1.65m)
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.28, 0.02),
    new THREE.Vector2(0.35, 0.14),
    new THREE.Vector2(0.36, 0.85),
    new THREE.Vector2(0.34, 1.48),
    new THREE.Vector2(0.27, 1.61),
    new THREE.Vector2(0.0, 1.64),
  ];
  const bodyGeo = new THREE.LatheGeometry(pts, 20);
  const armGeo = new THREE.CylinderGeometry(0.055, 0.045, 0.72, 8);
  armGeo.translate(0, -0.34, 0);

  const legGeo = new THREE.CylinderGeometry(0.065, 0.052, 0.76, 8);
  legGeo.translate(0, -0.38, 0);

  const footGeo = new THREE.BoxGeometry(0.14, 0.08, 0.26);
  const eyeGeo = new THREE.SphereGeometry(0.095, 14, 12);
  const pupilGeo = new THREE.SphereGeometry(0.042, 10, 10);
  const browGeo = new THREE.BoxGeometry(0.21, 0.042, 0.08);
  const mouthGeo = new THREE.BoxGeometry(0.28, 0.085, 0.07);

  // Signature Tung Tung Sahur wooden bat
  const batPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.032, 0.02),
    new THREE.Vector2(0.026, 0.28),
    new THREE.Vector2(0.052, 0.65),
    new THREE.Vector2(0.066, 0.96),
    new THREE.Vector2(0.038, 1.04),
    new THREE.Vector2(0.0, 1.06),
  ];
  const batGeo = new THREE.LatheGeometry(batPts, 14);
  const hitboxGeo = new THREE.CylinderGeometry(0.48, 0.48, 2.45, 10);

  const bodyMat = new THREE.MeshStandardMaterial({
    map: textures.sahurWoodMap,
    roughness: 0.68,
    metalness: 0.04,
  });

  const limbMat = new THREE.MeshStandardMaterial({
    color: 0x7a4b29,
    roughness: 0.78,
    metalness: 0.02,
  });

  const darkCarveMat = new THREE.MeshStandardMaterial({
    color: 0x1b0f08,
    roughness: 0.92,
    metalness: 0.0,
  });

  const eyeWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf4f0e4,
    emissive: 0x262218,
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.05,
  });

  const pupilMat = new THREE.MeshStandardMaterial({
    color: 0x09090b,
    roughness: 0.15,
    metalness: 0.1,
  });

  const batMat = new THREE.MeshStandardMaterial({
    color: 0xb7824f,
    roughness: 0.52,
    metalness: 0.05,
  });

  const hitboxMat = new THREE.MeshBasicMaterial({
    visible: false,
  });

  // Soft radial contact shadow canvas
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 64;
  shadowCanvas.height = 64;
  const sctx = shadowCanvas.getContext('2d')!;
  const grad = sctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.68)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 64, 64);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);

  const contactShadowGeo = new THREE.PlaneGeometry(1.3, 1.3);
  contactShadowGeo.rotateX(-Math.PI / 2);
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.65,
  });

  return {
    bodyGeo,
    armGeo,
    legGeo,
    footGeo,
    eyeGeo,
    pupilGeo,
    browGeo,
    mouthGeo,
    batGeo,
    hitboxGeo,
    bodyMat,
    limbMat,
    darkCarveMat,
    eyeWhiteMat,
    pupilMat,
    batMat,
    hitboxMat,
    contactShadowGeo,
    contactShadowMat,
    dispose: () => {
      bodyGeo.dispose();
      armGeo.dispose();
      legGeo.dispose();
      footGeo.dispose();
      eyeGeo.dispose();
      pupilGeo.dispose();
      browGeo.dispose();
      mouthGeo.dispose();
      batGeo.dispose();
      hitboxGeo.dispose();
      bodyMat.dispose();
      limbMat.dispose();
      darkCarveMat.dispose();
      eyeWhiteMat.dispose();
      pupilMat.dispose();
      batMat.dispose();
      hitboxMat.dispose();
      shadowTex.dispose();
      contactShadowGeo.dispose();
      contactShadowMat.dispose();
    },
  };
}

export function createTungTungSahurModel(
  assets: SharedSahurAssets,
  enemyId: number
): TungTungModelParts {
  const group = new THREE.Group();

  // Contact shadow grounding
  const shadow = new THREE.Mesh(assets.contactShadowGeo, assets.contactShadowMat);
  shadow.position.y = 0.03;
  group.add(shadow);

  // Legs pivoted at hip (y = 0.76)
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.16, 0.76, 0);
  const leftLegMesh = new THREE.Mesh(assets.legGeo, assets.limbMat);
  leftLegMesh.castShadow = true;
  const leftFoot = new THREE.Mesh(assets.footGeo, assets.darkCarveMat);
  leftFoot.position.set(0, -0.72, 0.06);
  leftLeg.add(leftLegMesh, leftFoot);
  group.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.16, 0.76, 0);
  const rightLegMesh = new THREE.Mesh(assets.legGeo, assets.limbMat);
  rightLegMesh.castShadow = true;
  const rightFoot = new THREE.Mesh(assets.footGeo, assets.darkCarveMat);
  rightFoot.position.set(0, -0.72, 0.06);
  rightLeg.add(rightLegMesh, rightFoot);
  group.add(rightLeg);

  // Upper drum torso pivoted at waist (y = 0.68)
  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 0.68, 0);
  group.add(bodyPivot);

  const torso = new THREE.Mesh(assets.bodyGeo, assets.bodyMat);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  // Wide eerie eyes on front (+Z)
  const leftEye = new THREE.Mesh(assets.eyeGeo, assets.eyeWhiteMat);
  leftEye.position.set(-0.12, 1.24, 0.30);
  leftEye.scale.set(1, 1.15, 0.68);
  const leftPupil = new THREE.Mesh(assets.pupilGeo, assets.pupilMat);
  leftPupil.position.set(-0.12, 1.24, 0.352);

  const rightEye = new THREE.Mesh(assets.eyeGeo, assets.eyeWhiteMat);
  rightEye.position.set(0.12, 1.24, 0.30);
  rightEye.scale.set(1, 1.15, 0.68);
  const rightPupil = new THREE.Mesh(assets.pupilGeo, assets.pupilMat);
  rightPupil.position.set(0.12, 1.24, 0.352);

  // Furrowed wooden brow ridges
  const leftBrow = new THREE.Mesh(assets.browGeo, assets.darkCarveMat);
  leftBrow.position.set(-0.13, 1.37, 0.32);
  leftBrow.rotation.z = -0.24;

  const rightBrow = new THREE.Mesh(assets.browGeo, assets.darkCarveMat);
  rightBrow.position.set(0.13, 1.37, 0.32);
  rightBrow.rotation.z = 0.24;

  // Carved unsettling kentongan slit mouth
  const mouth = new THREE.Mesh(assets.mouthGeo, assets.darkCarveMat);
  mouth.position.set(0, 0.96, 0.325);
  mouth.scale.set(1, 0.85, 1);

  bodyPivot.add(leftEye, leftPupil, rightEye, rightPupil, leftBrow, rightBrow, mouth);

  // Left arm
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.39, 1.08, 0);
  const leftArmMesh = new THREE.Mesh(assets.armGeo, assets.limbMat);
  leftArmMesh.castShadow = true;
  leftArm.add(leftArmMesh);
  bodyPivot.add(leftArm);

  // Right arm holding the signature wooden bat!
  const rightArm = new THREE.Group();
  rightArm.position.set(0.39, 1.08, 0);
  const rightArmMesh = new THREE.Mesh(assets.armGeo, assets.limbMat);
  rightArmMesh.castShadow = true;
  const bat = new THREE.Mesh(assets.batGeo, assets.batMat);
  bat.position.set(0.02, -0.66, 0.08);
  bat.rotation.x = Math.PI * 0.42;
  bat.castShadow = true;
  rightArm.add(rightArmMesh, bat);
  bodyPivot.add(rightArm);

  // Dedicated raycast hitbox for 100% reliable 1-shot hit detection
  const hitbox = new THREE.Mesh(assets.hitboxGeo, assets.hitboxMat);
  hitbox.position.set(0, 1.24, 0);
  hitbox.layers.set(1);
  hitbox.userData.enemyId = enemyId;
  group.add(hitbox);

  group.traverse((child) => {
    child.userData.enemyId = enemyId;
  });

  return {
    group,
    bodyPivot,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    hitbox,
  };
}

export interface WeaponViewModelRig {
  root: THREE.Group;
  models: Record<WeaponId, THREE.Group>;
  muzzlePoint: THREE.Object3D;
}

export function createWeaponViewModels(): WeaponViewModelRig {
  const root = new THREE.Group();

  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: 0x262930,
    metalness: 0.78,
    roughness: 0.32,
  });
  const brushedSteelMat = new THREE.MeshStandardMaterial({
    color: 0x8e96a3,
    metalness: 0.9,
    roughness: 0.22,
  });
  const polymerMat = new THREE.MeshStandardMaterial({
    color: 0x15171c,
    metalness: 0.1,
    roughness: 0.82,
  });
  const redDotMat = new THREE.MeshStandardMaterial({
    color: 0xff2b2b,
    emissive: 0xff1e1e,
    emissiveIntensity: 2.2,
    roughness: 0.1,
  });
  const tritiumMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });
  const batWoodMat = new THREE.MeshStandardMaterial({
    color: 0x9f6b3c,
    metalness: 0.04,
    roughness: 0.44,
  });
  const gripTapeMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    metalness: 0.05,
    roughness: 0.9,
  });

  // 1. Assault Rifle
  const rifle = new THREE.Group();
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.085, 0.34), gunmetalMat);
  const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.068, 0.28), polymerMat);
  handguard.position.set(0, 0.008, -0.31);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.014, 0.26, 10), brushedSteelMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.012, -0.52);
  const muzzleBrake = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.017, 0.05, 10), gunmetalMat);
  muzzleBrake.rotation.x = Math.PI / 2;
  muzzleBrake.position.set(0, 0.012, -0.65);
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.19, 0.075), polymerMat);
  mag.position.set(0, -0.12, -0.09);
  mag.rotation.x = 0.2;
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.13, 0.055), polymerMat);
  grip.position.set(0, -0.09, 0.08);
  grip.rotation.x = 0.32;
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.095, 0.22), polymerMat);
  stock.position.set(0, -0.012, 0.26);
  const opticHousing = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.048, 0.08), gunmetalMat);
  opticHousing.position.set(0, 0.066, -0.02);
  const redDot = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 8), redDotMat);
  redDot.position.set(0, 0.068, -0.02);
  rifle.add(receiver, handguard, barrel, muzzleBrake, mag, grip, stock, opticHousing, redDot);
  rifle.position.set(0.24, -0.22, -0.42);

  // 2. Pistol
  const pistol = new THREE.Group();
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.048, 0.24), brushedSteelMat);
  slide.position.set(0, 0.02, -0.04);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.032, 0.21), polymerMat);
  frame.position.set(0, -0.018, -0.03);
  const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.125, 0.056), polymerMat);
  pGrip.position.set(0, -0.085, 0.045);
  pGrip.rotation.x = 0.24;
  const pBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.04, 10), gunmetalMat);
  pBarrel.rotation.x = Math.PI / 2;
  pBarrel.position.set(0, 0.02, -0.17);
  const sightFront = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.012, 0.012), tritiumMat);
  sightFront.position.set(0, 0.05, -0.14);
  pistol.add(slide, frame, pGrip, pBarrel, sightFront);
  pistol.position.set(0.23, -0.21, -0.44);

  // 3. Baseball Bat
  const batGroup = new THREE.Group();
  const bPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.022, 0.02),
    new THREE.Vector2(0.018, 0.24),
    new THREE.Vector2(0.038, 0.56),
    new THREE.Vector2(0.044, 0.80),
    new THREE.Vector2(0.024, 0.86),
    new THREE.Vector2(0.0, 0.87),
  ];
  const batBody = new THREE.Mesh(new THREE.LatheGeometry(bPts, 16), batWoodMat);
  const batGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.023, 0.22, 12), gripTapeMat);
  batGrip.position.y = 0.12;
  const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.025, 12), brushedSteelMat);
  pommel.position.y = 0.01;
  batGroup.add(batBody, batGrip, pommel);
  batGroup.position.set(0.32, -0.34, -0.46);
  batGroup.rotation.set(-0.42, 0.2, 0.26);

  // 4. Combat Knife
  const knifeGroup = new THREE.Group();
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, 0);
  bladeShape.lineTo(0.034, 0.01);
  bladeShape.lineTo(0.026, 0.18);
  bladeShape.lineTo(0.004, 0.24);
  bladeShape.lineTo(-0.004, 0.17);
  bladeShape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.006,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.002,
    bevelThickness: 0.002,
  });
  bladeGeo.center();
  const blade = new THREE.Mesh(bladeGeo, brushedSteelMat);
  blade.position.set(0, 0.18, 0);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.016, 0.026), gunmetalMat);
  guard.position.set(0, 0.06, 0);
  const kGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.13, 10), gripTapeMat);
  kGrip.position.set(0, -0.01, 0);
  const kPommel = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.017, 0.02, 10), brushedSteelMat);
  kPommel.position.set(0, -0.08, 0);
  knifeGroup.add(blade, guard, kGrip, kPommel);
  knifeGroup.position.set(0.27, -0.25, -0.44);
  knifeGroup.rotation.set(-0.68, -0.35, 0.25);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0.24, -0.19, -1.08);
  root.add(rifle, pistol, batGroup, knifeGroup, muzzlePoint);

  const models: Record<WeaponId, THREE.Group> = {
    assault_rifle: rifle,
    pistol,
    baseball_bat: batGroup,
    knife: knifeGroup,
  };

  Object.values(models).forEach((m) => {
    m.visible = false;
  });
  rifle.visible = true;

  return { root, models, muzzlePoint };
}

export interface ForestEnvironmentAssets {
  colliders: ObstacleCollider[];
  motes: THREE.Points;
  dispose: () => void;
}

export function createForestEnvironment(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean
): ForestEnvironmentAssets {
  const disposables: { dispose: () => void }[] = [];
  const colliders: ObstacleCollider[] = [];

  // 1. Terrain Plane (180m x 180m)
  const terrainGeo = new THREE.PlaneGeometry(180, 180, 88, 88);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, groundHeightAt(x, z));
  }
  terrainGeo.computeVertexNormals();
  const terrainMat = new THREE.MeshStandardMaterial({
    map: textures.groundMap,
    bumpMap: textures.groundBump,
    bumpScale: 0.25,
    roughness: 0.94,
    metalness: 0.02,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = !isSoftwareGl;
  scene.add(terrain);
  disposables.push(terrainGeo, terrainMat);

  // 2. Moon & Starry Midnight Sky
  const moonGeo = new THREE.SphereGeometry(4.2, 20, 20);
  const moonMat = new THREE.MeshBasicMaterial({
    color: 0xdbeafe,
    fog: false,
  });
  const moon = new THREE.Mesh(moonGeo, moonMat);
  moon.position.set(-48, 68, -72);
  scene.add(moon);
  disposables.push(moonGeo, moonMat);

  const starCount = 450;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.42;
    const r = 115;
    starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    starPos[i * 3 + 1] = Math.cos(phi) * r * 0.8 + 14;
    starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xcbd5e1,
    size: 0.45,
    fog: false,
    transparent: true,
    opacity: 0.72,
  });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);
  disposables.push(starGeo, starMat);

  // 3. Instanced Pine Trees (Playable forest + Dense outer perimeter ring)
  interface TreePlacement {
    x: number;
    y: number;
    z: number;
    scale: number;
    rotY: number;
    tint: number;
  }
  const treePlacements: TreePlacement[] = [];

  // Deterministic pseudo-random helper for balanced forest layout
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Interior trees (keep center 7.5m spawn clearing open!)
  for (let i = 0; i < 115; i++) {
    const r = 8.5 + Math.sqrt(rand()) * (ARENA_RADIUS - 10);
    const angle = rand() * Math.PI * 2;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;

    // Avoid overlapping existing trees too closely
    let tooClose = false;
    for (const c of colliders) {
      if (Math.hypot(x - c.x, z - c.z) < 4.2) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const scale = 0.85 + rand() * 0.45;
    treePlacements.push({
      x,
      y: groundHeightAt(x, z),
      z,
      scale,
      rotY: rand() * Math.PI * 2,
      tint: 0.82 + rand() * 0.34,
    });
    colliders.push({ x, z, radius: 0.55 * scale });
  }

  // Dense outer forest perimeter (56m to 82m)
  for (let i = 0; i < 165; i++) {
    const r = ARENA_RADIUS + 1.5 + rand() * 24;
    const angle = (i / 165) * Math.PI * 2 + (rand() - 0.5) * 0.08;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    const scale = 1.05 + rand() * 0.55;
    treePlacements.push({
      x,
      y: groundHeightAt(x, z),
      z,
      scale,
      rotY: rand() * Math.PI * 2,
      tint: 0.72 + rand() * 0.3,
    });
  }

  const treeCount = treePlacements.length;
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.42, 4.4, 8);
  trunkGeo.translate(0, 2.2, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    map: textures.barkMap,
    roughness: 0.92,
    metalness: 0.02,
  });

  const foliageTier1Geo = new THREE.ConeGeometry(2.35, 3.8, 8);
  foliageTier1Geo.translate(0, 4.6, 0);
  const foliageTier2Geo = new THREE.ConeGeometry(1.85, 3.4, 8);
  foliageTier2Geo.translate(0, 6.7, 0);
  const foliageTier3Geo = new THREE.ConeGeometry(1.25, 2.9, 8);
  foliageTier3Geo.translate(0, 8.6, 0);

  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0x162b1c,
    roughness: 0.88,
    metalness: 0.02,
  });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const tier1Inst = new THREE.InstancedMesh(foliageTier1Geo, foliageMat, treeCount);
  const tier2Inst = new THREE.InstancedMesh(foliageTier2Geo, foliageMat, treeCount);
  const tier3Inst = new THREE.InstancedMesh(foliageTier3Geo, foliageMat, treeCount);

  trunkInst.castShadow = !isSoftwareGl;
  trunkInst.receiveShadow = !isSoftwareGl;
  tier1Inst.castShadow = !isSoftwareGl;
  tier2Inst.castShadow = !isSoftwareGl;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  for (let i = 0; i < treeCount; i++) {
    const t = treePlacements[i];
    dummy.position.set(t.x, t.y - 0.15, t.z);
    dummy.rotation.set(0, t.rotY, 0);
    dummy.scale.set(t.scale, t.scale, t.scale);
    dummy.updateMatrix();

    trunkInst.setMatrixAt(i, dummy.matrix);
    tier1Inst.setMatrixAt(i, dummy.matrix);
    tier2Inst.setMatrixAt(i, dummy.matrix);
    tier3Inst.setMatrixAt(i, dummy.matrix);

    color.setRGB(0.08 * t.tint, 0.18 * t.tint, 0.11 * t.tint);
    tier1Inst.setColorAt(i, color);
    tier2Inst.setColorAt(i, color);
    tier3Inst.setColorAt(i, color);
  }

  trunkInst.computeBoundingSphere();
  tier1Inst.computeBoundingSphere();
  tier2Inst.computeBoundingSphere();
  tier3Inst.computeBoundingSphere();
  scene.add(trunkInst, tier1Inst, tier2Inst, tier3Inst);
  disposables.push(
    trunkGeo,
    trunkMat,
    foliageTier1Geo,
    foliageTier2Geo,
    foliageTier3Geo,
    foliageMat
  );

  // 4. Instanced Forest Boulders
  const rockGeo = new THREE.DodecahedronGeometry(1.0, 1);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x30363d,
    roughness: 0.9,
    metalness: 0.06,
  });
  const rockPlacements: { x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number }[] = [];
  for (let i = 0; i < 42; i++) {
    const r = 10 + rand() * (ARENA_RADIUS - 12);
    const angle = rand() * Math.PI * 2;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    let tooClose = false;
    for (const c of colliders) {
      if (Math.hypot(x - c.x, z - c.z) < 3.2) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    const sx = 0.8 + rand() * 0.95;
    const sy = 0.55 + rand() * 0.65;
    const sz = 0.8 + rand() * 0.95;
    rockPlacements.push({
      x,
      y: groundHeightAt(x, z),
      z,
      sx,
      sy,
      sz,
      ry: rand() * Math.PI * 2,
    });
    colliders.push({ x, z, radius: Math.max(sx, sz) * 0.85 });
  }
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockPlacements.length);
  rockInst.castShadow = !isSoftwareGl;
  rockInst.receiveShadow = !isSoftwareGl;
  for (let i = 0; i < rockPlacements.length; i++) {
    const rk = rockPlacements[i];
    dummy.position.set(rk.x, rk.y + rk.sy * 0.3, rk.z);
    dummy.rotation.set(rand() * 0.3, rk.ry, rand() * 0.3);
    dummy.scale.set(rk.sx, rk.sy, rk.sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  }
  rockInst.computeBoundingSphere();
  scene.add(rockInst);
  disposables.push(rockGeo, rockMat);

  // 5. Drifting Night Forest Mist Motes
  const moteCount = 260;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 90;
    motePos[i * 3 + 1] = 0.5 + Math.random() * 6.5;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 90;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0x94a3b8,
    size: 0.14,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  scene.add(motes);
  disposables.push(moteGeo, moteMat);

  return {
    colliders,
    motes,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
