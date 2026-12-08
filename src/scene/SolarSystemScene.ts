import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

import {
  BodyId,
  CameraPreset,
  CITIES,
  MOON_INCLINATION_DEG,
  PLANET_DATA,
  SimMode,
  SOLAR_PLANET_KEYS,
} from '../astronomy/constants';
import {
  computeLunarState,
  computePlanetPosition,
  formatTurkishDate,
  getEquinoxDayOfYear,
  julianDateToDate,
} from '../astronomy/ephemeris';
import { CONSTELLATIONS, raDecToEclipticVec3 } from '../astronomy/constellations';
import { AppState, CosmosSubView, store } from '../state/store';
import {
  createAuroraMaterial,
  createCinematicSkyboxMaterial,
  createEarthAtmosphereMaterial,
  createEarthDayNightMaterial,
  createMilkyWayDiscMaterial,
  createPlanetAtmosphereMaterial,
  createSaturnRingShadowMaterial,
  createSpiralDustDiscMaterial,
  createSunPlasmaMaterial,
  createTwinklingStarsMaterial,
} from './shaders';
import {
  createCoronaGlowTexture,
  createDetailedPlanetTexture,
  createEarthFallbackTexture,
  createEarthNightLightsTexture,
  createLensFlareTexture,
  createMilkyWaySkyboxTexture,
  createPlanetBumpTexture,
  createSaturnRingTexture,
  createSpiralGalaxySpriteTexture,
  createUranusRingTexture,
  TEXTURE_URLS,
} from './textures';
import { buildTellurionHardware, TellurionParts } from './TellurionAssembly';
import { ObservatoryAudio } from './audio';

interface PlanetRig {
  key: BodyId;
  rootGroup: THREE.Group;
  tiltGroup: THREE.Group;
  mesh: THREE.Mesh;
  orbitLine: THREE.LineLoop;
  trailLine: THREE.Line;
}

interface GalileanMoon {
  pivot: THREE.Group;
  speed: number;
  phase: number;
}

interface LabelEntry {
  element: HTMLDivElement;
  target: THREE.Object3D;
  yOffset: number;
  visibleIn: SimMode[];
  cosmosViews?: CosmosSubView[];
}

interface VolumetricRibbon {
  mesh: THREE.Mesh;
  positions: Float32Array;
  segments: number;
  halfWidth: number;
}

interface CosmosPlanetHelix {
  key: BodyId;
  mesh: THREE.Mesh;
  orbitRadius: number;
  angularSpeed: number;
  phase: number;
  ribbon: VolumetricRibbon;
}

interface HubbleGalaxyItem {
  sprite: THREE.Sprite;
  dir: THREE.Vector3;
  baseProgress: number;
  baseScale: number;
}

export class SolarSystemScene {
  private container: HTMLElement;
  private labelsContainer: HTMLElement;
  private audio: ObservatoryAudio;

  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private renderer!: THREE.WebGLRenderer;
  private composer!: EffectComposer;
  private bloomPass!: UnrealBloomPass;
  private controls!: OrbitControls;
  private clock = new THREE.Clock();

  private sunMesh!: THREE.Mesh;
  private sunPlasmaMat!: THREE.ShaderMaterial;
  private sunCoronaSprite!: THREE.Sprite;
  private sunLensFlareSprite!: THREE.Sprite;
  private sunProminencesGroup!: THREE.Group;
  private skyboxMat!: THREE.ShaderMaterial;
  private starsMat!: THREE.ShaderMaterial;
  private constellationsGroup!: THREE.Group;
  private tellurion!: TellurionParts;

  private mainArmGroup!: THREE.Group;
  private earthSystemGroup!: THREE.Group;
  private earthTiltGroup!: THREE.Group;
  private earthMesh!: THREE.Mesh;
  private earthShaderMat!: THREE.ShaderMaterial;
  private earthCloudsMesh!: THREE.Mesh;
  private earthAtmoMesh!: THREE.Mesh;
  private auroraGroup!: THREE.Group;
  private auroraMat!: THREE.ShaderMaterial;
  private tropicsGroup!: THREE.Group;
  private subsolarMarker!: THREE.Mesh;
  private solarRaysGroup!: THREE.Group;
  private eclipseConeGroup!: THREE.Group;
  private eclipseUmbraMat!: THREE.MeshBasicMaterial;
  private eclipsePenumbraMat!: THREE.MeshBasicMaterial;
  private cityPinGroup!: THREE.Group;

  private moonOrbitGroup!: THREE.Group;
  private moonMesh!: THREE.Mesh;
  private moonMaterial!: THREE.MeshStandardMaterial;

  private issOrbitGroup!: THREE.Group;
  private issCraftGroup!: THREE.Group;
  private halleyGroup!: THREE.Group;
  private halleyIonTail!: THREE.Mesh;
  private halleyDustTail!: THREE.Mesh;

  private solarSystemGroup!: THREE.Group;
  private eclipticDustMesh!: THREE.Mesh;
  private dustDiscMat!: THREE.ShaderMaterial;
  private earthOrbitLine!: THREE.LineLoop;
  private earthTrailLine!: THREE.Line;
  private saturnRingMat: THREE.ShaderMaterial | null = null;
  private galileanMoons: GalileanMoon[] = [];
  private asteroidBelt!: THREE.InstancedMesh;
  private comparisonGroup!: THREE.Group;
  private comparisonEarthMat: THREE.MeshStandardMaterial | null = null;
  private comparisonMats = new Map<BodyId, THREE.MeshStandardMaterial>();
  private comparisonClickables: THREE.Mesh[] = [];

  // 4th Mode: Galactic Wave Journey & Hubble Expanding Universe ("Kozmik Akış")
  private cosmosGroup!: THREE.Group;
  private cosmosWaveSystemGroup!: THREE.Group;
  private cosmosMilkyWayMat!: THREE.ShaderMaterial;
  private cosmosGalacticDisc!: THREE.Points;
  private cosmosSunGroup!: THREE.Group;
  private cosmosEclipticFrame!: THREE.Group;
  private cosmosMidplaneNode!: THREE.Group;
  private cosmosDropLaserGeo!: THREE.BufferGeometry;
  private cosmosWaveCurtainGeo!: THREE.BufferGeometry;
  private cosmosAltitudeTicksGeo!: THREE.BufferGeometry;
  private cosmosSunRibbon!: VolumetricRibbon;
  private cosmosSunSampleBuf = new Float32Array(160 * 3);
  private cosmosPlanetSampleBuf = new Float32Array(140 * 3);
  private cosmosPlanetHelices: CosmosPlanetHelix[] = [];
  private cosmosHubbleGroup!: THREE.Group;
  private cosmosHubbleGalaxies: HubbleGalaxyItem[] = [];
  private cosmosHubbleStreaksGeo!: THREE.BufferGeometry;
  private cosmosMetricRings: THREE.Mesh[] = [];
  private cosmosTime = 2.45;
  private cosmosPrevSunWorld = new THREE.Vector3();
  private cosmosDomTick = 0;

  private planetRigs = new Map<BodyId, PlanetRig>();
  private labels = new Map<string, LabelEntry>();
  private clickableMeshes: THREE.Mesh[] = [];

  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };
  private tempVec = new THREE.Vector3();
  private tempMoonWorld = new THREE.Vector3();

  // Smooth cubic ease-in-out camera flight state
  private desiredTarget = new THREE.Vector3(4.5, 0.2, 0);
  private desiredCamPos: THREE.Vector3 | null = null;
  private flyStartPos = new THREE.Vector3();
  private flyStartTarget = new THREE.Vector3();
  private flyProgress = 1;
  private flyDuration = 1.05;
  private tellurionDropProgress = 0; // 0 = visible, 1 = lowered/hidden
  private lastTickDay = 0;
  private animFrameId = 0;
  private isHidden = false;

  constructor(container: HTMLElement, labelsContainer: HTMLElement, audio: ObservatoryAudio) {
    this.container = container;
    this.labelsContainer = labelsContainer;
    this.audio = audio;

    this.initRendererAndScene();
    this.createDeepSpaceStarfield();
    this.buildConstellations();
    this.buildSun();
    this.buildTellurionAndEarth();
    this.buildSolarSystemAndAsteroids();
    this.buildComparisonLineup();
    this.buildCosmosJourney();
    this.loadSatelliteTextures();
    this.setupEvents();

    // Sync initial selected reticle label
    const initSelected = store.get().selectedBody;
    this.labels.forEach((entry, id) => {
      entry.element.classList.toggle('is-selected', id.replace('cmp-', '') === initSelected);
    });

    // Subscribe to state changes
    store.subscribe((state, changed) => this.onStateChange(state, changed));
    this.applyMode(store.get().mode, true);
    this.updatePositions(store.get());
    this.animate();
  }

  private initRendererAndScene(): void {
    this.scene = new THREE.Scene();

    const aspect = window.innerWidth / window.innerHeight;
    const isPortrait = aspect < 0.85;
    this.camera = new THREE.PerspectiveCamera(
      isPortrait ? 54 : 44,
      aspect,
      0.08,
      1800
    );
    if (isPortrait) {
      this.camera.position.set(30, 24, 36);
    } else {
      this.camera.position.set(19, 13, 19);
    }

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.container.appendChild(this.renderer.domElement);

    // Subtle metallic studio environment for brass & anodized hardware
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.28;
    pmrem.dispose();

    // Post-processing selective bloom
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.38,
      0.55,
      0.82
    );
    this.composer.addPass(this.bloomPass);

    // OrbitControls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.minDistance = 2.1;
    this.controls.maxDistance = 160;
    this.controls.maxPolarAngle = Math.PI * 0.88;
    this.controls.target.copy(this.desiredTarget);
    this.controls.addEventListener('start', () => {
      this.desiredCamPos = null;
      if (store.get().cameraPreset === 'surface') {
        store.set({ cameraPreset: 'earth' });
      }
    });

    // Lighting
    this.scene.add(new THREE.AmbientLight(0x94a3b8, 0.14));
    const sunLight = new THREE.PointLight(0xfff7ed, 3.2, 320, 0.75);
    sunLight.position.set(0, 1.2, 0);
    this.scene.add(sunLight);

    const fillDir = new THREE.DirectionalLight(0x64748b, 0.14);
    fillDir.position.set(0, 50, 30);
    this.scene.add(fillDir);
  }

  private createDeepSpaceStarfield(): void {
    // 1. Cinematic 4K ESO Milky Way Skybox Sphere — exact orthonormal basis placing the Sagittarius core
    // & dark Great Rift diagonally across the upper-right sky above the ecliptic plane (matching IMG_8688.PNG)
    this.skyboxMat = createCinematicSkyboxMaterial(createMilkyWaySkyboxTexture());
    const skySphere = new THREE.Mesh(new THREE.SphereGeometry(950, 64, 48), this.skyboxMat);
    const sagCoreDir = new THREE.Vector3(-0.16, -0.21, -0.964).normalize();
    const bandTangent = new THREE.Vector3(0.78, -0.52, -0.34);
    bandTangent.addScaledVector(sagCoreDir, -bandTangent.dot(sagCoreDir)).normalize();
    const galPoleDir = new THREE.Vector3().crossVectors(bandTangent, sagCoreDir).normalize();
    skySphere.setRotationFromMatrix(new THREE.Matrix4().makeBasis(sagCoreDir, galPoleDir, bandTangent));
    this.scene.add(skySphere);

    // 2. Subtle Photorealistic Deep-Field Galaxies (distant Andromeda M31 / M104 scale)
    const warmGalTex = createSpiralGalaxySpriteTexture(true);
    const coolGalTex = createSpiralGalaxySpriteTexture(false);
    const deepGalaxies: { pos: [number, number, number]; scale: number; rotZ: number; warm: boolean }[] = [
      { pos: [195, -245, -395], scale: 22, rotZ: -0.26, warm: true },
      { pos: [-240, -65, -470], scale: 18, rotZ: 0.42, warm: false },
      { pos: [260, -150, 420], scale: 22, rotZ: 0.28, warm: true },
      { pos: [-350, 130, 340], scale: 18, rotZ: -0.32, warm: false },
    ];
    deepGalaxies.forEach((g) => {
      const galMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(g.scale, g.scale),
        new THREE.MeshBasicMaterial({
          map: g.warm ? warmGalTex : coolGalTex,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      galMesh.position.set(g.pos[0], g.pos[1], g.pos[2]);
      galMesh.lookAt(0, 0, 0);
      galMesh.rotateZ(g.rotZ);
      this.scene.add(galMesh);
    });

    // 3. Multi-layered Twinkling Spectral Starfield + Near-Field Parallax Cosmic Dust Motes
    const count = 4800;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const palette = [
      new THREE.Color('#bfdbfe'),
      new THREE.Color('#f8fafc'),
      new THREE.Color('#fef3c7'),
      new THREE.Color('#fdba74'),
      new THREE.Color('#f9a8d4'),
    ];

    for (let i = 0; i < count; i++) {
      const isParallaxDust = i < 380;
      const inBand = !isParallaxDust && i < count * 0.42;
      const r = isParallaxDust
        ? 42 + Math.random() * 95
        : 170 + Math.random() * 460;
      const theta = Math.random() * Math.PI * 2;
      const phi = inBand
        ? Math.PI / 2 + (Math.random() - 0.5) * 0.26
        : Math.acos(2 * Math.random() - 1);

      let x = r * Math.sin(phi) * Math.cos(theta);
      let y = r * Math.cos(phi);
      let z = r * Math.sin(phi) * Math.sin(theta);

      if (inBand) {
        const tilt = 0.62;
        const y2 = y * Math.cos(tilt) - z * Math.sin(tilt);
        const z2 = y * Math.sin(tilt) + z * Math.cos(tilt);
        y = y2;
        z = z2;
      }

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      const c = palette[i % palette.length];
      const b = isParallaxDust
        ? 0.25 + Math.random() * 0.35
        : inBand
          ? 0.42 + Math.random() * 0.48
          : 0.55 + Math.random() * 0.45;
      colors[i * 3] = c.r * b;
      colors[i * 3 + 1] = c.g * b;
      colors[i * 3 + 2] = c.b * b;
      sizes[i] = isParallaxDust
        ? 0.65 + Math.random() * 0.85
        : inBand
          ? 1.1 + Math.random() * 1.5
          : 1.4 + Math.random() * 2.4;
      phases[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.starsMat = createTwinklingStarsMaterial();
    this.scene.add(new THREE.Points(geo, this.starsMat));
  }

  private buildConstellations(): void {
    this.constellationsGroup = new THREE.Group();
    const skyR = 760;
    const linePts: THREE.Vector3[] = [];
    const starPts: THREE.Vector3[] = [];

    const makeConstellationLabel = (text: string, pos: THREE.Vector3): THREE.Sprite => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 48;
      const ctx = c.getContext('2d')!;
      ctx.font = '600 18px JetBrains Mono, monospace';
      ctx.fillStyle = 'rgba(186, 214, 255, 0.42)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 128, 24);
      const tex = new THREE.CanvasTexture(c);
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: tex,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      sp.position.copy(pos);
      sp.scale.set(95, 18, 1);
      return sp;
    };

    CONSTELLATIONS.forEach((con) => {
      con.segments.forEach(([a, b]) => {
        const va = raDecToEclipticVec3(a[0], a[1], skyR);
        const vb = raDecToEclipticVec3(b[0], b[1], skyR);
        linePts.push(va, vb);
        starPts.push(va, vb);
      });
      const centerPos = raDecToEclipticVec3(con.center[0], con.center[1], skyR * 0.98);
      this.constellationsGroup.add(makeConstellationLabel(`${con.name.toUpperCase()} · ${con.latin}`, centerPos));
    });

    const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.19,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.constellationsGroup.add(new THREE.LineSegments(lineGeo, lineMat));

    const starGeo = new THREE.BufferGeometry().setFromPoints(starPts);
    const starMat = new THREE.PointsMaterial({
      color: 0xe0f2fe,
      size: 4.5,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.constellationsGroup.add(new THREE.Points(starGeo, starMat));
    this.constellationsGroup.visible = store.get().showConstellations;
    this.scene.add(this.constellationsGroup);
  }

  private buildSun(): void {
    this.sunPlasmaMat = createSunPlasmaMaterial();
    this.sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(PLANET_DATA.sun.modelRadius, 64, 64),
      this.sunPlasmaMat
    );
    this.sunMesh.position.y = 1.2;
    this.sunMesh.userData.bodyId = 'sun';
    this.scene.add(this.sunMesh);
    this.clickableMeshes.push(this.sunMesh);

    // Solar Prominences (delicate glowing plasma arches along the Sun's limb)
    this.sunProminencesGroup = new THREE.Group();
    this.sunProminencesGroup.position.y = 1.2;
    const promMat = new THREE.MeshBasicMaterial({
      color: 0xfb923c,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sunR = PLANET_DATA.sun.modelRadius;
    const promConfigs = [
      { lon: 0.3, lat: 0.25, arch: 0.55, span: 0.26 },
      { lon: 1.8, lat: -0.32, arch: 0.65, span: 0.3 },
      { lon: 3.1, lat: 0.45, arch: 0.48, span: 0.22 },
      { lon: 4.5, lat: -0.18, arch: 0.6, span: 0.28 },
      { lon: 5.4, lat: 0.12, arch: 0.52, span: 0.24 },
    ];
    promConfigs.forEach(({ lon, lat, arch, span }) => {
      const p0 = new THREE.Vector3().setFromSphericalCoords(sunR * 0.98, Math.PI / 2 - lat, lon - span / 2);
      const p2 = new THREE.Vector3().setFromSphericalCoords(sunR * 0.98, Math.PI / 2 - lat - 0.08, lon + span / 2);
      const p1 = new THREE.Vector3().setFromSphericalCoords(sunR + arch, Math.PI / 2 - lat - 0.04, lon);
      const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.055, 8, false), promMat);
      this.sunProminencesGroup.add(tube);
    });
    this.scene.add(this.sunProminencesGroup);

    const coronaMat = new THREE.SpriteMaterial({
      map: createCoronaGlowTexture(),
      color: 0xfdba74,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sunCoronaSprite = new THREE.Sprite(coronaMat);
    this.sunCoronaSprite.scale.set(13.8, 13.8, 1);
    this.sunCoronaSprite.position.set(0, 1.2, 0);
    this.scene.add(this.sunCoronaSprite);

    // Subtle Anamorphic Starburst Lens Flare
    this.sunLensFlareSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createLensFlareTexture(),
        transparent: true,
        opacity: 0.58,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.sunLensFlareSprite.scale.set(17.5, 17.5, 1);
    this.sunLensFlareSprite.position.set(0, 1.2, 0);
    this.scene.add(this.sunLensFlareSprite);

    this.createLabel('sun', 'Güneş · 3.5x', this.sunMesh, 4.1, '#f59e0b', ['tellurion', 'solar']);
  }

  private buildTellurionAndEarth(): void {
    this.tellurion = buildTellurionHardware();
    this.scene.add(this.tellurion.baseGroup);

    this.mainArmGroup = new THREE.Group();
    this.scene.add(this.mainArmGroup);
    this.mainArmGroup.add(this.tellurion.armHardwareGroup);

    // Earth & Moon inertial-aligned group
    this.earthSystemGroup = new THREE.Group();
    this.earthSystemGroup.position.set(PLANET_DATA.earth.modelDistance, 0, 0);
    this.mainArmGroup.add(this.earthSystemGroup);
    this.earthSystemGroup.add(this.tellurion.moonOrbitRingGroup);

    // Earth 23.44° axial tilt group (June 21 tilts North Pole toward +Z Sun)
    this.earthTiltGroup = new THREE.Group();
    this.earthTiltGroup.position.y = 1.2;
    this.earthTiltGroup.rotation.x = THREE.MathUtils.degToRad(PLANET_DATA.earth.tiltDeg);
    this.earthSystemGroup.add(this.earthTiltGroup);

    const axisRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, PLANET_DATA.earth.modelRadius * 2.85, 16),
      this.tellurion.brassMat
    );
    this.earthTiltGroup.add(axisRod);

    // Earth with custom Day/Night + Normal Relief + Cloud Shadows + Black Marble + Eclipse Shadow GLSL shader
    const fallbackDay = createEarthFallbackTexture();
    const nightTex = createEarthNightLightsTexture();
    this.earthShaderMat = createEarthDayNightMaterial(
      fallbackDay,
      nightTex,
      fallbackDay,
      fallbackDay,
      fallbackDay
    );

    this.earthMesh = new THREE.Mesh(
      new THREE.SphereGeometry(PLANET_DATA.earth.modelRadius, 64, 64),
      this.earthShaderMat
    );
    this.earthMesh.userData.bodyId = 'earth';
    this.earthTiltGroup.add(this.earthMesh);
    this.clickableMeshes.push(this.earthMesh);

    // Cloud layer
    this.earthCloudsMesh = new THREE.Mesh(
      new THREE.SphereGeometry(PLANET_DATA.earth.modelRadius * 1.016, 48, 48),
      new THREE.MeshLambertMaterial({
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      })
    );
    this.earthCloudsMesh.visible = false;
    this.earthTiltGroup.add(this.earthCloudsMesh);

    // Rayleigh Atmospheric Glow
    this.earthAtmoMesh = new THREE.Mesh(
      new THREE.SphereGeometry(PLANET_DATA.earth.modelRadius * 1.072, 48, 48),
      createEarthAtmosphereMaterial()
    );
    this.earthTiltGroup.add(this.earthAtmoMesh);

    // Aurora Borealis & Australis (Glowing green-violet geomagnetic curtains near poles)
    this.auroraMat = createAuroraMaterial();
    this.auroraGroup = new THREE.Group();
    const er = PLANET_DATA.earth.modelRadius;
    const northAurora = new THREE.Mesh(
      new THREE.CylinderGeometry(er * 0.34, er * 0.44, er * 0.16, 48, 1, true),
      this.auroraMat
    );
    northAurora.position.y = er * 0.94;
    const southAurora = new THREE.Mesh(
      new THREE.CylinderGeometry(er * 0.44, er * 0.34, er * 0.16, 48, 1, true),
      this.auroraMat
    );
    southAurora.position.y = -er * 0.94;
    this.auroraGroup.add(northAurora, southAurora);
    this.auroraGroup.visible = store.get().showClouds;
    this.earthTiltGroup.add(this.auroraGroup);

    // Equator, Tropics, Polar Circles, K/G Pole Badges & 90° Subsolar Point Marker
    this.tropicsGroup = this.buildTropicsOverlay(PLANET_DATA.earth.modelRadius * 1.025);
    this.tropicsGroup.visible = store.get().showTropics;
    this.earthTiltGroup.add(this.tropicsGroup);

    this.subsolarMarker = new THREE.Mesh(
      new THREE.RingGeometry(0.055, 0.095, 24),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95,
      })
    );
    this.subsolarMarker.visible = store.get().showTropics;
    this.scene.add(this.subsolarMarker);

    // Educational Parallel Solar Ray Arrows (visibly proves oblique vs 90° incidence on tilted Earth)
    this.solarRaysGroup = new THREE.Group();
    this.solarRaysGroup.position.set(PLANET_DATA.earth.modelDistance, 1.2, 0);
    const rayMat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.85 });
    const shaftGeo = new THREE.CylinderGeometry(0.015, 0.015, 1.45, 8);
    shaftGeo.rotateZ(Math.PI / 2);
    const headGeo = new THREE.ConeGeometry(0.055, 0.18, 12);
    headGeo.rotateZ(-Math.PI / 2);
    [-0.78, -0.39, 0, 0.39, 0.78].forEach((yOff) => {
      const arrow = new THREE.Group();
      const shaft = new THREE.Mesh(shaftGeo, rayMat);
      shaft.position.set(-2.05, yOff, 0);
      const head = new THREE.Mesh(headGeo, rayMat);
      head.position.set(-1.26, yOff, 0);
      arrow.add(shaft, head);
      this.solarRaysGroup.add(arrow);
    });
    this.solarRaysGroup.visible = store.get().showTropics;
    this.mainArmGroup.add(this.solarRaysGroup);

    // 3D Eclipse Umbra & Penumbra Shadow Cones (appears automatically during Solar/Lunar Eclipses)
    this.eclipseConeGroup = new THREE.Group();
    this.eclipseUmbraMat = new THREE.MeshBasicMaterial({
      color: 0x020617,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.eclipsePenumbraMat = new THREE.MeshBasicMaterial({
      color: 0x1e293b,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const umbraGeo = new THREE.ConeGeometry(0.32, 1.0, 28, 1, true);
    umbraGeo.translate(0, -0.5, 0);
    umbraGeo.rotateX(-Math.PI / 2); // Base at z=0, tip extends toward +Z
    const penumbraGeo = new THREE.ConeGeometry(0.68, 1.0, 28, 1, true);
    penumbraGeo.translate(0, -0.5, 0);
    penumbraGeo.rotateX(Math.PI / 2); // Widens outward toward +Z
    this.eclipseConeGroup.add(
      new THREE.Mesh(umbraGeo, this.eclipseUmbraMat),
      new THREE.Mesh(penumbraGeo, this.eclipsePenumbraMat)
    );
    this.eclipseConeGroup.visible = false;
    this.scene.add(this.eclipseConeGroup);

    // Interactive City Pin on Earth's surface
    this.cityPinGroup = new THREE.Group();
    const pinStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.006, 0.16, 8),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    pinStem.position.y = 0.08;
    const pinHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    pinHead.position.y = 0.17;
    this.cityPinGroup.add(pinStem, pinHead);
    this.earthMesh.add(this.cityPinGroup);
    this.updateCityPinPosition(store.get().selectedCityId);

    this.createLabel('earth', 'Dünya · 1.0x', this.earthTiltGroup, 1.85, '#38bdf8', [
      'tellurion',
      'solar',
    ]);

    // Moon orbit group (centered directly in Earth's ecliptic plane y = 1.2)
    this.moonOrbitGroup = new THREE.Group();
    this.moonOrbitGroup.position.y = 1.2;
    this.earthSystemGroup.add(this.moonOrbitGroup);

    this.moonMaterial = new THREE.MeshStandardMaterial({
      map: createDetailedPlanetTexture('moon'),
      roughness: 0.88,
      metalness: 0.02,
    });
    this.moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(PLANET_DATA.moon.modelRadius, 36, 36),
      this.moonMaterial
    );
    this.moonMesh.position.set(3.6, 0, 0);
    this.moonMesh.userData.bodyId = 'moon';
    this.moonOrbitGroup.add(this.moonMesh);
    this.clickableMeshes.push(this.moonMesh);

    this.createLabel('moon', 'Ay · 0.27x', this.moonMesh, 0.72, '#cbd5e1', ['tellurion', 'solar']);

    // International Space Station (ISS) in 51.6° inclined Low Earth Orbit
    const issInclinedPivot = new THREE.Group();
    issInclinedPivot.position.y = 1.2;
    issInclinedPivot.rotation.z = THREE.MathUtils.degToRad(51.64);
    this.earthSystemGroup.add(issInclinedPivot);

    const issOrbitR = PLANET_DATA.iss.modelDistance;
    const issRingPts: THREE.Vector3[] = [];
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      issRingPts.push(new THREE.Vector3(Math.cos(a) * issOrbitR, 0, Math.sin(a) * issOrbitR));
    }
    issInclinedPivot.add(
      new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(issRingPts),
        new THREE.LineBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.2 })
      )
    );

    this.issOrbitGroup = new THREE.Group();
    issInclinedPivot.add(this.issOrbitGroup);

    this.issCraftGroup = new THREE.Group();
    this.issCraftGroup.position.set(issOrbitR, 0, 0);
    const trussMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.85,
      roughness: 0.25,
    });
    const solarPanelMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0x78350f,
      emissiveIntensity: 0.35,
      metalness: 0.75,
      roughness: 0.22,
    });
    const truss = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.018, 0.018), trussMat);
    const coreMod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.075, 10), trussMat);
    coreMod.rotation.x = Math.PI / 2;
    this.issCraftGroup.add(truss, coreMod);

    [-0.068, -0.044, 0.044, 0.068].forEach((xOff) => {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.003, 0.11), solarPanelMat);
      wing.position.set(xOff, 0, 0);
      this.issCraftGroup.add(wing);
    });

    // Invisible click hitbox so ISS is easy to click
    const issHit = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    issHit.userData.bodyId = 'iss';
    this.issCraftGroup.add(issHit);
    this.clickableMeshes.push(issHit);
    this.issOrbitGroup.add(this.issCraftGroup);

    this.createLabel('iss', 'ISS · 408 km', this.issCraftGroup, 0.26, '#e2e8f0', ['tellurion']);
  }

  private buildTropicsOverlay(radius: number): THREE.Group {
    const group = new THREE.Group();
    const latitudes: [number, number, number][] = [
      [0, 0xfde047, 0.85],       // Ekvator
      [23.44, 0xf59e0b, 0.7],    // Yengeç Dönencesi
      [-23.44, 0xf59e0b, 0.7],   // Oğlak Dönencesi
      [66.56, 0x38bdf8, 0.65],   // Kuzey Kutup Dairesi
      [-66.56, 0x38bdf8, 0.65],  // Güney Kutup Dairesi
    ];

    latitudes.forEach(([latDeg, colorHex, opacity]) => {
      const latRad = THREE.MathUtils.degToRad(latDeg);
      const r = radius * Math.cos(latRad);
      const y = radius * Math.sin(latRad);
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 96; i++) {
        const a = (i / 96) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity });
      group.add(new THREE.Line(geo, mat));
    });

    // North (K) & South (G) Pole educational markers on the axis tips
    const makePoleSprite = (text: string, color: string, yPos: number): THREE.Sprite => {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = 'rgba(7, 11, 22, 0.85)';
      ctx.beginPath();
      ctx.arc(32, 32, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 28px Space Grotesk, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 32, 33);
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false })
      );
      sp.position.set(0, yPos, 0);
      sp.scale.set(0.32, 0.32, 1);
      return sp;
    };
    group.add(makePoleSprite('K', '#38bdf8', radius * 1.52));
    group.add(makePoleSprite('G', '#f59e0b', -radius * 1.52));

    return group;
  }

  private updateCityPinPosition(cityId: string): void {
    const custom = store.get().customPin;
    const city = CITIES.find((c) => c.id === cityId) || CITIES[0];
    this.setPinLatLon(custom ? custom.lat : city.lat, custom ? custom.lon : city.lon);
  }

  private setPinLatLon(lat: number, lon: number): void {
    const latRad = THREE.MathUtils.degToRad(lat);
    const lonRad = THREE.MathUtils.degToRad(lon);
    const r = PLANET_DATA.earth.modelRadius;

    // Three.js SphereGeometry equirectangular UV mapping
    const phi = Math.PI / 2 - latRad;
    const theta = lonRad + Math.PI;
    const x = -r * Math.sin(phi) * Math.cos(theta);
    const y = r * Math.cos(phi);
    const z = r * Math.sin(phi) * Math.sin(theta);

    this.cityPinGroup.position.set(x, y, z);
    const normal = new THREE.Vector3(x, y, z).normalize();
    this.cityPinGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
  }

  private buildKeplerOrbitLine(bodyId: BodyId, colorHex: string, opacity: number): THREE.LineLoop {
    const p = PLANET_DATA[bodyId];
    const pts: THREE.Vector3[] = [];
    const segments = 160;
    const baseJD = 2461000;
    for (let i = 0; i < segments; i++) {
      const jd = baseJD + (i / segments) * p.orbitalPeriodDays;
      const pos = computePlanetPosition(bodyId, jd, 1.0);
      pts.push(new THREE.Vector3(pos.x, pos.y + 1.2, pos.z));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity });
    return new THREE.LineLoop(geo, mat);
  }

  private buildFadingTrailLine(colorHex: string): THREE.Line {
    const segments = 48;
    const positions = new Float32Array(segments * 3);
    const colors = new Float32Array(segments * 3);
    const c = new THREE.Color(colorHex);
    for (let i = 0; i < segments; i++) {
      const fade = Math.pow(i / (segments - 1), 1.8);
      colors[i * 3] = c.r * fade;
      colors[i * 3 + 1] = c.g * fade;
      colors[i * 3 + 2] = c.b * fade;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    return new THREE.Line(geo, mat);
  }

  private updateTrailGeometry(line: THREE.Line, bodyId: BodyId, jd: number): void {
    const p = PLANET_DATA[bodyId];
    const posAttr = line.geometry.attributes.position as THREE.BufferAttribute;
    const segments = posAttr.count;
    const trailSpanDays = p.orbitalPeriodDays * 0.14; // Last ~50° of orbit
    for (let i = 0; i < segments; i++) {
      const t = i / (segments - 1);
      const sampleJD = jd - (1 - t) * trailSpanDays;
      const pos = computePlanetPosition(bodyId, sampleJD, 1.0);
      posAttr.setXYZ(i, pos.x, pos.y + 1.2, pos.z);
    }
    posAttr.needsUpdate = true;
  }

  private buildSolarSystemAndAsteroids(): void {
    this.solarSystemGroup = new THREE.Group();
    this.solarSystemGroup.visible = false;
    this.scene.add(this.solarSystemGroup);

    // Animated volumetric logarithmic spiral solar dust disc (inspired by IMG_8688.PNG)
    this.dustDiscMat = createSpiralDustDiscMaterial();
    this.eclipticDustMesh = new THREE.Mesh(new THREE.PlaneGeometry(116, 116), this.dustDiscMat);
    this.eclipticDustMesh.rotation.x = -Math.PI / 2;
    this.eclipticDustMesh.position.y = 1.12;
    this.solarSystemGroup.add(this.eclipticDustMesh);

    this.earthOrbitLine = this.buildKeplerOrbitLine('earth', '#38bdf8', 0.25);
    this.scene.add(this.earthOrbitLine);

    this.earthTrailLine = this.buildFadingTrailLine('#38bdf8');
    this.solarSystemGroup.add(this.earthTrailLine);

    const atmoColors: Partial<Record<BodyId, [string, number]>> = {
      venus: ['#fbbf24', 0.58],
      mars: ['#f97316', 0.42],
      jupiter: ['#fde68a', 0.3],
      uranus: ['#22d3ee', 0.5],
      neptune: ['#3b82f6', 0.62],
    };

    SOLAR_PLANET_KEYS.forEach((key) => {
      const p = PLANET_DATA[key];
      const orbitLine = this.buildKeplerOrbitLine(key, p.color, 0.2);
      this.solarSystemGroup.add(orbitLine);

      const trailLine = this.buildFadingTrailLine(p.color);
      this.solarSystemGroup.add(trailLine);

      const rootGroup = new THREE.Group();
      this.solarSystemGroup.add(rootGroup);

      const tiltGroup = new THREE.Group();
      tiltGroup.rotation.x = THREE.MathUtils.degToRad(p.tiltDeg);
      rootGroup.add(tiltGroup);

      const axisRod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, p.modelRadius * 2.7, 8),
        new THREE.MeshBasicMaterial({ color: 0xd4a656, transparent: true, opacity: 0.45 })
      );
      tiltGroup.add(axisRod);

      const hasBump = key === 'mercury' || key === 'mars';
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(p.modelRadius, 48, 48),
        new THREE.MeshStandardMaterial({
          map: createDetailedPlanetTexture(key),
          bumpMap: hasBump ? createPlanetBumpTexture(key) : undefined,
          bumpScale: hasBump ? 0.035 : 0,
          roughness: hasBump ? 0.82 : 0.62,
          metalness: 0.04,
        })
      );
      mesh.userData.bodyId = key;
      tiltGroup.add(mesh);
      this.clickableMeshes.push(mesh);

      // Subtle Fresnel atmospheric rim halos
      const atmoSpec = atmoColors[key];
      if (atmoSpec) {
        const atmoMesh = new THREE.Mesh(
          new THREE.SphereGeometry(p.modelRadius * 1.06, 36, 36),
          createPlanetAtmosphereMaterial(atmoSpec[0], atmoSpec[1])
        );
        tiltGroup.add(atmoMesh);
      }

      // Saturn rings with custom GLSL planetary shadow shader!
      if (key === 'saturn') {
        const innerR = p.modelRadius * 1.32;
        const outerR = p.modelRadius * 2.42;
        const ringGeo = new THREE.RingGeometry(innerR, outerR, 84);
        const pos = ringGeo.attributes.position;
        const uv = ringGeo.attributes.uv;
        for (let i = 0; i < pos.count; i++) {
          const r = Math.hypot(pos.getX(i), pos.getY(i));
          uv.setXY(i, (r - innerR) / (outerR - innerR), 0.5);
        }
        ringGeo.rotateX(Math.PI / 2);
        this.saturnRingMat = createSaturnRingShadowMaterial(createSaturnRingTexture());
        mesh.add(new THREE.Mesh(ringGeo, this.saturnRingMat));
      }

      // Uranus delicate vertical icy rings (tilted 97.8° with Uranus!)
      if (key === 'uranus') {
        const innerR = p.modelRadius * 1.42;
        const outerR = p.modelRadius * 1.92;
        const ringGeo = new THREE.RingGeometry(innerR, outerR, 64);
        const pos = ringGeo.attributes.position;
        const uv = ringGeo.attributes.uv;
        for (let i = 0; i < pos.count; i++) {
          const r = Math.hypot(pos.getX(i), pos.getY(i));
          uv.setXY(i, (r - innerR) / (outerR - innerR), 0.5);
        }
        ringGeo.rotateX(Math.PI / 2);
        mesh.add(
          new THREE.Mesh(
            ringGeo,
            new THREE.MeshBasicMaterial({
              map: createUranusRingTexture(),
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.72,
              depthWrite: false,
            })
          )
        );
      }

      // Jupiter's 4 Galilean Moons (Io, Europa, Ganymede, Callisto) in Laplace resonance!
      if (key === 'jupiter') {
        const jMoons = [
          { r: 0.11, dist: 3.1, color: '#facc15', speed: 4.0, phase: 0.2 },   // Io (volcanic yellow)
          { r: 0.095, dist: 3.7, color: '#e2e8f0', speed: 2.0, phase: 1.9 },  // Europa (icy white)
          { r: 0.145, dist: 4.4, color: '#a8a29e', speed: 1.0, phase: 3.6 },  // Ganymede
          { r: 0.125, dist: 5.2, color: '#78716c', speed: 0.43, phase: 5.1 }, // Callisto
        ];
        jMoons.forEach((jm) => {
          // Thin orbit ring
          const pts: THREE.Vector3[] = [];
          for (let i = 0; i < 64; i++) {
            const a = (i / 64) * Math.PI * 2;
            pts.push(new THREE.Vector3(Math.cos(a) * jm.dist, 0, Math.sin(a) * jm.dist));
          }
          rootGroup.add(
            new THREE.LineLoop(
              new THREE.BufferGeometry().setFromPoints(pts),
              new THREE.LineBasicMaterial({ color: jm.color, transparent: true, opacity: 0.18 })
            )
          );

          const pivot = new THREE.Group();
          const mMesh = new THREE.Mesh(
            new THREE.SphereGeometry(jm.r, 16, 16),
            new THREE.MeshStandardMaterial({ color: jm.color, roughness: 0.75 })
          );
          mMesh.position.set(jm.dist, 0, 0);
          pivot.add(mMesh);
          rootGroup.add(pivot);
          this.galileanMoons.push({ pivot, speed: jm.speed, phase: jm.phase });
        });
      }

      this.planetRigs.set(key, { key, rootGroup, tiltGroup, mesh, orbitLine, trailLine });
      this.createLabel(key, `${p.name} · ${p.badge.split(' ')[0]}`, rootGroup, p.modelRadius + 0.9, p.color, ['solar']);
    });

    // InstancedMesh Main Asteroid Belt between Mars (19.2) and Jupiter (26.5)
    const asteroidCount = 1200;
    const astGeo = new THREE.DodecahedronGeometry(0.09, 0);
    const astMat = new THREE.MeshStandardMaterial({
      color: 0x78716c,
      roughness: 0.92,
      metalness: 0.08,
    });
    this.asteroidBelt = new THREE.InstancedMesh(astGeo, astMat, asteroidCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < asteroidCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 21.4 + Math.random() * 2.8;
      const y = 1.2 + (Math.random() - 0.5) * 1.2;
      dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      dummy.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      const s = 0.45 + Math.random() * 1.35;
      dummy.scale.set(s, s * 0.78, s * 1.12);
      dummy.updateMatrix();
      this.asteroidBelt.setMatrixAt(i, dummy.matrix);
    }
    this.asteroidBelt.instanceMatrix.needsUpdate = true;
    this.solarSystemGroup.add(this.asteroidBelt);

    // Halley's Comet: high-eccentricity inclined Kepler orbit + sun-opposed cyan ion & golden dust tails
    const halleyOrbitLine = this.buildKeplerOrbitLine('halley', '#67e8f9', 0.22);
    this.solarSystemGroup.add(halleyOrbitLine);

    this.halleyGroup = new THREE.Group();
    const nucleus = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.18, 1),
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.9,
        roughness: 0.6,
      })
    );
    nucleus.userData.bodyId = 'halley';
    this.halleyGroup.add(nucleus);
    this.clickableMeshes.push(nucleus);

    // Glowing cyan coma halo
    const coma = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createCoronaGlowTexture(),
        color: 0x67e8f9,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    coma.scale.set(1.5, 1.5, 1);
    this.halleyGroup.add(coma);

    // Straight blue ion tail (points directly along +Z away from Sun when oriented via lookAt)
    const ionGeo = new THREE.ConeGeometry(0.45, 5.2, 20, 1, true);
    ionGeo.translate(0, -2.6, 0);
    ionGeo.rotateX(-Math.PI / 2);
    this.halleyIonTail = new THREE.Mesh(
      ionGeo,
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.halleyGroup.add(this.halleyIonTail);

    // Slightly angled wider warm dust tail
    const dustGeo = new THREE.ConeGeometry(0.72, 3.8, 20, 1, true);
    dustGeo.translate(0, -1.9, 0);
    dustGeo.rotateX(-Math.PI / 2);
    this.halleyDustTail = new THREE.Mesh(
      dustGeo,
      new THREE.MeshBasicMaterial({
        color: 0xfde68a,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.halleyDustTail.rotation.y = 0.16;
    this.halleyGroup.add(this.halleyDustTail);

    this.solarSystemGroup.add(this.halleyGroup);
    this.createLabel('halley', 'Halley · 75y', this.halleyGroup, 0.9, '#67e8f9', ['solar']);
  }

  /**
   * True-Size Comparison Lineup Mode (1 unit = 1 Earth radius; Sun limb curves behind!)
   */
  private buildComparisonLineup(): void {
    this.comparisonGroup = new THREE.Group();
    this.comparisonGroup.visible = false;
    this.scene.add(this.comparisonGroup);

    // Massive Sun limb (radius = 109.1 Earth radii) positioned behind-left
    const hugeSun = new THREE.Mesh(
      new THREE.SphereGeometry(109.1, 64, 64),
      this.sunPlasmaMat
    );
    hugeSun.position.set(-118, 0, -14);
    this.comparisonGroup.add(hugeSun);

    const lineupLight = new THREE.DirectionalLight(0xfff7ed, 2.2);
    lineupLight.position.set(-40, 12, 22);
    this.comparisonGroup.add(lineupLight);

    const order: BodyId[] = [
      'mercury',
      'venus',
      'earth',
      'mars',
      'jupiter',
      'saturn',
      'uranus',
      'neptune',
    ];
    let cursorX = -6;

    order.forEach((key) => {
      const p = PLANET_DATA[key];
      const r = p.realRadiusEarth * 0.42; // Scaled uniformly so Jupiter ~4.7, Earth ~0.42, Mercury ~0.16
      cursorX += r + 1.45;
      if (key === 'saturn') cursorX += 2.2;

      let mat: THREE.MeshStandardMaterial;
      if (key === 'earth') {
        this.comparisonEarthMat = new THREE.MeshStandardMaterial({
          map: createEarthFallbackTexture(),
          roughness: 0.55,
        });
        mat = this.comparisonEarthMat;
      } else {
        mat = new THREE.MeshStandardMaterial({
          map: createDetailedPlanetTexture(key),
          roughness: 0.65,
        });
      }
      this.comparisonMats.set(key, mat);

      const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 40), mat);
      mesh.position.set(cursorX, 0, 0);
      mesh.rotation.x = THREE.MathUtils.degToRad(p.tiltDeg);
      mesh.userData.bodyId = key;
      this.comparisonGroup.add(mesh);
      this.comparisonClickables.push(mesh);

      if (p.hasRings) {
        const innerR = r * 1.32;
        const outerR = r * 2.35;
        const ringGeo = new THREE.RingGeometry(innerR, outerR, 64);
        const pos = ringGeo.attributes.position;
        const uv = ringGeo.attributes.uv;
        for (let i = 0; i < pos.count; i++) {
          const dist = Math.hypot(pos.getX(i), pos.getY(i));
          uv.setXY(i, (dist - innerR) / (outerR - innerR), 0.5);
        }
        ringGeo.rotateX(Math.PI / 2);
        mesh.add(
          new THREE.Mesh(
            ringGeo,
            new THREE.MeshStandardMaterial({
              map: createSaturnRingTexture(),
              side: THREE.DoubleSide,
              transparent: true,
              depthWrite: false,
            })
          )
        );
      }

      this.createLabel(
        `cmp-${key}`,
        `${p.name} (${p.realScaleText.split(' ')[0]})`,
        mesh,
        r + 0.65,
        p.color,
        ['comparison']
      );

      cursorX += r + (key === 'saturn' ? 2.8 : 0.6);
    });
  }

  /**
   * Creates a crossed-quad 3D volumetric glowing ribbon (thick from every camera angle, unlike 1px THREE.Line)
   */
  private createVolumetricRibbon(
    segments: number,
    halfWidth: number,
    colorHex: string,
    opacity = 0.92
  ): VolumetricRibbon {
    const vertCount = segments * 4; // 2 perpendicular strips * 2 verts per sample
    const positions = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);
    const indices: number[] = [];

    const baseCol = new THREE.Color(colorHex);
    const hotCol = new THREE.Color('#ffffff');
    const tmp = new THREE.Color();

    for (let i = 0; i < segments; i++) {
      const t = i / (segments - 1); // 0 = tail, 1 = head
      const fade = Math.pow(t, 1.55) * 0.78;
      tmp.copy(baseCol).lerp(hotCol, Math.pow(t, 4.0) * 0.16);
      const r = tmp.r * fade;
      const g = tmp.g * fade;
      const b = tmp.b * fade;

      // Strip A (indices 2*i, 2*i+1) & Strip B (indices 2*segments + 2*i, 2*segments + 2*i+1)
      const a0 = i * 2;
      const a1 = i * 2 + 1;
      const b0 = segments * 2 + i * 2;
      const b1 = segments * 2 + i * 2 + 1;
      for (const vi of [a0, a1, b0, b1]) {
        colors[vi * 3] = r;
        colors[vi * 3 + 1] = g;
        colors[vi * 3 + 2] = b;
      }

      if (i < segments - 1) {
        const na0 = (i + 1) * 2;
        const na1 = (i + 1) * 2 + 1;
        indices.push(a0, a1, na0, a1, na1, na0);

        const nb0 = segments * 2 + (i + 1) * 2;
        const nb1 = segments * 2 + (i + 1) * 2 + 1;
        indices.push(b0, b1, nb0, b1, nb1, nb0);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(indices);

    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    mesh.frustumCulled = false;
    return { mesh, positions, segments, halfWidth };
  }

  private updateVolumetricRibbon(ribbon: VolumetricRibbon, samplePts: Float32Array): void {
    const N = ribbon.segments;
    const pos = ribbon.positions;
    const hw = ribbon.halfWidth;

    for (let i = 0; i < N; i++) {
      const px = samplePts[i * 3];
      const py = samplePts[i * 3 + 1];
      const pz = samplePts[i * 3 + 2];

      const iPrev = Math.max(0, i - 1);
      const iNext = Math.min(N - 1, i + 1);
      let tx = samplePts[iNext * 3] - samplePts[iPrev * 3];
      let ty = samplePts[iNext * 3 + 1] - samplePts[iPrev * 3 + 1];
      let tz = samplePts[iNext * 3 + 2] - samplePts[iPrev * 3 + 2];
      const tLen = Math.hypot(tx, ty, tz) || 1;
      tx /= tLen;
      ty /= tLen;
      tz /= tLen;

      // Orthonormal frame (N1, N2) perpendicular to tangent T
      const upX = Math.abs(ty) > 0.9 ? 1 : 0;
      const upY = Math.abs(ty) > 0.9 ? 0 : 1;
      let n1x = ty * 0 - tz * upY;
      let n1y = tz * upX - tx * 0;
      let n1z = tx * upY - ty * upX;
      const n1Len = Math.hypot(n1x, n1y, n1z) || 1;
      n1x /= n1Len;
      n1y /= n1Len;
      n1z /= n1Len;

      const n2x = ty * n1z - tz * n1y;
      const n2y = tz * n1x - tx * n1z;
      const n2z = tx * n1y - ty * n1x;

      const t = i / (N - 1);
      const tipTaper = i > N - 4 ? Math.sin(((N - 1 - i) / 3) * Math.PI * 0.5 + 0.35) : 1.0;
      const w = hw * (0.1 + 0.9 * Math.pow(t, 0.7)) * Math.min(1, tipTaper);

      const a0 = i * 2 * 3;
      const a1 = (i * 2 + 1) * 3;
      pos[a0] = px - n1x * w;
      pos[a0 + 1] = py - n1y * w;
      pos[a0 + 2] = pz - n1z * w;
      pos[a1] = px + n1x * w;
      pos[a1 + 1] = py + n1y * w;
      pos[a1 + 2] = pz + n1z * w;

      const b0 = (N * 2 + i * 2) * 3;
      const b1 = (N * 2 + i * 2 + 1) * 3;
      pos[b0] = px - n2x * w;
      pos[b0 + 1] = py - n2y * w;
      pos[b0 + 2] = pz - n2z * w;
      pos[b1] = px + n2x * w;
      pos[b1 + 1] = py + n2y * w;
      pos[b1 + 2] = pz + n2z * w;
    }

    (ribbon.mesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  /**
   * 4th Mode — Pro-Grade "Kozmik Akış" (NASA SVS / Galactic Wave & Hubble Cosmology Visualization):
   * - Sub-view 1 ("wave"): Milky Way volumetric barred-spiral disc + pinpoint stardust + holographic vertical wave curtain (Z -> 0)
   * - Sub-view 2 ("helix"): Dynamic close-up follow-cam tracking the 220 km/s Sun, 60° tilted Ecliptic frame, and 3D corkscrew planet ribbons
   * - Sub-view 3 ("hubble"): Cosmological polar spacetime metric grid + 64 receding 3D spiral galaxies with radial Doppler redshift streaks
   */
  private buildCosmosJourney(): void {
    this.cosmosGroup = new THREE.Group();
    this.cosmosGroup.visible = false;
    this.scene.add(this.cosmosGroup);

    this.cosmosWaveSystemGroup = new THREE.Group();
    this.cosmosGroup.add(this.cosmosWaveSystemGroup);

    let seed = 9001;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // 1A. Volumetric GLSL Barred-Spiral Milky Way Plane + Galactocentric Coordinate Grid (Z = 0)
    this.cosmosMilkyWayMat = createMilkyWayDiscMaterial();
    const mwPlane = new THREE.Mesh(new THREE.PlaneGeometry(76, 76), this.cosmosMilkyWayMat);
    mwPlane.rotation.x = -Math.PI / 2;
    this.cosmosWaveSystemGroup.add(mwPlane);

    // 1B. Razor-Fine Pinpoint Micro-Stardust Streams (12,500 crisp stars — zero blurry dots!)
    const galCount = 12500;
    const galPos = new Float32Array(galCount * 3);
    const galCol = new Float32Array(galCount * 3);
    const coreC = new THREE.Color('#fef3c7');
    const midAmber = new THREE.Color('#f59e0b');
    const armBlue = new THREE.Color('#bae6fd');
    const armSilver = new THREE.Color('#e2e8f0');

    for (let i = 0; i < galCount; i++) {
      const isBulge = i < 1800;
      const isConcentricStream = !isBulge && i < 5200; // Crisp concentric lanes like image.png
      const r = isBulge
        ? Math.pow(rand(), 1.8) * 6.2
        : isConcentricStream
          ? 5.5 + Math.floor(rand() * 11) * 2.45 + (rand() - 0.5) * 0.65
          : 4.5 + Math.pow(rand(), 0.88) * 31.5;

      const armIdx = i % 4;
      const spiralTwist = Math.log(Math.max(r / 38, 0.05)) * 2.7;
      const armSpread = isBulge
        ? rand() * Math.PI * 2
        : isConcentricStream
          ? rand() * Math.PI * 2
          : (rand() + rand() - 1) * 0.28;
      const angle = (armIdx * Math.PI) / 2 + spiralTwist + armSpread;

      const thickness = isBulge ? (1 - r / 7.5) * 1.1 + 0.12 : 0.08 + (r / 38) * 0.22;
      const y = (rand() + rand() - 1) * thickness;

      galPos[i * 3] = Math.cos(angle) * r;
      galPos[i * 3 + 1] = y;
      galPos[i * 3 + 2] = Math.sin(angle) * r;

      const t = Math.min(1, r / 34);
      const c = new THREE.Color();
      if (isBulge) {
        c.lerpColors(coreC, midAmber, Math.min(1, r / 6.5));
      } else if (isConcentricStream) {
        c.lerpColors(coreC, armSilver, t * 0.85);
      } else {
        c.lerpColors(coreC, armBlue, Math.pow(t, 0.7));
      }
      const bright = isBulge ? 0.85 : 0.45 + rand() * 0.5;
      galCol[i * 3] = c.r * bright;
      galCol[i * 3 + 1] = c.g * bright;
      galCol[i * 3 + 2] = c.b * bright;
    }

    const galGeo = new THREE.BufferGeometry();
    galGeo.setAttribute('position', new THREE.BufferAttribute(galPos, 3));
    galGeo.setAttribute('color', new THREE.BufferAttribute(galCol, 3));
    this.cosmosGalacticDisc = new THREE.Points(
      galGeo,
      new THREE.PointsMaterial({
        size: 0.24,
        sizeAttenuation: true,
        map: createCoronaGlowTexture(),
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.cosmosWaveSystemGroup.add(this.cosmosGalacticDisc);

    // Galactic Center (Sagittarius A*) refined core halo + label anchor
    const sgrAnchor = new THREE.Group();
    const coreGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createCoronaGlowTexture(),
        color: 0xfde68a,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    coreGlow.scale.set(10.5, 5.2, 1);
    sgrAnchor.add(coreGlow);
    this.cosmosWaveSystemGroup.add(sgrAnchor);

    this.createLabel(
      'cosmos-sgr',
      'Samanyolu Merkezi · Sgr A*',
      sgrAnchor,
      1.8,
      '#fde68a',
      ['cosmos'],
      ['wave']
    );
    this.createLabel(
      'cosmos-local-group',
      'Samanyolu · Yerel Gözlemci (z = 0)',
      sgrAnchor,
      2.2,
      '#fde68a',
      ['cosmos'],
      ['hubble']
    );

    // 1C. Sun's Galactocentric Reference Circle (R = 21.0 => 26.000 IY, Z = 0 Midplane)
    const galOrbitPts: THREE.Vector3[] = [];
    const fullWavePts: THREE.Vector3[] = [];
    const fullPeriod = (Math.PI * 2) / 0.26;
    const tmpWave = new THREE.Vector3();
    for (let i = 0; i < 240; i++) {
      const frac = i / 240;
      const a = frac * Math.PI * 2;
      galOrbitPts.push(new THREE.Vector3(Math.cos(a) * 21, 0, Math.sin(a) * 21));
      this.evalCosmosSunPos(frac * fullPeriod, tmpWave);
      fullWavePts.push(tmpWave.clone());
    }
    this.cosmosWaveSystemGroup.add(
      new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(galOrbitPts),
        new THREE.LineBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.28,
          blending: THREE.AdditiveBlending,
        })
      )
    );
    // Faint 360° Full Wave Orbit Preview showing all 4 crests & troughs around the Milky Way
    this.cosmosWaveSystemGroup.add(
      new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(fullWavePts),
        new THREE.LineBasicMaterial({
          color: 0xfbbf24,
          transparent: true,
          opacity: 0.16,
          blending: THREE.AdditiveBlending,
        })
      )
    );

    // 2A. Holographic Galactic Wave Curtain (connects Sun's wave trajectory vertically to Z = 0 Midplane!)
    const curtainSegs = 160;
    const curtainPos = new Float32Array(curtainSegs * 2 * 3);
    const curtainCol = new Float32Array(curtainSegs * 2 * 3);
    const curtainIdx: number[] = [];
    for (let i = 0; i < curtainSegs - 1; i++) {
      const a = i * 2;
      const b = i * 2 + 1;
      const c = (i + 1) * 2;
      const d = (i + 1) * 2 + 1;
      curtainIdx.push(a, b, c, b, d, c);
    }
    this.cosmosWaveCurtainGeo = new THREE.BufferGeometry();
    this.cosmosWaveCurtainGeo.setAttribute('position', new THREE.BufferAttribute(curtainPos, 3));
    this.cosmosWaveCurtainGeo.setAttribute('color', new THREE.BufferAttribute(curtainCol, 3));
    this.cosmosWaveCurtainGeo.setIndex(curtainIdx);
    const waveCurtainMesh = new THREE.Mesh(
      this.cosmosWaveCurtainGeo,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    waveCurtainMesh.frustumCulled = false;
    this.cosmosWaveSystemGroup.add(waveCurtainMesh);

    // Crisp vertical altitude drop-ticks inside the wave curtain
    const tickCount = 28;
    this.cosmosAltitudeTicksGeo = new THREE.BufferGeometry();
    this.cosmosAltitudeTicksGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(tickCount * 2 * 3), 3)
    );
    const altitudeTicks = new THREE.LineSegments(
      this.cosmosAltitudeTicksGeo,
      new THREE.LineBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.32,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    altitudeTicks.frustumCulled = false;
    this.cosmosWaveSystemGroup.add(altitudeTicks);

    // Live Galactic Midplane Projection Node (slides at Z = 0 directly below/above the Sun) + Laser Drop-Line
    this.cosmosMidplaneNode = new THREE.Group();
    const projRing = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.48, 32),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    projRing.rotation.x = -Math.PI / 2;
    const projDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.14, 20),
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95,
      })
    );
    projDot.rotation.x = -Math.PI / 2;
    this.cosmosMidplaneNode.add(projRing, projDot);
    this.cosmosWaveSystemGroup.add(this.cosmosMidplaneNode);

    this.createLabel(
      'cosmos-midplane',
      'Galaktik Düzlem · Z = 0',
      this.cosmosMidplaneNode,
      -0.45,
      '#38bdf8',
      ['cosmos'],
      ['wave']
    );

    this.cosmosDropLaserGeo = new THREE.BufferGeometry();
    this.cosmosDropLaserGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(6), 3)
    );
    const dropLaser = new THREE.Line(
      this.cosmosDropLaserGeo,
      new THREE.LineBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
      })
    );
    dropLaser.frustumCulled = false;
    this.cosmosWaveSystemGroup.add(dropLaser);

    // 2B. Traveling Sun + 60° Tilted Holographic Ecliptic Frame + 220 km/s Velocity Vector Arrow
    this.cosmosSunGroup = new THREE.Group();
    const miniSun = new THREE.Mesh(new THREE.SphereGeometry(0.58, 32, 32), this.sunPlasmaMat);
    const miniSunGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createCoronaGlowTexture(),
        color: 0xfdba74,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    miniSunGlow.scale.set(3.4, 3.4, 1);
    this.cosmosSunGroup.add(miniSun, miniSunGlow);

    // 60° Ecliptic Reference Plane & Forward Velocity Vector (oriented dynamically in updateCosmosJourney)
    this.cosmosEclipticFrame = new THREE.Group();
    const eclipticRing = new THREE.Mesh(
      new THREE.RingGeometry(4.02, 4.12, 64),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const eclipticFill = new THREE.Mesh(
      new THREE.CircleGeometry(4.05, 48),
      new THREE.MeshBasicMaterial({
        color: 0x0ea5e9,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.055,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    // Forward 220 km/s velocity vector shaft + arrowhead (aligned along local +Z of cosmosSunGroup)
    const velShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 2.2, 12),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.85,
      })
    );
    velShaft.rotation.x = Math.PI / 2;
    velShaft.position.z = 1.45;
    const velHead = new THREE.Mesh(
      new THREE.ConeGeometry(0.13, 0.38, 16),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    velHead.rotation.x = Math.PI / 2;
    velHead.position.z = 2.65;

    // Tilt the ecliptic disc by 30° from perpendicular (i.e. 60° inclination to galactic forward vector +Z!)
    const eclipticDiscHolder = new THREE.Group();
    eclipticDiscHolder.add(eclipticRing, eclipticFill);
    eclipticDiscHolder.rotation.x = THREE.MathUtils.degToRad(30);
    this.cosmosEclipticFrame.add(eclipticDiscHolder, velShaft, velHead);
    this.cosmosSunGroup.add(this.cosmosEclipticFrame);
    this.cosmosWaveSystemGroup.add(this.cosmosSunGroup);

    this.createLabel(
      'cosmos-sun',
      'Güneş · 220 km/s',
      this.cosmosSunGroup,
      1.05,
      '#f59e0b',
      ['cosmos'],
      ['wave', 'helix']
    );

    // Thick Volumetric Golden Galactic Wave Ribbon behind the Sun
    this.cosmosSunRibbon = this.createVolumetricRibbon(160, 0.12, '#fbbf24', 0.85);
    this.cosmosWaveSystemGroup.add(this.cosmosSunRibbon.mesh);

    // 2C. 60°-Tilted Helical Corkscrew Planets with Textured Spheres & Volumetric 3D Ribbons
    const helixSpecs: {
      key: BodyId;
      r: number;
      speed: number;
      size: number;
      phase: number;
      trailColor: string;
      width: number;
    }[] = [
      { key: 'earth', r: 1.35, speed: 6.4, size: 0.21, phase: 0.4, trailColor: '#38bdf8', width: 0.042 },
      { key: 'mars', r: 1.98, speed: 4.8, size: 0.17, phase: 2.1, trailColor: '#fb7185', width: 0.038 },
      { key: 'jupiter', r: 2.88, speed: 3.2, size: 0.34, phase: 3.8, trailColor: '#fbbf24', width: 0.054 },
      { key: 'saturn', r: 3.85, speed: 2.2, size: 0.29, phase: 5.2, trailColor: '#fde68a', width: 0.048 },
    ];

    helixSpecs.forEach((spec) => {
      const p = PLANET_DATA[spec.key];
      const tex =
        spec.key === 'earth'
          ? createEarthFallbackTexture()
          : createDetailedPlanetTexture(spec.key);
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(spec.size, 24, 24),
        new THREE.MeshBasicMaterial({ map: tex })
      );
      // Crisp planetary glow halo so small planets stand out clearly
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: createCoronaGlowTexture(),
          color: new THREE.Color(spec.trailColor),
          transparent: true,
          opacity: 0.5,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.scale.setScalar(spec.size * 3.5);
      mesh.add(halo);

      if (spec.key === 'saturn') {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(spec.size * 1.4, spec.size * 2.35, 36),
          new THREE.MeshBasicMaterial({
            map: createSaturnRingTexture(),
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.88,
          })
        );
        ring.rotation.x = Math.PI / 2.3;
        mesh.add(ring);
      }
      this.cosmosWaveSystemGroup.add(mesh);

      const ribbon = this.createVolumetricRibbon(140, spec.width, spec.trailColor, 0.78);
      this.cosmosWaveSystemGroup.add(ribbon.mesh);

      // Clean non-overlapping planet labels in close-up "60° Burgu" sub-view
      this.createLabel(
        `cosmos-${spec.key}`,
        `${p.name.split(' ')[0]} · 60° Helis`,
        mesh,
        spec.size + 0.35,
        spec.trailColor,
        ['cosmos'],
        ['helix']
      );

      this.cosmosPlanetHelices.push({
        key: spec.key,
        mesh,
        orbitRadius: spec.r,
        angularSpeed: spec.speed,
        phase: spec.phase,
        ribbon,
      });
    });

    // 3. Dedicated Hubble Expanding Universe Layer (Polar Spacetime Metric Grid + 64 3D Spiral Galaxies + Doppler Streaks)
    this.cosmosHubbleGroup = new THREE.Group();
    this.cosmosGroup.add(this.cosmosHubbleGroup);

    // 3A. Polar Spacetime Coordinate Spokes (16 radial rays from Local Observer)
    const spokePts: THREE.Vector3[] = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      spokePts.push(
        new THREE.Vector3(Math.cos(a) * 11, -0.3, Math.sin(a) * 11),
        new THREE.Vector3(Math.cos(a) * 118, -0.3, Math.sin(a) * 118)
      );
    }
    this.cosmosHubbleGroup.add(
      new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(spokePts),
        new THREE.LineBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.16,
          blending: THREE.AdditiveBlending,
        })
      )
    );

    // 3B. Reference Redshift Horizon Rings (z = 0.3 Near, z = 0.8 Mid, z = 1.6 Cosmic Redshift Horizon)
    const horizonSpecs = [
      { r: 40, color: 0x38bdf8, opacity: 0.32, labelId: 'cosmos-z-near', label: 'Yakın Uzay · z ≈ 0.3', hex: '#38bdf8', ang: 0.42 },
      { r: 74, color: 0xfbbf24, opacity: 0.34, labelId: 'cosmos-z-mid', label: 'Orta Mesafe · z ≈ 0.8 (~155.000 km/s)', hex: '#fbbf24', ang: 2.52 },
      { r: 108, color: 0xf43f5e, opacity: 0.38, labelId: 'cosmos-z-far', label: 'Kozmik Ufuk · z > 1.5 (Kızıla Kayma)', hex: '#f43f5e', ang: 1.85 },
    ];
    horizonSpecs.forEach((hz) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < 128; i++) {
        const a = (i / 128) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * hz.r, -0.3, Math.sin(a) * hz.r));
      }
      this.cosmosHubbleGroup.add(
        new THREE.LineLoop(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({
            color: hz.color,
            transparent: true,
            opacity: hz.opacity,
            blending: THREE.AdditiveBlending,
          })
        )
      );
      const anchor = new THREE.Object3D();
      anchor.position.set(Math.cos(hz.ang) * hz.r, 0, Math.sin(hz.ang) * hz.r);
      this.cosmosHubbleGroup.add(anchor);
      this.createLabel(hz.labelId, hz.label, anchor, 1.5, hz.hex, ['cosmos'], ['hubble']);
    });

    // 3C. Animated Stretching Spacetime Metric Wave Rings (razor-sharp expanding laser circles)
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.995, 1.0, 128),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.2,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.3;
      this.cosmosHubbleGroup.add(ring);
      this.cosmosMetricRings.push(ring);
    }

    // 3D. 64 Photorealistic Miniature 3D Spiral Galaxies + Radial Doppler Velocity Streaks
    const hubbleGalCount = 64;
    const galSpriteTex = createSpiralGalaxySpriteTexture(true);
    const streakPositions = new Float32Array(hubbleGalCount * 2 * 3);
    const streakColors = new Float32Array(hubbleGalCount * 2 * 3);

    for (let i = 0; i < hubbleGalCount; i++) {
      const u = (rand() - 0.5) * 0.85; // Wide cosmic slab framing
      const theta = (i / hubbleGalCount) * Math.PI * 2 + (rand() - 0.5) * 0.25;
      const cosEl = Math.sqrt(Math.max(0.1, 1 - u * u));
      const dir = new THREE.Vector3(cosEl * Math.cos(theta), u * 0.52, cosEl * Math.sin(theta)).normalize();

      const spMat = new THREE.SpriteMaterial({
        map: galSpriteTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        rotation: rand() * Math.PI,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(spMat);
      this.cosmosHubbleGroup.add(sprite);

      this.cosmosHubbleGalaxies.push({
        sprite,
        dir,
        baseProgress: i / hubbleGalCount + rand() * 0.02,
        baseScale: 4.8 + rand() * 3.4,
      });
    }

    this.cosmosHubbleStreaksGeo = new THREE.BufferGeometry();
    this.cosmosHubbleStreaksGeo.setAttribute('position', new THREE.BufferAttribute(streakPositions, 3));
    this.cosmosHubbleStreaksGeo.setAttribute('color', new THREE.BufferAttribute(streakColors, 3));
    const streaks = new THREE.LineSegments(
      this.cosmosHubbleStreaksGeo,
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    streaks.frustumCulled = false;
    this.cosmosHubbleGroup.add(streaks);

    this.evalCosmosSunPos(this.cosmosTime, this.cosmosPrevSunWorld);
    this.updateCosmosJourney(0);
  }

  /**
   * Computes Sun's 3D Galactic Wave position (galactocentric orbit R=21 + 4 sinusoidal vertical oscillations per orbit)
   */
  private evalCosmosSunPos(t: number, out: THREE.Vector3): THREE.Vector3 {
    const galR = 21.0;
    const galOmega = 0.26;
    const waveFreq = 4.0; // Exact 4 crests per 360° orbit so the full wave guide closes seamlessly
    const waveAmp = 3.35; // Exaggerated ±100 ly vertical excursion for clear scientific visualization
    const theta = t * galOmega;
    out.set(
      Math.cos(theta) * galR,
      Math.sin(theta * waveFreq) * waveAmp,
      Math.sin(theta) * galR
    );
    return out;
  }

  private evalCosmosHelixPos(
    t: number,
    helix: CosmosPlanetHelix,
    out: THREE.Vector3
  ): THREE.Vector3 {
    const sunP = new THREE.Vector3();
    const sunNext = new THREE.Vector3();
    this.evalCosmosSunPos(t, sunP);
    this.evalCosmosSunPos(t + 0.015, sunNext);

    // Local Frenet frame tilted 60° to galactic forward velocity (true 60.2° ecliptic-galactic tilt!)
    const forward = sunNext.sub(sunP).normalize();
    const worldUp = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(forward, worldUp).normalize();
    const normalUp = new THREE.Vector3().crossVectors(right, forward).normalize();
    const tiltedUp = normalUp
      .clone()
      .multiplyScalar(Math.cos(1.0472))
      .addScaledVector(forward, Math.sin(1.0472))
      .normalize();

    const ang = t * helix.angularSpeed + helix.phase;
    out
      .copy(sunP)
      .addScaledVector(right, Math.cos(ang) * helix.orbitRadius)
      .addScaledVector(tiltedUp, Math.sin(ang) * helix.orbitRadius);
    return out;
  }

  private updateCosmosJourney(dt: number): void {
    this.cosmosTime += dt;
    const tNow = this.cosmosTime;
    const cosmosView = store.get().cosmosView;
    const isHubble = cosmosView === 'hubble';

    // Smoothly transition Milky Way scale (1.0 in Galactic Wave/Helix, 0.34 in Cosmological Hubble view)
    const targetScale = isHubble ? 0.34 : 1.0;
    const curScale = THREE.MathUtils.lerp(this.cosmosWaveSystemGroup.scale.x, targetScale, dt > 0 ? Math.min(1, dt * 6 + 0.08) : 1);
    this.cosmosWaveSystemGroup.scale.setScalar(curScale);
    this.cosmosHubbleGroup.visible = isHubble;

    // Update GLSL Milky Way plane & pinpoint micro-stardust rotation
    if (this.cosmosMilkyWayMat) this.cosmosMilkyWayMat.uniforms.uTime.value = tNow;
    this.cosmosGalacticDisc.rotation.y = -tNow * 0.032;

    // Update Sun position, Frenet orientation (for 60° ecliptic ring & 220 km/s velocity arrow), and midplane laser
    const sunP = new THREE.Vector3();
    const sunNext = new THREE.Vector3();
    this.evalCosmosSunPos(tNow, sunP);
    this.evalCosmosSunPos(tNow + 0.02, sunNext);
    this.cosmosSunGroup.position.copy(sunP);
    this.cosmosSunGroup.lookAt(sunNext);
    this.cosmosEclipticFrame.visible = !isHubble;

    // Update Midplane Z=0 projection ring & vertical drop laser
    this.cosmosMidplaneNode.position.set(sunP.x, 0.02, sunP.z);
    this.cosmosMidplaneNode.visible = !isHubble;
    const dropArr = (this.cosmosDropLaserGeo.attributes.position as THREE.BufferAttribute).array as Float32Array;
    dropArr[0] = sunP.x;
    dropArr[1] = 0.02;
    dropArr[2] = sunP.z;
    dropArr[3] = sunP.x;
    dropArr[4] = sunP.y;
    dropArr[5] = sunP.z;
    this.cosmosDropLaserGeo.attributes.position.needsUpdate = true;

    // Update Volumetric Sun Wave Ribbon & Holographic Vertical Wave Curtain (spanning 1.5+ wave cycles!)
    const sunSegs = this.cosmosSunRibbon.segments;
    const trailWindow = 8.4;
    const sampleVec = new THREE.Vector3();
    const curtainPos = (this.cosmosWaveCurtainGeo.attributes.position as THREE.BufferAttribute).array as Float32Array;
    const curtainCol = (this.cosmosWaveCurtainGeo.attributes.color as THREE.BufferAttribute).array as Float32Array;
    const northCol = new THREE.Color('#fbbf24'); // Golden-amber above Galactic Plane (+Z)
    const southCol = new THREE.Color('#38bdf8'); // Cyan-blue below Galactic Plane (-Z)

    for (let i = 0; i < sunSegs; i++) {
      const frac = i / (sunSegs - 1);
      const ts = tNow - (1 - frac) * trailWindow;
      this.evalCosmosSunPos(ts, sampleVec);

      this.cosmosSunSampleBuf[i * 3] = sampleVec.x;
      this.cosmosSunSampleBuf[i * 3 + 1] = sampleVec.y;
      this.cosmosSunSampleBuf[i * 3 + 2] = sampleVec.z;

      // Curtain bottom vertex on Z=0 Midplane, top vertex on Sun's wave
      const c0 = i * 2 * 3;
      const c1 = (i * 2 + 1) * 3;
      curtainPos[c0] = sampleVec.x;
      curtainPos[c0 + 1] = 0;
      curtainPos[c0 + 2] = sampleVec.z;
      curtainPos[c1] = sampleVec.x;
      curtainPos[c1 + 1] = sampleVec.y;
      curtainPos[c1 + 2] = sampleVec.z;

      const fade = Math.pow(frac, 1.35);
      const tint = sampleVec.y >= 0 ? northCol : southCol;
      curtainCol[c0] = tint.r * fade * 0.25;
      curtainCol[c0 + 1] = tint.g * fade * 0.25;
      curtainCol[c0 + 2] = tint.b * fade * 0.25;
      curtainCol[c1] = tint.r * fade * 0.95;
      curtainCol[c1 + 1] = tint.g * fade * 0.95;
      curtainCol[c1 + 2] = tint.b * fade * 0.95;
    }
    this.updateVolumetricRibbon(this.cosmosSunRibbon, this.cosmosSunSampleBuf);
    this.cosmosWaveCurtainGeo.attributes.position.needsUpdate = true;
    this.cosmosWaveCurtainGeo.attributes.color.needsUpdate = true;

    // Update 28 vertical altitude drop-ticks inside the wave curtain
    const tickArr = (this.cosmosAltitudeTicksGeo.attributes.position as THREE.BufferAttribute).array as Float32Array;
    const tickCount = 28;
    for (let k = 0; k < tickCount; k++) {
      const frac = (k + 1) / (tickCount + 1);
      const ts = tNow - (1 - frac) * trailWindow;
      this.evalCosmosSunPos(ts, sampleVec);
      const idx = k * 6;
      tickArr[idx] = sampleVec.x;
      tickArr[idx + 1] = 0;
      tickArr[idx + 2] = sampleVec.z;
      tickArr[idx + 3] = sampleVec.x;
      tickArr[idx + 4] = sampleVec.y;
      tickArr[idx + 5] = sampleVec.z;
    }
    this.cosmosAltitudeTicksGeo.attributes.position.needsUpdate = true;

    // Update 60° Helical Corkscrew Planets & Volumetric 3D Ribbons
    const pSegs = 140;
    const pSpan = 3.2;
    this.cosmosPlanetHelices.forEach((helix) => {
      for (let i = 0; i < pSegs; i++) {
        const ts = tNow - (1 - i / (pSegs - 1)) * pSpan;
        this.evalCosmosHelixPos(ts, helix, sampleVec);
        this.cosmosPlanetSampleBuf[i * 3] = sampleVec.x;
        this.cosmosPlanetSampleBuf[i * 3 + 1] = sampleVec.y;
        this.cosmosPlanetSampleBuf[i * 3 + 2] = sampleVec.z;
      }
      helix.mesh.position.set(
        this.cosmosPlanetSampleBuf[(pSegs - 1) * 3],
        this.cosmosPlanetSampleBuf[(pSegs - 1) * 3 + 1],
        this.cosmosPlanetSampleBuf[(pSegs - 1) * 3 + 2]
      );
      this.updateVolumetricRibbon(helix.ribbon, this.cosmosPlanetSampleBuf);
    });

    // Lockstep camera tracking in 'helix' close-up view (moves camera smoothly with the 220 km/s Sun!)
    const sunWorldNow = sunP.clone().multiplyScalar(curScale);
    if (cosmosView === 'helix' && dt > 0) {
      const deltaSun = sunWorldNow.clone().sub(this.cosmosPrevSunWorld);
      if (this.desiredCamPos) {
        this.desiredCamPos.add(deltaSun);
        this.desiredTarget.add(deltaSun);
      } else {
        this.camera.position.add(deltaSun);
        this.controls.target.add(deltaSun);
      }
    }
    this.cosmosPrevSunWorld.copy(sunWorldNow);

    // Update Hubble Expanding Universe: 64 3D Spiral Galaxies + Radial Doppler Velocity Streaks (v = H₀·d)
    if (isHubble) {
      const nearBlue = new THREE.Color('#bae6fd');
      const midGold = new THREE.Color('#fbbf24');
      const farCrimson = new THREE.Color('#f43f5e');
      const tmpC = new THREE.Color();
      const sPos = (this.cosmosHubbleStreaksGeo.attributes.position as THREE.BufferAttribute).array as Float32Array;
      const sCol = (this.cosmosHubbleStreaksGeo.attributes.color as THREE.BufferAttribute).array as Float32Array;

      for (let i = 0; i < this.cosmosHubbleGalaxies.length; i++) {
        const item = this.cosmosHubbleGalaxies[i];
        let prog = (item.baseProgress + tNow * 0.048) % 1;
        if (prog < 0) prog += 1;

        // Exponential Hubble radial expansion: R = 18 .. 122
        const r = 18 + Math.pow(prog, 1.48) * 104;
        const tailLen = 2.2 + Math.pow(prog, 1.5) * 13.5; // Velocity vector grows with distance (v = H₀·d)!
        const rTail = Math.max(12, r - tailLen);

        item.sprite.position.copy(item.dir).multiplyScalar(r);
        if (prog < 0.44) {
          tmpC.lerpColors(nearBlue, midGold, prog / 0.44);
        } else {
          tmpC.lerpColors(midGold, farCrimson, (prog - 0.44) / 0.56);
        }

        const fade = Math.sin(prog * Math.PI);
        const mat = item.sprite.material as THREE.SpriteMaterial;
        mat.color.copy(tmpC);
        mat.opacity = fade * 0.95;
        const sc = item.baseScale * (0.75 + prog * 0.55);
        item.sprite.scale.set(sc, sc, 1);

        const idx = i * 6;
        sPos[idx] = item.dir.x * rTail;
        sPos[idx + 1] = item.dir.y * rTail;
        sPos[idx + 2] = item.dir.z * rTail;
        sPos[idx + 3] = item.dir.x * r;
        sPos[idx + 4] = item.dir.y * r;
        sPos[idx + 5] = item.dir.z * r;

        sCol[idx] = 0;
        sCol[idx + 1] = 0;
        sCol[idx + 2] = 0;
        sCol[idx + 3] = tmpC.r * fade * 0.9;
        sCol[idx + 4] = tmpC.g * fade * 0.9;
        sCol[idx + 5] = tmpC.b * fade * 0.9;
      }
      this.cosmosHubbleStreaksGeo.attributes.position.needsUpdate = true;
      this.cosmosHubbleStreaksGeo.attributes.color.needsUpdate = true;

      this.cosmosMetricRings.forEach((ring, idx) => {
        const p = ((tNow * 0.11 + idx / this.cosmosMetricRings.length) % 1 + 1) % 1;
        const scale = 18 + p * 102;
        ring.scale.set(scale, scale, 1);
        const mat = ring.material as THREE.MeshBasicMaterial;
        mat.color.setHSL(0.56 - p * 0.54, 0.9, 0.58);
        mat.opacity = Math.sin(p * Math.PI) * 0.28;
      });
    }

    // Live Galactic Elevation Telemetry DOM readout (~15 Hz, zero store churn)
    this.cosmosDomTick += dt;
    if (this.cosmosDomTick > 0.06 || dt === 0) {
      this.cosmosDomTick = 0;
      const zLy = Math.round((sunP.y / 3.35) * 100);
      const zEl = document.getElementById('ui-cosmos-z-val');
      const barEl = document.getElementById('ui-cosmos-z-bar');
      if (zEl) {
        const sign = zLy > 0 ? '+' : '';
        const hemi = zLy >= 0 ? 'Kuzey' : 'Güney';
        zEl.textContent = `${sign}${zLy} IY · ${hemi}`;
        zEl.style.color = zLy >= 0 ? '#fde68a' : '#7dd3fc';
      }
      if (barEl) {
        const pct = 50 + (zLy / 100) * 46;
        barEl.style.left = `${Math.max(4, Math.min(96, pct))}%`;
        barEl.style.background = zLy >= 0 ? '#fbbf24' : '#38bdf8';
      }
    }
  }

  private loadSatelliteTextures(): void {
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');

    // Failsafe timer so intro overlay always lifts smoothly even on slow/offline connections
    const introTimer = window.setTimeout(() => {
      if (!store.get().introReady) store.set({ introReady: true });
    }, 1100);

    // Load bundled real 4K ESO 360° Milky Way photographic skybox panorama
    loader.load(TEXTURE_URLS.milkyWay4k, (mwTex) => {
      mwTex.colorSpace = THREE.SRGBColorSpace;
      mwTex.anisotropy = 8;
      this.skyboxMat.uniforms.uSkyMap.value = mwTex;
    });

    loader.load(
      TEXTURE_URLS.earthDay,
      (dayTex) => {
        dayTex.colorSpace = THREE.SRGBColorSpace;
        dayTex.anisotropy = 8;
        this.earthShaderMat.uniforms.uDayMap.value = dayTex;
        if (this.comparisonEarthMat) {
          this.comparisonEarthMat.map = dayTex;
          this.comparisonEarthMat.needsUpdate = true;
        }
        window.clearTimeout(introTimer);
        store.set({ textureQuality: 'nasa-2k', introReady: true });
      },
      undefined,
      () => {
        window.clearTimeout(introTimer);
        store.set({ textureQuality: 'procedural', introReady: true });
      }
    );

    loader.load(TEXTURE_URLS.earthNormal, (normTex) => {
      normTex.anisotropy = 4;
      this.earthShaderMat.uniforms.uNormalMap.value = normTex;
      this.earthShaderMat.uniforms.uUseNormalMap.value = 1.0;
    });

    loader.load(TEXTURE_URLS.earthSpecular, (specTex) => {
      this.earthShaderMat.uniforms.uSpecMap.value = specTex;
      this.earthShaderMat.uniforms.uUseSpecMap.value = 1.0;
    });

    loader.load(TEXTURE_URLS.earthLights, (lightsTex) => {
      lightsTex.colorSpace = THREE.SRGBColorSpace;
      lightsTex.anisotropy = 4;
      this.earthShaderMat.uniforms.uNightMap.value = lightsTex;
    });

    loader.load(TEXTURE_URLS.earthClouds, (cloudTex) => {
      cloudTex.colorSpace = THREE.SRGBColorSpace;
      const mat = this.earthCloudsMesh.material as THREE.MeshLambertMaterial;
      mat.map = cloudTex;
      mat.opacity = 0.78;
      mat.needsUpdate = true;
      this.earthShaderMat.uniforms.uCloudMap.value = cloudTex;
      this.earthShaderMat.uniforms.uUseCloudShadow.value = store.get().showClouds ? 1.0 : 0.0;
      this.earthCloudsMesh.visible = store.get().showClouds;
    });

    loader.load(TEXTURE_URLS.moon, (moonTex) => {
      moonTex.colorSpace = THREE.SRGBColorSpace;
      moonTex.anisotropy = 4;
      this.moonMaterial.map = moonTex;
      this.moonMaterial.bumpMap = moonTex;
      this.moonMaterial.bumpScale = 0.025;
      this.moonMaterial.needsUpdate = true;
    });

    // Load 2K textures for all 7 Solar System planets (keeps procedural fallback on error)
    const planetTexMap: Partial<Record<BodyId, string>> = {
      mercury: TEXTURE_URLS.mercury,
      venus: TEXTURE_URLS.venus,
      mars: TEXTURE_URLS.mars,
      jupiter: TEXTURE_URLS.jupiter,
      saturn: TEXTURE_URLS.saturn,
      uranus: TEXTURE_URLS.uranus,
      neptune: TEXTURE_URLS.neptune,
    };

    (Object.keys(planetTexMap) as BodyId[]).forEach((key) => {
      const url = planetTexMap[key];
      if (!url) return;
      loader.load(url, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        const rig = this.planetRigs.get(key);
        if (rig) {
          const mat = rig.mesh.material as THREE.MeshStandardMaterial;
          mat.map = tex;
          mat.needsUpdate = true;
        }
        const cmpMat = this.comparisonMats.get(key);
        if (cmpMat) {
          cmpMat.map = tex;
          cmpMat.needsUpdate = true;
        }
      });
    });
  }

  private createLabel(
    id: string,
    text: string,
    target: THREE.Object3D,
    yOffset: number,
    dotColor: string,
    visibleIn: SimMode[],
    cosmosViews?: CosmosSubView[]
  ): void {
    const div = document.createElement('div');
    div.className = 'planet-label';
    const [primary, meta] = text.split(' · ');
    div.innerHTML = `
      <span class="planet-reticle" style="--dot:${dotColor}"></span>
      <span class="planet-stem"></span>
      <span class="planet-tag">
        <span class="planet-name">${primary}</span>
        ${meta ? `<span class="planet-meta">${meta}</span>` : ''}
      </span>
    `;
    div.onclick = (e) => {
      e.stopPropagation();
      const mode = store.get().mode;
      if (id.startsWith('cosmos-')) {
        if (id === 'cosmos-sun') {
          store.set({ cosmosView: store.get().cosmosView === 'helix' ? 'wave' : 'helix' });
        } else if (id === 'cosmos-sgr' || id === 'cosmos-local-group') {
          store.set({ cosmosView: 'wave' });
        }
        return;
      }
      const bodyId = id.replace('cmp-', '') as BodyId;
      if (mode === 'solar') {
        const preset: CameraPreset =
          bodyId === 'sun' ? 'sun' : bodyId === 'earth' ? 'earth' : 'body';
        store.set({ selectedBody: bodyId, cameraPreset: preset });
        this.focusCamera(preset, bodyId);
      } else {
        store.set({ selectedBody: bodyId });
      }
    };
    this.labelsContainer.appendChild(div);
    this.labels.set(id, { element: div, target, yOffset, visibleIn, cosmosViews });
  }

  private onStateChange(state: AppState, changed: Set<keyof AppState>): void {
    if (changed.has('mode')) {
      this.applyMode(state.mode, false);
    } else if (changed.has('cosmosView') && state.mode === 'cosmos') {
      this.updateCosmosJourney(0);
      this.applyCosmosCamera(state.cosmosView, false);
    }
    if (changed.has('planetScale')) {
      this.earthTiltGroup.scale.setScalar(state.planetScale);
      this.moonMesh.scale.setScalar(state.planetScale);
      this.planetRigs.forEach((rig) => rig.tiltGroup.scale.setScalar(state.planetScale));
    }
    if (changed.has('showLightBeam')) {
      this.tellurion.lightBeamCone.visible = state.showLightBeam && state.mode === 'tellurion';
    }
    if (changed.has('showConstellations')) {
      if (this.constellationsGroup) {
        this.constellationsGroup.visible =
          state.showConstellations && state.mode !== 'cosmos' && state.mode !== 'comparison';
      }
    }
    if (changed.has('showClouds')) {
      const mat = this.earthCloudsMesh.material as THREE.MeshLambertMaterial;
      this.earthCloudsMesh.visible = state.showClouds && Boolean(mat.map);
      this.earthAtmoMesh.visible = state.showClouds;
      this.auroraGroup.visible = state.showClouds;
      this.earthShaderMat.uniforms.uUseCloudShadow.value =
        state.showClouds && Boolean(mat.map) ? 1.0 : 0.0;
    }
    if (changed.has('showTropics')) {
      this.tropicsGroup.visible = state.showTropics;
      this.subsolarMarker.visible = state.showTropics && state.mode !== 'comparison';
      this.solarRaysGroup.visible = state.showTropics && state.mode !== 'comparison';
    }
    if (changed.has('selectedCityId') || changed.has('customPin')) {
      this.updateCityPinPosition(state.selectedCityId);
    }
    if (changed.has('selectedBody')) {
      this.labels.forEach((entry, id) => {
        const cleanId = id.replace('cmp-', '');
        entry.element.classList.toggle('is-selected', cleanId === state.selectedBody);
      });
    }
    if (changed.has('cameraPreset')) {
      this.focusCamera(state.cameraPreset, state.selectedBody);
    }
    if (changed.has('useSound')) {
      this.audio.setEnabled(state.useSound);
    }
    if (changed.has('jd') && !state.isPlaying) {
      this.updatePositions(state);
    }
  }

  private applyCosmosCamera(cosmosView: CosmosSubView, instant: boolean): void {
    const isPortrait = window.innerWidth / window.innerHeight < 0.85;
    const dur = instant ? 0.01 : 1.05;
    const sunP = new THREE.Vector3();
    const sunNext = new THREE.Vector3();
    this.evalCosmosSunPos(this.cosmosTime, sunP);
    this.evalCosmosSunPos(this.cosmosTime + 0.02, sunNext);
    this.cosmosPrevSunWorld.copy(sunP).multiplyScalar(cosmosView === 'hubble' ? 0.34 : 1.0);

    if (cosmosView === 'hubble') {
      this.startCameraFlight(
        isPortrait ? new THREE.Vector3(0, 102, 168) : new THREE.Vector3(0, 72, 128),
        new THREE.Vector3(0, -1.5, 0),
        dur
      );
      return;
    }

    if (cosmosView === 'helix') {
      const forward = sunNext.clone().sub(sunP).normalize();
      const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
      const camPos = sunP
        .clone()
        .addScaledVector(right, isPortrait ? 12.2 : 8.8)
        .add(new THREE.Vector3(0, isPortrait ? 5.6 : 4.0, 0))
        .addScaledVector(forward, isPortrait ? -7.0 : -5.0);
      const target = sunP.clone().addScaledVector(forward, -0.4);
      this.startCameraFlight(camPos, target, dur);
      return;
    }

    // Default 'wave' view: Milky Way core on the LEFT (clear of top-right HUD), sinusoidal wave curtain & Sun on CENTER-RIGHT!
    const theta = this.cosmosTime * 0.26;
    const camAng = theta + (isPortrait ? 0.95 : 1.15);
    const camR = isPortrait ? 45 : 36.5;
    const camY = isPortrait ? 20 : 15.2;
    const camPos = new THREE.Vector3(Math.cos(camAng) * camR, camY, Math.sin(camAng) * camR);
    const target = sunP.clone().multiplyScalar(isPortrait ? 0.72 : 0.46);
    target.y *= 0.3;
    this.startCameraFlight(camPos, target, dur);
  }

  private applyMode(mode: SimMode, instant: boolean): void {
    const isComparison = mode === 'comparison';
    const isCosmos = mode === 'cosmos';
    const isSolar = mode === 'solar';
    const isTellurion = mode === 'tellurion';
    const hideHeliosCore = isComparison || isCosmos;

    this.controls.maxDistance = isCosmos ? 260 : 160;
    if (this.constellationsGroup) {
      this.constellationsGroup.visible = store.get().showConstellations && !hideHeliosCore;
    }
    this.comparisonGroup.visible = isComparison;
    this.cosmosGroup.visible = isCosmos;
    this.sunMesh.visible = !hideHeliosCore;
    this.sunCoronaSprite.visible = !hideHeliosCore;
    this.sunLensFlareSprite.visible = !hideHeliosCore;
    this.sunProminencesGroup.visible = !hideHeliosCore;
    this.mainArmGroup.visible = !hideHeliosCore;
    this.earthOrbitLine.visible = !hideHeliosCore;
    this.solarSystemGroup.visible = isSolar;

    this.tellurion.lightBeamCone.visible = isTellurion && store.get().showLightBeam;
    this.tellurion.moonOrbitRingGroup.visible = !hideHeliosCore;
    this.subsolarMarker.visible = !hideHeliosCore && store.get().showTropics;
    this.solarRaysGroup.visible = !hideHeliosCore && store.get().showTropics;
    if (hideHeliosCore) this.eclipseConeGroup.visible = false;

    if (instant) {
      this.tellurionDropProgress = isTellurion ? 0 : 1;
      this.syncTellurionDrop();
    }

    const isPortrait = window.innerWidth / window.innerHeight < 0.85;
    if (isCosmos) {
      this.updateCosmosJourney(0);
      this.applyCosmosCamera(store.get().cosmosView, instant);
    } else if (isComparison) {
      this.startCameraFlight(
        isPortrait ? new THREE.Vector3(14, 9, 54) : new THREE.Vector3(14, 5.5, 36),
        new THREE.Vector3(14, 0, 0),
        instant ? 0.01 : 0.95
      );
    } else if (isSolar) {
      this.startCameraFlight(
        isPortrait ? new THREE.Vector3(0, 62, 92) : new THREE.Vector3(0, 42, 68),
        new THREE.Vector3(0, 1.2, 0),
        instant ? 0.01 : 1.1
      );
    } else {
      this.startCameraFlight(
        isPortrait ? new THREE.Vector3(30, 24, 36) : new THREE.Vector3(19, 13, 19),
        isPortrait ? new THREE.Vector3(7.2, 0.2, 0) : new THREE.Vector3(4.5, 0.2, 0),
        instant ? 0.01 : 1.0
      );
    }
  }

  private startCameraFlight(camPos: THREE.Vector3, targetPos: THREE.Vector3, duration = 1.05): void {
    this.flyStartPos.copy(this.camera.position);
    this.flyStartTarget.copy(this.controls.target);
    this.desiredCamPos = camPos.clone();
    this.desiredTarget.copy(targetPos);
    this.flyProgress = 0;
    this.flyDuration = duration;
  }

  private syncTellurionDrop(): void {
    const t = this.tellurionDropProgress;
    const mode = store.get().mode;
    const visible = t < 0.98 && mode !== 'comparison' && mode !== 'cosmos';
    this.tellurion.baseGroup.visible = visible;
    this.tellurion.armHardwareGroup.visible = visible;
    this.tellurion.baseGroup.position.y = -t * 14;
    this.tellurion.armHardwareGroup.position.y = -t * 14;
  }

  private getBodyWorldPosition(bodyId: BodyId, out: THREE.Vector3): boolean {
    if (bodyId === 'sun') {
      this.sunMesh.getWorldPosition(out);
      return true;
    }
    if (bodyId === 'earth') {
      this.earthTiltGroup.getWorldPosition(out);
      return true;
    }
    if (bodyId === 'moon') {
      this.moonMesh.getWorldPosition(out);
      return true;
    }
    if (bodyId === 'iss' && this.issCraftGroup) {
      this.issCraftGroup.getWorldPosition(out);
      return true;
    }
    if (bodyId === 'halley' && this.halleyGroup) {
      this.halleyGroup.getWorldPosition(out);
      return true;
    }
    const rig = this.planetRigs.get(bodyId);
    if (rig) {
      rig.rootGroup.getWorldPosition(out);
      return true;
    }
    return false;
  }

  private computeLitCameraOffset(bodyId: BodyId, bodyPos: THREE.Vector3): THREE.Vector3 {
    const scale = store.get().planetScale;
    const baseR = PLANET_DATA[bodyId].modelRadius * scale;
    const ringBoost = PLANET_DATA[bodyId].hasRings ? 1.55 : 1.0;
    const dist =
      bodyId === 'iss'
        ? 1.15
        : bodyId === 'halley'
          ? 6.2
          : Math.max(3.6, baseR * 4.4 * ringBoost);

    const sunPos = new THREE.Vector3(0, 1.2, 0);
    const toSun = sunPos.sub(bodyPos);
    if (toSun.lengthSq() < 0.01) {
      return new THREE.Vector3(dist * 0.7, dist * 0.4, dist * 0.7);
    }
    toSun.normalize();
    const side = new THREE.Vector3(-toSun.z, 0, toSun.x).normalize();

    // Illuminated 3/4 view angle: shows sunlit hemisphere + crisp terminator without looking into the Sun
    return new THREE.Vector3()
      .addScaledVector(side, dist * 0.74)
      .addScaledVector(toSun, dist * 0.52)
      .add(new THREE.Vector3(0, dist * 0.34, 0));
  }

  public focusCamera(preset: CameraPreset, bodyId: BodyId = store.get().selectedBody): void {
    const state = store.get();
    if (state.mode === 'comparison') {
      this.startCameraFlight(new THREE.Vector3(14, 5.5, 36), new THREE.Vector3(14, 0, 0), 0.9);
      return;
    }
    if (state.mode === 'cosmos') {
      if (preset === 'top') {
        this.startCameraFlight(new THREE.Vector3(0, 88, 6), new THREE.Vector3(0, 0, 0), 1.05);
      } else {
        this.applyCosmosCamera(state.cosmosView, false);
      }
      return;
    }

    if (preset === 'sun') {
      const camPos =
        state.mode === 'solar' ? new THREE.Vector3(0, 32, 54) : new THREE.Vector3(16, 11, 18);
      this.startCameraFlight(camPos, new THREE.Vector3(0, 1.2, 0), 1.05);
    } else if (preset === 'earth') {
      const earthPos = new THREE.Vector3();
      this.earthTiltGroup.getWorldPosition(earthPos);
      this.startCameraFlight(
        earthPos.clone().add(this.computeLitCameraOffset('earth', earthPos)),
        earthPos,
        1.05
      );
    } else if (preset === 'surface') {
      // "Yüzeyden Bakış": Calm, scenic ISS-style close-up directly above the selected City Pin
      const pinWorld = new THREE.Vector3();
      const earthPos = new THREE.Vector3();
      this.cityPinGroup.getWorldPosition(pinWorld);
      this.earthTiltGroup.getWorldPosition(earthPos);
      const upNormal = pinWorld.clone().sub(earthPos).normalize();
      const dist = 2.45 * state.planetScale;
      this.startCameraFlight(pinWorld.clone().addScaledVector(upNormal, dist), pinWorld, 1.15);
    } else if (preset === 'top') {
      const camPos =
        state.mode === 'solar' ? new THREE.Vector3(0, 92, 6) : new THREE.Vector3(0, 36, 4);
      this.startCameraFlight(camPos, new THREE.Vector3(0, 1.2, 0), 1.0);
    } else if (preset === 'body') {
      const pos = new THREE.Vector3();
      if (this.getBodyWorldPosition(bodyId, pos)) {
        this.startCameraFlight(pos.clone().add(this.computeLitCameraOffset(bodyId, pos)), pos, 1.1);
      }
    } else {
      this.startCameraFlight(new THREE.Vector3(19, 13, 19), new THREE.Vector3(4.5, 0.2, 0), 1.0);
    }
  }

  private updatePositions(state: AppState): void {
    const jd = state.jd;
    const eqDay = getEquinoxDayOfYear(jd);
    const earthPos = computePlanetPosition('earth', jd, 1.0);
    const orbitAngle = earthPos.orbitAngleRad;

    // Tellurion mode keeps Earth at clean reference radius; Solar System mode uses true Kepler elliptical radius.
    this.mainArmGroup.rotation.y = orbitAngle;
    const earthRadius =
      state.mode === 'tellurion' ? PLANET_DATA.earth.modelDistance : earthPos.modelRadius;
    this.earthSystemGroup.position.set(earthRadius, 0, 0);
    this.earthSystemGroup.rotation.y = -orbitAngle;

    // Earth spin & synchronized cloud shadow UV offset
    const spinDay = jd - 2451545.0;
    this.earthMesh.rotation.y = state.useRealSpin ? spinDay * Math.PI * 2 : spinDay * 0.85;
    this.earthCloudsMesh.rotation.y = this.earthMesh.rotation.y * 1.12;
    this.earthShaderMat.uniforms.uCloudOffset.value =
      ((this.earthMesh.rotation.y - this.earthCloudsMesh.rotation.y) / (Math.PI * 2)) % 1;

    // Moon Kepler/Synodic + 5.145° orbital inclination (glides smoothly on visible tilted ring)
    const lunar = computeLunarState(jd);
    const lunarSynodicAngle = lunar.synodicAge * Math.PI * 2;
    const moonLongitude = orbitAngle + Math.PI + lunarSynodicAngle;
    this.moonOrbitGroup.rotation.y = moonLongitude;

    // Orient the visible 5.145° tilted lunar orbit ring along the line of nodes
    this.tellurion.moonOrbitRingGroup.rotation.y = moonLongitude - lunar.draconicAngleRad;

    const moonYOffset =
      Math.sin(lunar.draconicAngleRad) * 3.6 * Math.sin(THREE.MathUtils.degToRad(MOON_INCLINATION_DEG));
    this.moonMesh.position.y = moonYOffset;

    // Keep educational parallel solar rays synced with Earth's orbital radius & scale
    this.solarRaysGroup.position.set(earthRadius, 1.2, 0);
    this.solarRaysGroup.scale.setScalar(state.planetScale);

    // Position 90° Subsolar Point Marker on Earth's Sun-facing surface
    const earthWorld = new THREE.Vector3();
    this.earthTiltGroup.getWorldPosition(earthWorld);
    if (this.subsolarMarker.visible) {
      const sunWorld = new THREE.Vector3(0, 1.2, 0);
      const toSun = sunWorld.sub(earthWorld).normalize();
      const surfR = PLANET_DATA.earth.modelRadius * state.planetScale * 1.032;
      this.subsolarMarker.position.copy(earthWorld).addScaledVector(toSun, surfR);
      this.subsolarMarker.lookAt(earthWorld.clone().addScaledVector(toSun, surfR + 2));
    }

    // Update Earth GLSL shader with Moon world position for real-time Solar Eclipse shadow
    this.moonMesh.getWorldPosition(this.tempMoonWorld);
    this.earthShaderMat.uniforms.uMoonPosition.value.copy(this.tempMoonWorld);
    this.earthShaderMat.uniforms.uMoonRadius.value = PLANET_DATA.moon.modelRadius * state.planetScale;

    // 3D Eclipse Umbra & Penumbra Shadow Cones + Blood Moon tint
    if (state.mode !== 'comparison' && lunar.eclipseType === 'solar') {
      this.eclipseConeGroup.visible = true;
      this.eclipseConeGroup.position.copy(this.tempMoonWorld);
      this.eclipseConeGroup.lookAt(earthWorld);
      const dist = this.tempMoonWorld.distanceTo(earthWorld);
      this.eclipseConeGroup.scale.set(
        state.planetScale,
        state.planetScale,
        Math.max(1, dist)
      );
      const alpha = Math.min(1, 0.35 + lunar.eclipseIntensity * 0.65);
      this.eclipseUmbraMat.opacity = 0.45 * alpha;
      this.eclipsePenumbraMat.opacity = 0.2 * alpha;
      this.moonMaterial.color.setRGB(1, 1, 1);
      this.moonMaterial.emissive.setRGB(0, 0, 0);
    } else if (state.mode !== 'comparison' && lunar.eclipseType === 'lunar') {
      this.eclipseConeGroup.visible = true;
      this.eclipseConeGroup.position.copy(earthWorld);
      this.eclipseConeGroup.lookAt(this.tempMoonWorld);
      const dist = earthWorld.distanceTo(this.tempMoonWorld) + 1.0;
      this.eclipseConeGroup.scale.set(
        state.planetScale * 2.7,
        state.planetScale * 2.7,
        Math.max(1, dist)
      );
      const intensity = Math.min(1, lunar.eclipseIntensity * 1.4);
      this.eclipseUmbraMat.opacity = 0.35 * intensity;
      this.eclipsePenumbraMat.opacity = 0.16 * intensity;
      this.moonMaterial.color.setRGB(1.0, 1.0 - 0.62 * intensity, 1.0 - 0.72 * intensity);
      this.moonMaterial.emissive.setRGB(0.28 * intensity, 0.04 * intensity, 0.01 * intensity);
    } else {
      this.eclipseConeGroup.visible = false;
      this.moonMaterial.color.setRGB(1, 1, 1);
      this.moonMaterial.emissive.setRGB(0, 0, 0);
    }

    // Other solar system planets (true Kepler elliptical 3D positions + Saturn shadow + orbital trails)
    if (state.mode === 'solar') {
      this.updateTrailGeometry(this.earthTrailLine, 'earth', jd);
    }
    this.planetRigs.forEach((rig, key) => {
      const pos = computePlanetPosition(key, jd, 1.0);
      rig.rootGroup.position.set(pos.x, pos.y + 1.2, pos.z);
      rig.mesh.rotation.y = spinDay * 0.1 * PLANET_DATA[key].rotSpeed;

      if (key === 'saturn' && this.saturnRingMat) {
        this.saturnRingMat.uniforms.uPlanetPosition.value.set(pos.x, pos.y + 1.2, pos.z);
        this.saturnRingMat.uniforms.uPlanetRadius.value =
          PLANET_DATA.saturn.modelRadius * state.planetScale;
      }
      if (state.mode === 'solar') {
        this.updateTrailGeometry(rig.trailLine, key, jd);
      }
    });

    // Jupiter's 4 Galilean Moons (Io, Europa, Ganymede, Callisto)
    this.galileanMoons.forEach((gm) => {
      gm.pivot.rotation.y = gm.phase + spinDay * 0.25 * gm.speed;
    });

    // Halley's Comet: Kepler orbit + physically sun-opposed ion & dust tails (grow near perihelion!)
    if (this.halleyGroup) {
      const hPos = computePlanetPosition('halley', jd, 1.0);
      this.halleyGroup.position.set(hPos.x, hPos.y + 1.2, hPos.z);
      // Point -Z toward Sun so +Z tails extend strictly away from Sun
      const sunWorld = new THREE.Vector3(0, 1.2, 0);
      const awayTarget = this.halleyGroup.position.clone().multiplyScalar(2).sub(sunWorld);
      this.halleyGroup.lookAt(awayTarget);
      const distFromSun = Math.max(4, this.halleyGroup.position.distanceTo(sunWorld));
      const tailScale = THREE.MathUtils.clamp(22 / distFromSun, 0.45, 2.2);
      this.halleyIonTail.scale.set(1, 1, tailScale);
      this.halleyDustTail.scale.set(1, 1, tailScale * 0.9);
    }

    // Subtle mechanical escapement tick in Tellurion mode
    if (state.mode === 'tellurion' && Math.abs(eqDay - this.lastTickDay) >= 2.0) {
      this.lastTickDay = eqDay;
      this.audio.playMechanicalTick();
    }
  }

  private updateLabels(): void {
    const state = store.get();
    const wHalf = window.innerWidth / 2;
    const hHalf = window.innerHeight / 2;

    this.labels.forEach((entry) => {
      if (
        !state.showLabels ||
        !entry.visibleIn.includes(state.mode) ||
        (state.mode === 'cosmos' &&
          entry.cosmosViews &&
          !entry.cosmosViews.includes(state.cosmosView))
      ) {
        entry.element.style.display = 'none';
        return;
      }

      entry.target.getWorldPosition(this.tempVec);
      const scaleMult = state.mode === 'comparison' || state.mode === 'cosmos' ? 1 : state.planetScale;
      this.tempVec.y += entry.yOffset * scaleMult;
      this.tempVec.project(this.camera);

      if (this.tempVec.z > 1) {
        entry.element.style.display = 'none';
      } else {
        entry.element.style.display = 'flex';
        entry.element.style.left = `${this.tempVec.x * wHalf + wHalf}px`;
        entry.element.style.top = `${-this.tempVec.y * hHalf + hHalf}px`;
      }
    });
  }

  private setupEvents(): void {
    const dom = this.renderer.domElement;

    dom.addEventListener('pointerdown', (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    });

    dom.addEventListener('pointerup', (e) => {
      const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (dist >= 6) return;

      const rect = dom.getBoundingClientRect();
      this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);

      const mode = store.get().mode;
      const candidates =
        mode === 'comparison'
          ? this.comparisonClickables
          : mode === 'solar'
            ? this.clickableMeshes
            : this.clickableMeshes.filter((m) => !SOLAR_PLANET_KEYS.includes(m.userData.bodyId));

      const hits = this.raycaster.intersectObjects(candidates, false);
      if (hits.length > 0 && hits[0].object.userData.bodyId) {
        const bodyId = hits[0].object.userData.bodyId as BodyId;
        if (bodyId === 'earth' && store.get().selectedBody === 'earth') {
          // Clicking directly on Earth drops a custom latitude/longitude pin!
          const localPt = this.earthMesh.worldToLocal(hits[0].point.clone()).normalize();
          const lat = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(localPt.y, -1, 1)));
          const lon = THREE.MathUtils.radToDeg(Math.atan2(-localPt.z, localPt.x));
          const latDir = lat >= 0 ? 'K' : 'G';
          const lonDir = lon >= 0 ? 'D' : 'B';
          store.set({
            customPin: {
              lat,
              lon,
              label: `Özel Pin (${Math.abs(lat).toFixed(1)}°${latDir}, ${Math.abs(lon).toFixed(1)}°${lonDir})`,
            },
          });
        } else {
          store.set({ selectedBody: bodyId });
        }
      }
    });

    window.addEventListener('resize', () => {
      const aspect = window.innerWidth / window.innerHeight;
      this.camera.aspect = aspect;
      this.camera.fov = aspect < 0.85 ? 54 : 44;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.composer.setSize(window.innerWidth, window.innerHeight);
    });

    document.addEventListener('visibilitychange', () => {
      this.isHidden = document.visibilityState === 'hidden';
      if (!this.isHidden) this.clock.getDelta();
    });
  }

  private animate = (): void => {
    this.animFrameId = requestAnimationFrame(this.animate);
    if (this.isHidden) return;

    const delta = Math.min(this.clock.getDelta(), 0.1);
    const elapsed = this.clock.elapsedTime;
    const state = store.get();

    // Advance simulation clock (calm ISS-like speed in Surface view so the globe never spins wildly)
    if (state.isPlaying && state.mode !== 'comparison' && state.mode !== 'cosmos') {
      const rate =
        state.cameraPreset === 'surface'
          ? state.useRealSpin
            ? 0.05
            : 0.22
          : 10.8;
      const nextJD = state.jd + delta * rate * state.simSpeed;
      store.set({ jd: nextJD });
      this.updatePositions(store.get());
    }

    // Advance 4th Mode: Galactic Wave & Hubble Expanding Universe
    if (state.mode === 'cosmos') {
      const cosmosDt = state.isPlaying ? delta * state.simSpeed : delta * 0.08;
      this.updateCosmosJourney(cosmosDt);
    }

    // Animated solar plasma, cinematic skybox nebula, prominences, lens flare, aurora & twinkling stars
    this.sunPlasmaMat.uniforms.uTime.value = elapsed;
    if (this.skyboxMat) this.skyboxMat.uniforms.uTime.value = elapsed;
    if (this.starsMat) this.starsMat.uniforms.uTime.value = elapsed;
    if (this.auroraMat) this.auroraMat.uniforms.uTime.value = elapsed;
    if (this.sunProminencesGroup) this.sunProminencesGroup.rotation.y = elapsed * 0.035;
    const pulse = 13.6 + Math.sin(elapsed * 1.5) * 0.35;
    this.sunCoronaSprite.scale.set(pulse, pulse, 1);
    if (this.sunLensFlareSprite) {
      const flareScale = 17.2 + Math.sin(elapsed * 2.1) * 0.6;
      this.sunLensFlareSprite.scale.set(flareScale, flareScale, 1);
    }

    // Smooth Tellurion hardware drop transition when switching to Solar System
    const targetDrop = state.mode === 'tellurion' ? 0 : 1;
    if (Math.abs(this.tellurionDropProgress - targetDrop) > 0.005) {
      this.tellurionDropProgress += (targetDrop - this.tellurionDropProgress) * Math.min(1, delta * 5.5);
      this.syncTellurionDrop();
    }

    // Slowly rotate asteroid belt & animate volumetric spiral solar dust disc
    if (this.solarSystemGroup.visible) {
      if (this.asteroidBelt) this.asteroidBelt.rotation.y = elapsed * 0.012;
      if (this.dustDiscMat) this.dustDiscMat.uniforms.uTime.value = elapsed;
    }

    // Smooth ISS orbital motion around Earth (gentle speed when focused)
    if (this.issOrbitGroup) {
      const issRate = state.selectedBody === 'iss' && state.cameraPreset === 'body' ? 0.14 : 0.42;
      this.issOrbitGroup.rotation.y += delta * issRate * (state.isPlaying ? 1 : 0.15);
    }

    // Orbit-lock tracking for Earth, Surface view, or any focused Solar System planet
    if (
      state.mode !== 'comparison' &&
      state.mode !== 'cosmos' &&
      (state.cameraPreset === 'earth' ||
        state.cameraPreset === 'surface' ||
        state.cameraPreset === 'body')
    ) {
      if (state.cameraPreset === 'surface') {
        const earthPos = new THREE.Vector3();
        const pinWorld = new THREE.Vector3();
        this.earthTiltGroup.getWorldPosition(earthPos);
        this.cityPinGroup.getWorldPosition(pinWorld);
        const upNormal = pinWorld.clone().sub(earthPos).normalize();
        const dist = 2.45 * state.planetScale;
        const idealCam = pinWorld.clone().addScaledVector(upNormal, dist);

        if (this.desiredCamPos) {
          this.desiredCamPos.copy(idealCam);
          this.desiredTarget.copy(pinWorld);
          if (this.camera.position.distanceTo(idealCam) < 0.08) {
            this.desiredCamPos = null;
          }
        } else {
          // Lock smoothly onto the pin with zero rubber-band whip
          this.camera.position.lerp(idealCam, 0.16);
          this.controls.target.lerp(pinWorld, 0.2);
        }
      } else {
        const trackId: BodyId = state.cameraPreset === 'earth' ? 'earth' : state.selectedBody;
        const bodyPos = new THREE.Vector3();
        if (this.getBodyWorldPosition(trackId, bodyPos)) {
          if (!this.desiredCamPos) {
            const deltaMove = bodyPos.clone().sub(this.controls.target);
            this.camera.position.add(deltaMove);
            this.controls.target.copy(bodyPos);
          } else {
            // Keep desired camera position moving in lockstep with the orbiting planet during fly-in
            const deltaTarget = bodyPos.clone().sub(this.desiredTarget);
            this.desiredTarget.copy(bodyPos);
            this.desiredCamPos.add(deltaTarget);
          }
        }
      }
    }

    // Smooth cubic ease-in-out camera flight
    if (this.desiredCamPos) {
      this.flyProgress = Math.min(1, this.flyProgress + delta / Math.max(0.15, this.flyDuration));
      const t = this.flyProgress;
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

      this.camera.position.lerpVectors(this.flyStartPos, this.desiredCamPos, ease);
      this.controls.target.lerpVectors(this.flyStartTarget, this.desiredTarget, ease);

      if (this.flyProgress >= 1) {
        this.camera.position.copy(this.desiredCamPos);
        this.controls.target.copy(this.desiredTarget);
        this.desiredCamPos = null;
      }
    }

    this.controls.update();
    this.updateLabels();
    this.composer.render();
  };

  /**
   * Captures a high-resolution PNG snapshot with subtle Observatory telemetry stamp.
   */
  public captureSnapshot(): void {
    this.composer.render();
    const srcCanvas = this.renderer.domElement;
    const out = document.createElement('canvas');
    out.width = srcCanvas.width;
    out.height = srcCanvas.height;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(srcCanvas, 0, 0);

    // Subtle bottom-left Observatory stamp
    const state = store.get();
    const dateStr = formatTurkishDate(julianDateToDate(state.jd));
    const modeLabel =
      state.mode === 'tellurion'
        ? 'TELLURION'
        : state.mode === 'solar'
          ? 'GÜNEŞ SİSTEMİ'
          : state.mode === 'cosmos'
            ? 'KOZMİK AKIŞ & HUBBLE'
            : '109x KARŞILAŞTIRMA';
    const bodyLabel = PLANET_DATA[state.selectedBody].name.toUpperCase();

    const pad = Math.round(out.width * 0.022);
    const fontSize = Math.max(14, Math.round(out.width * 0.011));
    ctx.save();
    ctx.fillStyle = 'rgba(5, 8, 18, 0.58)';
    const boxW = Math.round(fontSize * 26);
    const boxH = Math.round(fontSize * 3.1);
    const bx = pad;
    const by = out.height - pad - boxH;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(232, 184, 90, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#e8b85a';
    ctx.font = `700 ${fontSize}px Space Grotesk, Inter, sans-serif`;
    ctx.fillText('HELIOS GÖZLEMEVİ', bx + fontSize, by + fontSize * 1.35);

    ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.font = `500 ${Math.round(fontSize * 0.82)}px JetBrains Mono, monospace`;
    ctx.fillText(
      `${dateStr.toUpperCase()}  ·  ${modeLabel}  ·  ${bodyLabel}`,
      bx + fontSize,
      by + fontSize * 2.45
    );
    ctx.restore();

    const link = document.createElement('a');
    link.download = `helios-gozlemevi-${Date.now()}.png`;
    link.href = out.toDataURL('image/png');
    link.click();
  }

  public dispose(): void {
    cancelAnimationFrame(this.animFrameId);
    this.renderer.dispose();
  }
}
