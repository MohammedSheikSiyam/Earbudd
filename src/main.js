import './styles/main.css';
import { COLOR_VARIANTS } from './scene/materials.js';
import { ProductViewer } from './scene/ProductViewer.js';

const viewerContainer = document.getElementById('viewer-canvas');
const hotspotLayer = document.getElementById('hotspot-layer');
const swatchesContainer = document.getElementById('color-swatches');
const selectedColorName = document.getElementById('selected-color-name');
const stageChapterLabel = document.getElementById('stage-chapter-label');

const navFinishPill = document.getElementById('nav-finish-pill');
const navFinishDot = document.getElementById('nav-finish-dot');
const navFinishLabel = document.getElementById('nav-finish-label');
const btnNavOrder = document.getElementById('btn-nav-order');

const btnToggleLid = document.getElementById('btn-toggle-lid');
const lidStateLabel = document.getElementById('lid-state-label');
const btnToggleLeft = document.getElementById('btn-toggle-left');
const leftStateLabel = document.getElementById('left-state-label');
const btnToggleRight = document.getElementById('btn-toggle-right');
const rightStateLabel = document.getElementById('right-state-label');
const btnToggleBoth = document.getElementById('btn-toggle-both');
const bothStateLabel = document.getElementById('both-state-label');

const btnHotspots = document.getElementById('btn-hotspots');
const btnAutoRotate = document.getElementById('btn-autorotate');
const btnZoomIn = document.getElementById('btn-zoom-in');
const btnZoomOut = document.getElementById('btn-zoom-out');

const btnAddToBag = document.getElementById('btn-add-to-bag');
const btnExportGlb = document.getElementById('btn-export-glb');
const btnSpecsExport = document.getElementById('btn-specs-export');
const presetButtons = Array.from(document.querySelectorAll('.preset-btn'));
const finishTiles = Array.from(document.querySelectorAll('.finish-tile'));
const storyChapters = Array.from(document.querySelectorAll('.story-chapter'));
const experienceWrapper = document.getElementById('showcase-experience');
const highlightsTrack = document.getElementById('highlights');

const CHAPTER_LABELS = [
  '3D STUDIO · HERO VIEW',
  '01 / PEBBLE CASE & METAL HINGE',
  '02 / SPEAKER GRILLES & SILICONE TIP',
  '03 / SCULPTED WELLS & GOLD CONTACTS',
  '04 / USB-C PORT & STATUS LED',
];

const hotspotPins = new Map();
const variantOrder = ['white', 'mint', 'gray'];

function syncUI(state) {
  const variant = COLOR_VARIANTS[state.variant];
  selectedColorName.textContent = variant.label;
  navFinishLabel.textContent = variant.label;
  navFinishDot.style.background = variant.swatch;

  Array.from(swatchesContainer.children).forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.variant === state.variant);
  });

  finishTiles.forEach((tile) => {
    tile.classList.toggle('active', tile.dataset.finish === state.variant);
  });

  btnToggleLid.classList.toggle('active', state.lidOpen);
  lidStateLabel.textContent = state.lidOpen ? 'Open' : 'Closed';

  btnToggleLeft.classList.toggle('active', state.leftRemoved);
  leftStateLabel.textContent = state.leftRemoved ? 'Removed' : 'Docked';

  btnToggleRight.classList.toggle('active', state.rightRemoved);
  rightStateLabel.textContent = state.rightRemoved ? 'Removed' : 'Docked';

  const bothRemoved = state.leftRemoved && state.rightRemoved;
  btnToggleBoth.classList.toggle('active', bothRemoved);
  bothStateLabel.textContent = bothRemoved ? 'Dock All' : 'Remove All';

  btnHotspots.classList.toggle('active', state.showHotspots);
  btnAutoRotate.classList.toggle('active', state.autoRotate);

  const chapterIdx = state.activeChapter || 0;
  stageChapterLabel.textContent = CHAPTER_LABELS[chapterIdx] || CHAPTER_LABELS[0];
  storyChapters.forEach((el) => {
    el.classList.toggle('is-active', Number(el.dataset.chapter) === chapterIdx);
  });
}

const viewer = new ProductViewer(viewerContainer, syncUI);
window.__productViewer = viewer;

// Build Hero color swatches
Object.values(COLOR_VARIANTS).forEach((variant) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'swatch-btn';
  btn.dataset.variant = variant.id;

  const circle = document.createElement('span');
  circle.className = 'swatch-circle';
  circle.style.background = variant.swatch;

  const label = document.createElement('span');
  label.textContent =
    variant.id === 'white' ? 'White' : variant.id === 'mint' ? 'Mint' : 'Dark Gray';

  btn.appendChild(circle);
  btn.appendChild(label);
  btn.addEventListener('click', () => viewer.setVariant(variant.id));
  swatchesContainer.appendChild(btn);
});

// Top nav quick finish cycler
navFinishPill.addEventListener('click', () => {
  const idx = variantOrder.indexOf(viewer.state.variant);
  const next = variantOrder[(idx + 1) % variantOrder.length];
  viewer.setVariant(next);
});

// Lifestyle section finish tiles
finishTiles.forEach((tile) => {
  tile.addEventListener('click', () => {
    viewer.setVariant(tile.dataset.finish);
  });
});

// Articulation buttons
btnToggleLid.addEventListener('click', () => viewer.toggleLid());
btnToggleLeft.addEventListener('click', () => viewer.toggleEarbud('left'));
btnToggleRight.addEventListener('click', () => viewer.toggleEarbud('right'));
btnToggleBoth.addEventListener('click', () => {
  const allOut = viewer.state.leftRemoved && viewer.state.rightRemoved;
  viewer.setEarbudsRemoved(!allOut);
});

// Stage HUD controls
btnHotspots.addEventListener('click', () => {
  viewer.setShowHotspots(!viewer.state.showHotspots);
});

btnAutoRotate.addEventListener('click', () => {
  viewer.setAutoRotate(!viewer.state.autoRotate);
});

btnZoomIn.addEventListener('click', () => viewer.zoomBy(0.84));
btnZoomOut.addEventListener('click', () => viewer.zoomBy(1.18));

// Camera presets
presetButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    presetButtons.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    viewer.focusPreset(btn.dataset.preset, true);
  });
});

// Hotspot overlay sync
viewer.setHotspotCallback((items) => {
  const activeKeys = new Set(items.map((item) => item.key));

  for (const [key, el] of hotspotPins.entries()) {
    if (!activeKeys.has(key)) {
      el.remove();
      hotspotPins.delete(key);
    }
  }

  for (const item of items) {
    let pin = hotspotPins.get(item.key);
    if (!pin) {
      pin = document.createElement('button');
      pin.type = 'button';
      pin.className = 'hotspot-pin';
      pin.innerHTML = `<span class="hotspot-dot"></span><span>${item.label}</span>`;
      pin.addEventListener('click', () => {
        presetButtons.forEach((b) =>
          b.classList.toggle('active', b.dataset.preset === item.preset)
        );
        viewer.focusPreset(item.preset, true);
      });
      hotspotLayer.appendChild(pin);
      hotspotPins.set(item.key, pin);
    }
    pin.style.left = `${item.x.toFixed(1)}px`;
    pin.style.top = `${item.y.toFixed(1)}px`;
  }
});

// Scroll-driven 3D choreography across Hero + Highlights track
function handleScrollChoreography() {
  if (!experienceWrapper || !highlightsTrack) return;
  const wrapperRect = experienceWrapper.getBoundingClientRect();
  const trackRect = highlightsTrack.getBoundingClientRect();
  const vh = window.innerHeight;

  // Progress = 0 while at top Hero, smoothly ramps to 1.0 as user reaches the last chapter
  const startY = wrapperRect.top; // 0 when at top
  const totalScrollable = Math.max(1, wrapperRect.height - vh * 0.9);
  const scrolled = Math.max(0, -startY);
  const progress = Math.min(1, scrolled / totalScrollable);

  // Only drive scroll choreography while the showcase section is in view
  if (trackRect.bottom > 0 && wrapperRect.top < vh) {
    viewer.setScrollProgress(progress);
  }
}

let scrollTicking = false;
window.addEventListener(
  'scroll',
  () => {
    if (!scrollTicking) {
      requestAnimationFrame(() => {
        handleScrollChoreography();
        scrollTicking = false;
      });
      scrollTicking = true;
    }
  },
  { passive: true }
);

// Interactive Acoustic DSP Visualizer
const modeTabs = Array.from(document.querySelectorAll('.mode-tab'));
const modeDescription = document.getElementById('mode-description');
const modeBadge = document.getElementById('mode-badge');
const signalWave = document.getElementById('signal-wave');
const ambientWave = document.getElementById('ambient-wave');

const ACOUSTIC_MODES = {
  anc: {
    badge: '−48 dB ISOLATION',
    desc: 'Feedforward and feedback microphones sample external sound 48,000 times per second to cancel low-frequency cabin and street rumble before it reaches the silicone seal.',
    amp: 12,
    freq: 0.032,
  },
  transparency: {
    badge: 'NATURAL PASS-THROUGH',
    desc: 'Dual outer acoustic vents and phase-aligned microphones let conversations and ambient street cues pass through with near-zero occlusion.',
    amp: 34,
    freq: 0.045,
  },
  studio: {
    badge: '24-BIT / 96 KHZ EQ',
    desc: 'Reference-tuned 11 mm titanium transducer curve with ultra-low 0.08% distortion for studio-grade separation across sub-bass, vocals, and air.',
    amp: 44,
    freq: 0.052,
  },
};

let activeAcousticMode = 'anc';
modeTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    modeTabs.forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    activeAcousticMode = tab.dataset.mode;
    const cfg = ACOUSTIC_MODES[activeAcousticMode];
    modeBadge.textContent = cfg.badge;
    modeDescription.textContent = cfg.desc;
  });
});

let wavePhase = 0;
function animateAcousticWave() {
  wavePhase += 0.045;
  const cfg = ACOUSTIC_MODES[activeAcousticMode];

  const ptsSignal = [];
  const ptsAmbient = [];
  for (let x = 20; x <= 500; x += 12) {
    const env = Math.sin(((x - 20) / 480) * Math.PI);
    const yAmb = 110 + Math.sin(x * 0.035 + wavePhase) * 46 * env;
    const ySig =
      110 +
      Math.sin(x * cfg.freq - wavePhase * 1.25) * cfg.amp * env +
      Math.cos(x * 0.02 + wavePhase * 0.6) * (cfg.amp * 0.25) * env;
    ptsAmbient.push(`${ptsAmbient.length === 0 ? 'M' : 'L'}${x},${yAmb.toFixed(1)}`);
    ptsSignal.push(`${ptsSignal.length === 0 ? 'M' : 'L'}${x},${ySig.toFixed(1)}`);
  }

  if (ambientWave && signalWave) {
    ambientWave.setAttribute('d', ptsAmbient.join(' '));
    signalWave.setAttribute('d', ptsSignal.join(' '));
  }
  requestAnimationFrame(animateAcousticWave);
}
requestAnimationFrame(animateAcousticWave);

// Order & GLB export handlers
function triggerOrderFeedback(btn, defaultLabel) {
  const colorLabel = COLOR_VARIANTS[viewer.state.variant].label;
  btn.textContent = `Added (${colorLabel}) ✓`;
  setTimeout(() => {
    btn.textContent = defaultLabel;
  }, 1800);
}

btnAddToBag.addEventListener('click', () =>
  triggerOrderFeedback(btnAddToBag, 'Order AuraPods — $189')
);
btnNavOrder.addEventListener('click', () =>
  triggerOrderFeedback(btnNavOrder, 'Order — $189')
);

async function handleExportGlb(btn, defaultLabel) {
  const variantId = viewer.state.variant;
  btn.textContent = 'Exporting...';
  btn.disabled = true;
  try {
    await viewer.exportGLB(`aurapods-${variantId}.glb`);
    btn.textContent = 'Exported ✓';
  } catch (err) {
    console.error('GLB export failed:', err);
    btn.textContent = 'Export Failed';
  } finally {
    setTimeout(() => {
      btn.disabled = false;
      btn.textContent = defaultLabel;
    }, 1800);
  }
}

btnExportGlb.addEventListener('click', () =>
  handleExportGlb(btnExportGlb, 'Export .GLB')
);
btnSpecsExport.addEventListener('click', () =>
  handleExportGlb(btnSpecsExport, 'Export Current 3D State')
);

// Newsletter form
const newsletterForm = document.getElementById('newsletter-form');
const newsletterInput = document.getElementById('newsletter-email');
const newsletterFeedback = document.getElementById('newsletter-feedback');

newsletterForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!newsletterInput.value.trim()) return;
  newsletterFeedback.textContent = `Subscribed ${newsletterInput.value.trim()} for Aura Studio updates.`;
  newsletterInput.value = '';
});

// Initial sync
syncUI(viewer.state);
