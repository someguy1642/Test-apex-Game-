import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import type { CarModelId, PlayerCustomization, UpgradeLevels } from '../shared/types';
import { buildCarRig, preloadPublicCarModels, type CarRig } from './carMesh';
import { createConfiguredRenderer, disposeRenderer, scheduleSoftwareFrame } from './glUtils';

export class GarageTurntableEngine {
  private container: HTMLElement;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private cleanupGl: () => void;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private carRig: CarRig | null = null;
  private plinthGroup: THREE.Group;
  private contactShadowMap: THREE.CanvasTexture;

  private disposed = false;
  private frameId = 0;
  private cancelPendingFrame: (() => void) | null = null;
  private renderBusy = false;
  private renderDirty = false;
  private currentModel: CarModelId | null = null;
  private currentUpgradesKey = '';
  private currentCustomKey = '';
  private envTexture: THREE.Texture | null = null;
  private clock = new THREE.Clock();
  private presetTargetPos: THREE.Vector3 | null = null;

  constructor(
    container: HTMLElement,
    initialModel: CarModelId,
    initialPaint: string,
    initialUpgrades: UpgradeLevels,
    onContextLost?: () => void,
    initialCustomization?: PlayerCustomization,
  ) {
    this.container = container;
    preloadPublicCarModels();
    const glSetup = createConfiguredRenderer(container, onContextLost);
    this.renderer = glSetup.renderer;
    this.isSoftwareGl = glSetup.isSoftwareGl;
    this.cleanupGl = glSetup.cleanup;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0f1b);
    this.scene.fog = new THREE.FogExp2(0x0b0f1b, 0.012);

    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = this.envTexture;
      this.scene.environmentIntensity = 0.35;
      pmrem.dispose();
    } catch {
      this.envTexture = null;
    }

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.2, 120);
    // Nose faces -Z, so position hero camera at front 3/4 angle
    this.camera.position.set(4.65, 2.05, -5.25);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 0.65, 0);
    this.controls.enablePan = false;
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 10.5;
    this.controls.minPolarAngle = 0.22;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.autoRotate = !this.isSoftwareGl;
    this.controls.autoRotateSpeed = 0.85;
    this.controls.update();

    // 3-point studio lighting + softboxes on GPU (key illuminates front 3/4, cyan rim silhouettes rear)
    const hemi = new THREE.HemisphereLight(0x9bc5ff, 0x1b1525, 0.32);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.4);
    keyLight.position.set(5.5, 8.5, -5.5);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 26;
    keyLight.shadow.camera.left = -6;
    keyLight.shadow.camera.right = 6;
    keyLight.shadow.camera.top = 6;
    keyLight.shadow.camera.bottom = -6;
    keyLight.shadow.bias = -0.0005;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.55);
    rimLight.position.set(-6, 4.5, 5.5);
    this.scene.add(rimLight);

    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight(0xffffff, 1.05, 6, 2.2);
      softbox.position.set(0, 5.2, -0.8);
      softbox.lookAt(0, 0.5, 0);
      this.scene.add(softbox);
    }

    // Contact shadow texture
    const shCanvas = document.createElement('canvas');
    shCanvas.width = 128;
    shCanvas.height = 128;
    const shCtx = shCanvas.getContext('2d')!;
    const grad = shCtx.createRadialGradient(64, 64, 10, 64, 64, 62);
    grad.addColorStop(0, 'rgba(0,0,0,0.85)');
    grad.addColorStop(0.65, 'rgba(0,0,0,0.4)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    shCtx.fillStyle = grad;
    shCtx.fillRect(0, 0, 128, 128);
    this.contactShadowMap = new THREE.CanvasTexture(shCanvas);

    // Showroom Floor + Turntable Plinth
    this.plinthGroup = new THREE.Group();
    const floorGeo = new THREE.CircleGeometry(45, 48);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0e1320,
      roughness: 0.52,
      metalness: 0.35,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.y = -0.14;
    floorMesh.receiveShadow = true;
    this.plinthGroup.add(floorMesh);

    const discGeo = new THREE.CylinderGeometry(3.75, 4.05, 0.14, 48);
    const discMat = new THREE.MeshPhysicalMaterial({
      color: 0x141b2c,
      roughness: 0.18,
      metalness: 0.82,
      clearcoat: 0.7,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.4,
    });
    const discMesh = new THREE.Mesh(discGeo, discMat);
    discMesh.position.y = -0.07;
    discMesh.receiveShadow = true;
    this.plinthGroup.add(discMesh);

    const ringGeo = new THREE.RingGeometry(3.72, 3.84, 64);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.y = 0.015;
    this.plinthGroup.add(ringMesh);

    this.scene.add(this.plinthGroup);

    this.updateCar(initialModel, initialPaint, initialUpgrades, initialCustomization);

    this.controls.addEventListener('start', () => {
      this.presetTargetPos = null;
      this.controls.autoRotate = !this.isSoftwareGl;
    });
    this.controls.addEventListener('change', () => this.requestRender());
    window.addEventListener('resize', this.handleResize);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
      this.startAutoOrbitLoop();
    } else {
      this.requestRender();
    }
  }

  public updateCar(
    carModel: CarModelId,
    paintColor: string,
    upgrades: UpgradeLevels,
    customization?: PlayerCustomization,
  ): void {
    const upKey = `${upgrades.engine}-${upgrades.turbo}-${upgrades.handling}-${upgrades.armor}`;
    const cKey = `${customization?.livery ?? 'none'}-${customization?.rimFinish ?? 'titanium'}-${customization?.underglowColor ?? ''}-${customization?.trailEffect ?? 'none'}`;
    if (
      this.carRig &&
      this.currentModel === carModel &&
      this.currentUpgradesKey === upKey &&
      this.currentCustomKey === cKey
    ) {
      this.carRig.setPaint(paintColor);
      this.requestRender();
      return;
    }

    if (this.carRig) {
      this.scene.remove(this.carRig.root);
      this.carRig.dispose();
    }

    this.currentModel = carModel;
    this.currentUpgradesKey = upKey;
    this.currentCustomKey = cKey;
    this.carRig = buildCarRig({
      carModel,
      paintColor,
      upgrades,
      customization,
      isSoftwareGl: this.isSoftwareGl,
      contactShadowMap: this.contactShadowMap,
      realistic: true,
      heroLivery: true,
      onModelLoaded: () => this.requestRender(),
    });
    this.carRig.root.position.set(0, 0, 0);
    this.scene.add(this.carRig.root);
    this.requestRender();
  }

  public setCameraPreset(preset: 'hero' | 'front' | 'rear'): void {
    // Wider stance than the old toy-proportioned car, so the shot sits about a third
    // further back and the whole 911 fits the frame at 432x588.
    const target =
      preset === 'hero'
        ? new THREE.Vector3(5.67, 2.36, -6.41)
        : preset === 'front'
          ? new THREE.Vector3(0.24, 1.96, -7.56)
          : new THREE.Vector3(-3.9, 2.36, 6.89);

    if (this.isSoftwareGl) {
      this.camera.position.copy(target);
      this.controls.update();
      this.requestRender();
    } else {
      // Pause autoRotate while damping to the preset so they never fight each other
      this.controls.autoRotate = false;
      this.presetTargetPos = target;
    }
  }

  private startAutoOrbitLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(this.clock.getDelta(), 0.05);
      if (this.presetTargetPos) {
        this.camera.position.set(
          THREE.MathUtils.damp(this.camera.position.x, this.presetTargetPos.x, 9, dt),
          THREE.MathUtils.damp(this.camera.position.y, this.presetTargetPos.y, 9, dt),
          THREE.MathUtils.damp(this.camera.position.z, this.presetTargetPos.z, 9, dt),
        );
        if (this.camera.position.distanceToSquared(this.presetTargetPos) < 0.002) {
          this.camera.position.copy(this.presetTargetPos);
          this.presetTargetPos = null;
          this.controls.autoRotate = !this.isSoftwareGl;
        }
      }
      if (this.carRig) {
        this.carRig.updateVisuals({
          dt,
          speed: 0,
          steerAngle: Math.sin(this.clock.elapsedTime * 0.7) * 0.14,
          pitch: 0,
          roll: 0,
          bounceY: Math.sin(this.clock.elapsedTime * 2.1) * 0.008,
          nitroActive: false,
          shieldActive: false,
          braking: false,
          spinning: false,
        });
      }
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      this.frameId = requestAnimationFrame(tick);
    };
    this.frameId = requestAnimationFrame(tick);
  }

  public requestRender(): void {
    if (this.disposed) return;
    if (!this.isSoftwareGl) return; // continuous loop already running on GPU
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      if (this.disposed) return;
      this.renderDirty = false;
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      const done = () => {
        this.cancelPendingFrame = null;
        this.renderBusy = false;
        if (this.renderDirty) this.requestRender();
      };
      this.cancelPendingFrame = scheduleSoftwareFrame(this.renderer, done);
    });
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.requestRender();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    this.cancelPendingFrame?.();
    this.cancelPendingFrame = null;
    window.removeEventListener('resize', this.handleResize);
    this.controls.dispose();
    if (this.carRig) this.carRig.dispose();
    this.contactShadowMap.dispose();
    if (this.envTexture) {
      this.envTexture.dispose();
      this.envTexture = null;
    }
    this.scene.environment = null;
    this.plinthGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    });
    this.cleanupGl();
    disposeRenderer(this.renderer);
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
