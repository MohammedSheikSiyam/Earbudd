import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { createProductMaterials, COLOR_VARIANTS } from './materials.js';
import { buildChargingCase, CASE_DIMS } from '../models/chargingCaseModel.js';
import { buildEarbud } from '../models/earbudModel.js';

const CAMERA_PRESETS = {
  hero: {
    pos: [5.4, 3.6, 8.6],
    target: [0.0, 0.35, 0.0],
  },
  open: {
    pos: [0.0, 6.8, 5.4],
    target: [0.0, 0.1, -0.2],
  },
  earbud: {
    pos: [0.65, 2.55, 4.3],
    target: [2.15, 1.95, 0.45],
  },
  usbc: {
    pos: [2.2, -5.8, 4.4],
    target: [0.0, -2.1, 0.0],
  },
  hinge: {
    pos: [-4.6, 2.2, -6.4],
    target: [0.0, -0.35, -0.6],
  },
  closed: {
    pos: [4.8, 2.1, 7.6],
    target: [0.0, -0.45, 0.0],
  },
};

// Scroll choreography beats for the landing page scrollytelling showcase
const SCROLL_KEYFRAMES = [
  {
    t: 0.0,
    pos: [5.4, 3.5, 8.6],
    target: [0.0, 0.35, 0.0],
    yaw: 0.0,
    lidOpen: true,
    leftRemoved: false,
    rightRemoved: true,
  },
  {
    t: 0.25,
    pos: [-4.7, 2.2, -6.6],
    target: [0.0, -0.35, -0.5],
    yaw: 0.18,
    lidOpen: false,
    leftRemoved: false,
    rightRemoved: false,
  },
  {
    t: 0.5,
    pos: [0.7, 2.55, 4.35],
    target: [2.12, 1.95, 0.45],
    yaw: 0.0,
    lidOpen: true,
    leftRemoved: false,
    rightRemoved: true,
  },
  {
    t: 0.75,
    pos: [-1.4, 6.4, 5.7],
    target: [0.0, 0.35, 0.0],
    yaw: -0.15,
    lidOpen: true,
    leftRemoved: true,
    rightRemoved: true,
  },
  {
    t: 1.0,
    pos: [2.3, -5.7, 4.5],
    target: [0.0, -2.05, 0.0],
    yaw: 0.12,
    lidOpen: false,
    leftRemoved: false,
    rightRemoved: false,
  },
];

export class ProductViewer {
  constructor(container, onStateChange) {
    this.container = container;
    this.onStateChange = onStateChange || (() => {});

    this.state = {
      variant: 'white',
      lidOpen: true,
      leftRemoved: false,
      rightRemoved: true,
      showHotspots: true,
      autoRotate: false,
      activeChapter: 0,
    };

    this.anim = {
      lid: 1.0,
      leftExtract: 0.0,
      rightExtract: 1.0,
      modelYaw: 0.0,
      targetYaw: 0.0,
      camTransition: null,
      clockTime: 0,
    };

    this.manualOverride = false;
    this.lastScrollChapter = 0;

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.pointerDownPos = { x: 0, y: 0 };

    this._initScene();
    this._initModel();
    this._initEvents();
    this._animate();
  }

  _initScene() {
    const width = this.container.clientWidth || 800;
    const height = this.container.clientHeight || 600;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.72;
    roomEnv.dispose();
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    this.camera.position.set(...CAMERA_PRESETS.hero.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    // Disable wheel zoom by default so mouse-wheel scrolling smoothly scrolls the landing page
    this.controls.enableZoom = false;
    this.controls.minDistance = 2.6;
    this.controls.maxDistance = 18;
    this.controls.target.set(...CAMERA_PRESETS.hero.target);
    this.controls.update();

    // Pause scroll-camera override if user manually drags the 3D scene
    this.controls.addEventListener('start', () => {
      this.manualOverride = true;
      this.anim.camTransition = null;
    });

    const keyLight = new THREE.DirectionalLight(0xfffaf2, 1.55);
    keyLight.position.set(5.5, 9.5, 6.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 26;
    const d = 6;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.025;
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xeaf2ff, 0.58);
    fillLight.position.set(-7.0, 4.0, 5.0);
    this.scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 0.78);
    rimLight.position.set(-2.5, 5.5, -7.5);
    this.scene.add(rimLight);

    const underLight = new THREE.DirectionalLight(0xf6f8fc, 0.55);
    underLight.position.set(1.5, -6.0, 3.0);
    this.scene.add(underLight);

    const shadowGeom = new THREE.PlaneGeometry(24, 24);
    shadowGeom.rotateX(-Math.PI * 0.5);
    this.shadowMat = new THREE.ShadowMaterial({ opacity: 0.16 });
    this.shadowPlane = new THREE.Mesh(shadowGeom, this.shadowMat);
    this.shadowPlane.position.y = CASE_DIMS.baseBottomY - 0.005;
    this.shadowPlane.receiveShadow = true;
    this.scene.add(this.shadowPlane);

    this.clock = new THREE.Clock();
  }

  _initModel() {
    this.productGroup = new THREE.Group();
    this.productGroup.name = 'WirelessEarbudsProduct';

    const { materials, setVariant } = createProductMaterials(this.state.variant);
    this.materials = materials;
    this.setMaterialVariant = setVariant;

    this.caseParts = buildChargingCase(materials);
    this.productGroup.add(this.caseParts.root);

    this.leftEarbud = buildEarbud('left', materials);
    this.rightEarbud = buildEarbud('right', materials);
    this.productGroup.add(this.leftEarbud);
    this.productGroup.add(this.rightEarbud);

    this.hotspotAnchors = {
      silicone: new THREE.Object3D(),
      grille: new THREE.Object3D(),
      contacts: new THREE.Object3D(),
      led: new THREE.Object3D(),
      hinge: new THREE.Object3D(),
      usbc: new THREE.Object3D(),
    };

    this.hotspotAnchors.silicone.position.set(-0.62, 0.62, 0.16);
    this.rightEarbud.add(this.hotspotAnchors.silicone);

    this.hotspotAnchors.grille.position.set(-0.82, 0.25, 0.26);
    this.rightEarbud.add(this.hotspotAnchors.grille);

    this.hotspotAnchors.contacts.position.set(0.0, -1.78, 0.0);
    this.rightEarbud.add(this.hotspotAnchors.contacts);

    this.hotspotAnchors.led.position.set(0, -0.48, CASE_DIMS.halfD + 0.04);
    this.caseParts.baseGroup.add(this.hotspotAnchors.led);

    this.hotspotAnchors.hinge.position.set(0, 0.0, CASE_DIMS.hingeZ - 0.10);
    this.caseParts.baseGroup.add(this.hotspotAnchors.hinge);

    this.hotspotAnchors.usbc.position.set(0, CASE_DIMS.baseBottomY - 0.06, 0);
    this.caseParts.baseGroup.add(this.hotspotAnchors.usbc);

    this.scene.add(this.productGroup);
    this._applyArticulation(0);
  }

  _initEvents() {
    this._onResize = () => {
      const w = this.container.clientWidth;
      const h = this.container.clientHeight;
      if (!w || !h) return;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };
    window.addEventListener('resize', this._onResize);

    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObs = new ResizeObserver(() => this._onResize());
      this._resizeObs.observe(this.container);
    }

    const dom = this.renderer.domElement;
    this._onPointerDown = (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    this._onPointerUp = (e) => {
      const dist = Math.hypot(
        e.clientX - this.pointerDownPos.x,
        e.clientY - this.pointerDownPos.y
      );
      if (dist > 6) return;

      const hit = this._raycast(e);
      if (!hit) return;

      this.manualOverride = true;
      if (this._isDescendant(hit, this.leftEarbud)) {
        this.toggleEarbud('left');
      } else if (this._isDescendant(hit, this.rightEarbud)) {
        this.toggleEarbud('right');
      } else if (this._isDescendant(hit, this.caseParts.lidPivot)) {
        this.toggleLid();
      }
    };

    this._onPointerMove = (e) => {
      const hit = this._raycast(e);
      const interactive =
        hit &&
        (this._isDescendant(hit, this.leftEarbud) ||
          this._isDescendant(hit, this.rightEarbud) ||
          this._isDescendant(hit, this.caseParts.lidPivot));
      dom.style.cursor = interactive ? 'pointer' : 'grab';
    };

    this._onWheel = (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        this.zoomBy(e.deltaY > 0 ? 1.12 : 0.89);
      }
    };

    dom.addEventListener('pointerdown', this._onPointerDown);
    dom.addEventListener('pointerup', this._onPointerUp);
    dom.addEventListener('pointermove', this._onPointerMove);
    dom.addEventListener('wheel', this._onWheel, { passive: false });
  }

  _raycast(event) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.productGroup.children, true);
    return hits.length > 0 ? hits[0].object : null;
  }

  _isDescendant(obj, parent) {
    let curr = obj;
    while (curr) {
      if (curr === parent) return true;
      curr = curr.parent;
    }
    return false;
  }

  // ---------------------------------------------------------------------------
  // Public Control API
  // ---------------------------------------------------------------------------
  setVariant(variantId) {
    if (!COLOR_VARIANTS[variantId]) return;
    this.state.variant = variantId;
    this.setMaterialVariant(variantId);
    this.onStateChange({ ...this.state });
  }

  setLidOpen(open) {
    this.manualOverride = true;
    this.state.lidOpen = Boolean(open);
    this.onStateChange({ ...this.state });
  }

  toggleLid() {
    this.setLidOpen(!this.state.lidOpen);
  }

  toggleEarbud(side) {
    this.manualOverride = true;
    if (side === 'left') {
      this.state.leftRemoved = !this.state.leftRemoved;
      if (this.state.leftRemoved && !this.state.lidOpen) {
        this.state.lidOpen = true;
      }
    } else {
      this.state.rightRemoved = !this.state.rightRemoved;
      if (this.state.rightRemoved && !this.state.lidOpen) {
        this.state.lidOpen = true;
      }
    }
    this.onStateChange({ ...this.state });
  }

  setEarbudsRemoved(removed) {
    this.manualOverride = true;
    const next = Boolean(removed);
    this.state.leftRemoved = next;
    this.state.rightRemoved = next;
    if (next && !this.state.lidOpen) {
      this.state.lidOpen = true;
    }
    this.onStateChange({ ...this.state });
  }

  setAutoRotate(enabled) {
    this.state.autoRotate = Boolean(enabled);
    this.controls.autoRotate = this.state.autoRotate;
    this.controls.autoRotateSpeed = 1.6;
    this.onStateChange({ ...this.state });
  }

  setShowHotspots(show) {
    this.state.showHotspots = Boolean(show);
    this.onStateChange({ ...this.state });
  }

  zoomBy(factor) {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const nextLen = THREE.MathUtils.clamp(
      offset.length() * factor,
      this.controls.minDistance,
      this.controls.maxDistance
    );
    offset.setLength(nextLen);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
  }

  focusPreset(presetName, isManual = true) {
    const preset = CAMERA_PRESETS[presetName];
    if (!preset) return;

    if (isManual) {
      this.manualOverride = true;
    }

    if (presetName === 'closed') {
      this.state.leftRemoved = false;
      this.state.rightRemoved = false;
      this.state.lidOpen = false;
      this.onStateChange({ ...this.state });
    } else if (presetName === 'open') {
      this.state.lidOpen = true;
      this.onStateChange({ ...this.state });
    } else if (presetName === 'earbud') {
      if (!this.state.rightRemoved) {
        this.state.rightRemoved = true;
        this.state.lidOpen = true;
        this.onStateChange({ ...this.state });
      }
    }

    this.anim.camTransition = {
      startPos: this.camera.position.clone(),
      endPos: new THREE.Vector3(...preset.pos),
      startTarget: this.controls.target.clone(),
      endTarget: new THREE.Vector3(...preset.target),
      progress: 0,
    };
  }

  /**
   * Drives smooth scroll-based 3D camera choreography, rotation, and articulation.
   * `progress` spans [0, 1] across the Hero + 4 Feature Highlights chapters.
   */
  setScrollProgress(progress) {
    const t = THREE.MathUtils.clamp(progress, 0, 1);
    const chapter = Math.min(4, Math.floor(t * 4 + 0.35));

    if (chapter !== this.lastScrollChapter) {
      this.manualOverride = false;
      this.lastScrollChapter = chapter;
    }

    if (this.state.activeChapter !== chapter) {
      this.state.activeChapter = chapter;
      this.onStateChange({ ...this.state });
    }

    if (this.manualOverride || this.state.autoRotate) return;

    let k0 = SCROLL_KEYFRAMES[0];
    let k1 = SCROLL_KEYFRAMES[SCROLL_KEYFRAMES.length - 1];
    for (let i = 0; i < SCROLL_KEYFRAMES.length - 1; i++) {
      if (t >= SCROLL_KEYFRAMES[i].t && t <= SCROLL_KEYFRAMES[i + 1].t) {
        k0 = SCROLL_KEYFRAMES[i];
        k1 = SCROLL_KEYFRAMES[i + 1];
        break;
      }
    }

    const span = Math.max(1e-5, k1.t - k0.t);
    const rawAlpha = THREE.MathUtils.clamp((t - k0.t) / span, 0, 1);
    const alpha = rawAlpha * rawAlpha * (3 - 2 * rawAlpha);

    const targetPos = new THREE.Vector3(...k0.pos).lerp(
      new THREE.Vector3(...k1.pos),
      alpha
    );
    const targetLook = new THREE.Vector3(...k0.target).lerp(
      new THREE.Vector3(...k1.target),
      alpha
    );

    this.anim.camTransition = {
      startPos: this.camera.position.clone(),
      endPos: targetPos,
      startTarget: this.controls.target.clone(),
      endTarget: targetLook,
      progress: 0.35,
    };

    this.anim.targetYaw = THREE.MathUtils.lerp(k0.yaw, k1.yaw, alpha);

    const activeBeat = rawAlpha < 0.5 ? k0 : k1;
    if (
      this.state.lidOpen !== activeBeat.lidOpen ||
      this.state.leftRemoved !== activeBeat.leftRemoved ||
      this.state.rightRemoved !== activeBeat.rightRemoved
    ) {
      this.state.lidOpen = activeBeat.lidOpen;
      this.state.leftRemoved = activeBeat.leftRemoved;
      this.state.rightRemoved = activeBeat.rightRemoved;
      this.onStateChange({ ...this.state });
    }
  }

  setHotspotCallback(cb) {
    this.onHotspotsUpdate = cb;
  }

  exportGLB(filename) {
    return new Promise((resolve, reject) => {
      const exporter = new GLTFExporter();
      const exportGroup = new THREE.Group();
      exportGroup.name = `WirelessEarbuds_${this.state.variant}`;
      exportGroup.scale.setScalar(0.01);

      this.productGroup.updateMatrixWorld(true);
      exportGroup.add(this.caseParts.root.clone(true));
      exportGroup.add(this.leftEarbud.clone(true));
      exportGroup.add(this.rightEarbud.clone(true));

      exporter.parse(
        exportGroup,
        (result) => {
          const blob = new Blob([result], { type: 'model/gltf-binary' });
          if (filename) {
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }
          resolve(blob);
        },
        (error) => reject(error),
        { binary: true }
      );
    });
  }

  _computeEarbudTransform(side, extractT, time) {
    const isLeft = side === 'left';
    const dir = isLeft ? 1 : -1;
    const dockedX = isLeft ? CASE_DIMS.leftStemX : CASE_DIMS.rightStemX;
    const dockedY = CASE_DIMS.dockedEarbudY;
    const dockedZ = CASE_DIMS.stemZ;

    const liftT = Math.min(1, extractT / 0.45);
    const liftEase = liftT * liftT * (3 - 2 * liftT);

    const glideT = Math.max(0, Math.min(1, (extractT - 0.45) / 0.55));
    const glideEase = glideT * glideT * (3 - 2 * glideT);

    const hoverY = extractT > 0.95 ? Math.sin(time * 2.1 + (isLeft ? 0 : 1.4)) * 0.055 : 0;

    const targetX = isLeft ? -2.25 : 2.15;
    const targetY = isLeft ? 2.15 : 2.28;
    const targetZ = isLeft ? 0.36 : 0.42;

    const x = THREE.MathUtils.lerp(dockedX, targetX, glideEase);
    const y = dockedY + 2.05 * liftEase + (targetY - (dockedY + 2.05)) * glideEase + hoverY;
    const z = THREE.MathUtils.lerp(dockedZ, targetZ, glideEase);

    const rotY = THREE.MathUtils.lerp(0, dir * -0.32, glideEase);
    const rotZ = THREE.MathUtils.lerp(0, dir * -0.14, glideEase);
    const rotX = THREE.MathUtils.lerp(0, 0.08, glideEase);

    return { x, y, z, rotX, rotY, rotZ };
  }

  _applyArticulation(dt) {
    this.anim.clockTime += dt;

    const targetLid = this.state.lidOpen ? 1.0 : 0.0;
    this.anim.lid = THREE.MathUtils.damp(this.anim.lid, targetLid, 5.2, dt);

    const leftTarget = this.state.leftRemoved && this.anim.lid > 0.72 ? 1.0 : 0.0;
    const rightTarget = this.state.rightRemoved && this.anim.lid > 0.72 ? 1.0 : 0.0;

    this.anim.leftExtract = THREE.MathUtils.damp(this.anim.leftExtract, leftTarget, 4.6, dt);
    this.anim.rightExtract = THREE.MathUtils.damp(this.anim.rightExtract, rightTarget, 4.6, dt);

    this.anim.modelYaw = THREE.MathUtils.damp(this.anim.modelYaw, this.anim.targetYaw, 4.5, dt);
    this.productGroup.rotation.y = this.anim.modelYaw;

    const openAngle = -1.82;
    this.caseParts.lidPivot.rotation.x = this.anim.lid * openAngle;

    const leftPose = this._computeEarbudTransform('left', this.anim.leftExtract, this.anim.clockTime);
    this.leftEarbud.position.set(leftPose.x, leftPose.y, leftPose.z);
    this.leftEarbud.rotation.set(leftPose.rotX, leftPose.rotY, leftPose.rotZ);

    const rightPose = this._computeEarbudTransform('right', this.anim.rightExtract, this.anim.clockTime);
    this.rightEarbud.position.set(rightPose.x, rightPose.y, rightPose.z);
    this.rightEarbud.rotation.set(rightPose.rotX, rightPose.rotY, rightPose.rotZ);

    const ledMat = this.materials.indicatorLed;
    if (this.anim.lid > 0.35) {
      ledMat.emissive.set('#34d399');
      ledMat.color.set('#d1fae5');
      ledMat.emissiveIntensity = 1.6 + Math.sin(this.anim.clockTime * 3.0) * 0.35;
    } else {
      ledMat.emissive.set('#f59e0b');
      ledMat.color.set('#fef3c7');
      ledMat.emissiveIntensity = 1.45;
    }
  }

  _updateCameraTransition(dt) {
    const tr = this.anim.camTransition;
    if (!tr) return;
    tr.progress = Math.min(1, tr.progress + dt * 2.2);
    const e = 1 - Math.pow(1 - tr.progress, 3);

    this.camera.position.lerpVectors(tr.startPos, tr.endPos, e);
    this.controls.target.lerpVectors(tr.startTarget, tr.endTarget, e);

    if (tr.progress >= 1) {
      this.anim.camTransition = null;
    }
  }

  _updateHotspots() {
    if (!this.onHotspotsUpdate) return;
    if (!this.state.showHotspots) {
      this.onHotspotsUpdate([]);
      return;
    }

    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const defs = [
      { key: 'silicone', label: 'Silicone Ear Tip', preset: 'earbud', visible: this.anim.rightExtract > 0.5 },
      { key: 'grille', label: 'Fine Speaker Grille', preset: 'earbud', visible: this.anim.rightExtract > 0.5 },
      { key: 'contacts', label: 'Metal Charging Contacts', preset: 'earbud', visible: this.anim.rightExtract > 0.5 },
      { key: 'led', label: 'Status LED Indicator', preset: 'closed', visible: true },
      { key: 'hinge', label: 'Precision Metal Hinge', preset: 'hinge', visible: true },
      { key: 'usbc', label: 'USB-C Port Underneath', preset: 'usbc', visible: true },
    ];

    const tempV = new THREE.Vector3();
    const projected = [];

    for (const item of defs) {
      if (!item.visible) continue;
      this.hotspotAnchors[item.key].getWorldPosition(tempV);
      tempV.project(this.camera);
      if (tempV.z > 1) continue;

      const x = (tempV.x * 0.5 + 0.5) * w;
      const y = (-tempV.y * 0.5 + 0.5) * h;
      projected.push({
        key: item.key,
        label: item.label,
        preset: item.preset,
        x,
        y,
      });
    }

    this.onHotspotsUpdate(projected);
  }

  _animate() {
    this._raf = requestAnimationFrame(() => this._animate());
    const dt = Math.min(this.clock.getDelta(), 0.05);

    this._applyArticulation(dt);
    this._updateCameraTransition(dt);
    this.controls.update();

    const camY = this.camera.position.y;
    const groundFade = THREE.MathUtils.clamp((camY + 1.8) / 1.5, 0, 1);
    this.shadowMat.opacity = 0.16 * groundFade;
    this.shadowPlane.visible = groundFade > 0.02;

    this.renderer.render(this.scene, this.camera);
    this._updateHotspots();
  }

  dispose() {
    cancelAnimationFrame(this._raf);
    window.removeEventListener('resize', this._onResize);
    this._resizeObs?.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this._onPointerDown);
    dom.removeEventListener('pointerup', this._onPointerUp);
    dom.removeEventListener('pointermove', this._onPointerMove);
    dom.removeEventListener('wheel', this._onWheel);
    this.controls.dispose();
    this.envRT?.dispose();
    this.renderer.dispose();
  }
}
