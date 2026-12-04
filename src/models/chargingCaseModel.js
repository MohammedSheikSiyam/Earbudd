import * as THREE from 'three';
import {
  buildLoftedPebbleShell,
  buildSculptedRoundedDeck,
  createStadiumShape,
  sdRotatedEllipse,
  smoothMin,
} from './geometryUtils.js';

export const CASE_DIMS = {
  halfW: 3.04,
  halfD: 1.09,
  cornerR: 1.088,
  baseBottomY: -2.72,
  lidTopY: 1.80,
  hingeZ: -1.088,
  leftStemX: -1.62,
  rightStemX: 1.62,
  stemZ: 0.0,
  dockedEarbudY: 0.12,
};

/**
 * Generates vertical profile rings for the lower pebble shell (base).
 */
function createBaseShellRings() {
  const { halfW, halfD, cornerR, baseBottomY } = CASE_DIMS;
  const rings = [];

  // Flat-pebble bottom plateau around USB-C port (y = -2.72 to -2.69)
  const bottomScale = 0.56;
  rings.push({
    y: baseBottomY,
    halfW: halfW * bottomScale,
    halfD: halfD * 0.40,
    radius: cornerR * 0.40,
  });

  // Smooth lower pebble curve from y = -2.72 up to y = -1.42
  const curveSteps = 16;
  const curveStartY = -1.42;
  const curveDrop = curveStartY - baseBottomY; // 1.30
  for (let i = 1; i <= curveSteps; i++) {
    const t = (i / curveSteps) * (Math.PI * 0.5); // 0 -> pi/2
    const sinT = Math.sin(t);
    const cosT = Math.cos(t);

    // Superelliptic-style pebble ease
    const y = baseBottomY + curveDrop * (1 - Math.pow(cosT, 1.55));
    const wFrac = bottomScale + (1 - bottomScale) * Math.pow(sinT, 0.88);
    const dFrac = 0.40 + (1 - 0.40) * Math.pow(sinT, 0.85);

    const hw = halfW * wFrac;
    const hd = halfD * dFrac;
    const r = Math.min(cornerR * dFrac, hd - 0.002);
    rings.push({ y, halfW: hw, halfD: hd, radius: r });
  }

  // Upper vertical wall with tiny ergonomic taper & parting seam bevel
  rings.push({ y: -0.75, halfW: halfW * 1.002, halfD: halfD * 1.002, radius: cornerR * 1.002 });
  rings.push({ y: -0.045, halfW, halfD, radius: cornerR });
  rings.push({ y: -0.012, halfW: halfW - 0.018, halfD: halfD - 0.018, radius: cornerR - 0.018 });
  rings.push({ y: 0.0, halfW: halfW - 0.025, halfD: halfD - 0.025, radius: cornerR - 0.025 });

  return rings;
}

/**
 * Generates vertical profile rings for the upper pebble shell (lid).
 */
function createLidShellRings() {
  const { halfW, halfD, cornerR, lidTopY } = CASE_DIMS;
  const rings = [];

  // Parting seam bevel at y = 0 up to vertical wall
  rings.push({ y: 0.0, halfW: halfW - 0.025, halfD: halfD - 0.025, radius: cornerR - 0.025 });
  rings.push({ y: 0.014, halfW: halfW - 0.016, halfD: halfD - 0.016, radius: cornerR - 0.016 });
  rings.push({ y: 0.05, halfW, halfD, radius: cornerR });
  rings.push({ y: 0.56, halfW: halfW * 0.996, halfD: halfD * 0.996, radius: cornerR * 0.996 });

  // Smooth domed pebble top from y = 0.56 up to y = 1.80
  const curveSteps = 16;
  const startY = 0.56;
  const rise = lidTopY - startY; // 1.24
  const topScaleW = 0.52;
  const topScaleD = 0.34;

  for (let i = 1; i <= curveSteps; i++) {
    const t = (i / curveSteps) * (Math.PI * 0.5);
    const sinT = Math.sin(t);
    const cosT = Math.cos(t);

    const y = startY + rise * Math.pow(sinT, 0.86);
    const wFrac = topScaleW + (1 - topScaleW) * Math.pow(cosT, 0.88);
    const dFrac = topScaleD + (1 - topScaleD) * Math.pow(cosT, 0.85);

    const hw = halfW * wFrac;
    const hd = halfD * dFrac;
    const r = Math.min(cornerR * dFrac, hd - 0.002);
    rings.push({ y, halfW: hw, halfD: hd, radius: r });
  }

  return rings;
}

/**
 * Builds the USB-C receptacle embedded flush on the underside of the charging case.
 */
function buildUsbCPort(materials) {
  const usbGroup = new THREE.Group();
  usbGroup.name = 'UsbCPort';
  usbGroup.position.set(0, CASE_DIMS.baseBottomY + 0.003, 0);

  // Outer brushed metallic bezel ring (extruded stadium ring)
  const outerShape = createStadiumShape(0.92, 0.32, 0.16);
  const innerHole = createStadiumShape(0.76, 0.20, 0.10);
  outerShape.holes.push(innerHole);

  const bezelGeom = new THREE.ExtrudeGeometry(outerShape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 3,
    curveSegments: 24,
  });
  bezelGeom.rotateX(Math.PI * 0.5);
  const bezelMesh = new THREE.Mesh(bezelGeom, materials.brushedMetal);
  bezelMesh.name = 'UsbC_Bezel';
  bezelMesh.position.y = 0.032;
  usbGroup.add(bezelMesh);

  // Dark recessed port cavity going upward into the case bottom
  const cavityShape = createStadiumShape(0.76, 0.20, 0.10);
  const cavityGeom = new THREE.ExtrudeGeometry(cavityShape, {
    depth: 0.32,
    bevelEnabled: false,
    curveSegments: 24,
  });
  cavityGeom.rotateX(-Math.PI * 0.5);
  const cavityMesh = new THREE.Mesh(cavityGeom, materials.darkRecess);
  cavityMesh.name = 'UsbC_Cavity';
  cavityMesh.position.y = 0.015;
  usbGroup.add(cavityMesh);

  // Inner dark backplate floor so it looks completely solid inside
  const backCapGeom = new THREE.PlaneGeometry(0.74, 0.19);
  backCapGeom.rotateX(Math.PI * 0.5);
  const backCap = new THREE.Mesh(backCapGeom, materials.darkRecess);
  backCap.position.y = 0.32;
  usbGroup.add(backCap);

  // Characteristic central USB-C horizontal tongue with gold contact pins
  const tongueShape = createStadiumShape(0.54, 0.055, 0.026);
  const tongueGeom = new THREE.ExtrudeGeometry(tongueShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 2,
    curveSegments: 12,
  });
  tongueGeom.rotateX(-Math.PI * 0.5);
  const tongueMesh = new THREE.Mesh(tongueGeom, materials.usbCTongue);
  tongueMesh.name = 'UsbC_Tongue';
  tongueMesh.position.y = 0.065;
  usbGroup.add(tongueMesh);

  return usbGroup;
}

/**
 * Builds the deep vertical stem tube + gold pogo charging pins inside each base well.
 */
function buildStemWellAndPins(side, xPos, materials) {
  const wellGroup = new THREE.Group();
  wellGroup.name = `${side}_StemWell`;
  wellGroup.position.set(xPos, 0, CASE_DIMS.stemZ);

  // Smooth matte inner stem cylinder descending from y = -0.34 down to y = -1.98
  const tubeGeom = new THREE.CylinderGeometry(0.242, 0.212, 1.66, 36, 1, true);
  const tubeMat = materials.innerPlastic.clone();
  tubeMat.side = THREE.BackSide;
  const tubeMesh = new THREE.Mesh(tubeGeom, tubeMat);
  tubeMesh.position.y = -1.16;
  wellGroup.add(tubeMesh);

  // Dark metallic floor at bottom of stem well
  const floorGeom = new THREE.CircleGeometry(0.212, 32);
  floorGeom.rotateX(-Math.PI * 0.5);
  const floorMesh = new THREE.Mesh(floorGeom, materials.darkRecess);
  floorMesh.position.y = -1.98;
  wellGroup.add(floorMesh);

  // Two tiny gold charging contact pogo pins at the bottom of the well
  for (let p = -1; p <= 1; p += 2) {
    const pinGeom = new THREE.CapsuleGeometry(0.026, 0.055, 6, 12);
    const pinMesh = new THREE.Mesh(pinGeom, materials.chargingContact);
    pinMesh.position.set(p * 0.065, -1.93, 0);
    wellGroup.add(pinMesh);
  }

  return wellGroup;
}

/**
 * Builds the articulated rounded-pebble charging case with:
 * - CaseBase (pebble shell, sculpted earbud wells, stem tubes + gold charging pins,
 *   front LED indicator light, rear metallic hinge plate, side lanyard accent, USB-C port underneath)
 * - CaseLid_Pivot (pivots at the rear hinge axis, pebble upper shell + dual concave interior pockets)
 */
export function buildChargingCase(materials) {
  const { halfW, halfD, cornerR, baseBottomY, lidTopY, hingeZ } = CASE_DIMS;

  const root = new THREE.Group();
  root.name = 'ChargingCase';

  // ===========================================================================
  // 1. CASE BASE
  // ===========================================================================
  const baseGroup = new THREE.Group();
  baseGroup.name = 'CaseBase';

  // Outer pebble base shell
  const baseRings = createBaseShellRings();
  const baseShellGeom = buildLoftedPebbleShell(baseRings, 128, {
    capBottomY: baseBottomY,
    capTopY: null,
  });
  const baseShell = new THREE.Mesh(baseShellGeom, materials.mattePlastic);
  baseShell.name = 'CaseBase_Shell';
  baseShell.castShadow = true;
  baseShell.receiveShadow = true;
  baseGroup.add(baseShell);

  // Sculpted interior deck with left & right contoured earbud pockets + stem funnels
  const baseDeckGeom = buildSculptedRoundedDeck({
    halfW: halfW - 0.025,
    halfD: halfD - 0.025,
    radius: cornerR - 0.025,
    radialSegments: 128,
    ringSegments: 54,
    baseY: 0.0,
    heightFn: (x, z) => {
      // Smooth contoured pockets for Left (x < 0) and Right (x > 0) earbuds
      const dLeftStem = Math.hypot(x - CASE_DIMS.leftStemX, z - CASE_DIMS.stemZ) - 0.242;
      const dRightStem = Math.hypot(x - CASE_DIMS.rightStemX, z - CASE_DIMS.stemZ) - 0.242;

      // Bulb + ear-tip pocket extending inward from each stem
      const dLeftPocket = sdRotatedEllipse(x, z, -1.16, 0.05, 0.72, 0.52, -0.08);
      const dRightPocket = sdRotatedEllipse(x, z, 1.16, 0.05, 0.72, 0.52, 0.08);

      const dLeft = smoothMin(dLeftStem, dLeftPocket, 0.22);
      const dRight = smoothMin(dRightStem, dRightPocket, 0.22);
      const dStemMin = Math.min(dLeftStem, dRightStem);

      let depth = 0;

      // Smooth pocket depression for earbud bulb & silicone tip
      const pocketDist = Math.min(dLeft, dRight);
      if (pocketDist < 0.14) {
        const t = Math.max(0, Math.min(1, (0.14 - pocketDist) / 0.42));
        const smoothT = t * t * (3 - 2 * t);
        depth = Math.max(depth, 0.34 * smoothT);
      }

      // Deeper funnel around stem entry (meets the vertical stem cylinder cleanly at y = -0.36)
      if (dStemMin < 0.12) {
        const t = Math.max(0, Math.min(1, (0.12 - dStemMin) / 0.18));
        const smoothT = t * t * (3 - 2 * t);
        depth = Math.max(depth, 0.40 * smoothT);
      }

      // Subtle inner rim lip near perimeter
      const edgeProx = Math.max(0, Math.min(1, (Math.abs(x) / halfW + Math.abs(z) / halfD) * 0.5));
      const lipBoost = edgeProx > 0.88 ? 0.015 : 0;

      return -depth + lipBoost;
    },
  });

  const baseDeck = new THREE.Mesh(baseDeckGeom, materials.innerPlastic);
  baseDeck.name = 'CaseBase_InnerDeck';
  baseDeck.receiveShadow = true;
  baseGroup.add(baseDeck);

  // Inner deep stem tubes + gold charging pogo pins
  baseGroup.add(buildStemWellAndPins('Left', CASE_DIMS.leftStemX, materials));
  baseGroup.add(buildStemWellAndPins('Right', CASE_DIMS.rightStemX, materials));

  // Front LED status indicator light (centered on front face, just below parting line)
  const ledBezelGeom = new THREE.CylinderGeometry(0.056, 0.056, 0.02, 24);
  ledBezelGeom.rotateX(Math.PI * 0.5);
  const ledBezel = new THREE.Mesh(ledBezelGeom, materials.dielectricRing);
  ledBezel.position.set(0, -0.48, halfD - 0.004);
  baseGroup.add(ledBezel);

  const ledDotGeom = new THREE.CylinderGeometry(0.044, 0.044, 0.024, 24);
  ledDotGeom.rotateX(Math.PI * 0.5);
  const ledDot = new THREE.Mesh(ledDotGeom, materials.indicatorLed);
  ledDot.name = 'StatusIndicatorLED';
  ledDot.position.set(0, -0.48, halfD - 0.001);
  baseGroup.add(ledDot);

  // Rear metallic hinge assembly (centered on back face along y = 0 parting line)
  const hingeGroup = new THREE.Group();
  hingeGroup.name = 'CaseHinge';
  hingeGroup.position.set(0, 0, hingeZ + 0.03);

  const hingeShape = createStadiumShape(2.05, 0.34, 0.14);
  const hingeGeom = new THREE.ExtrudeGeometry(hingeShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.022,
    bevelSegments: 4,
    curveSegments: 24,
  });
  // Center extrusion in Z and face backward (-Z)
  hingeGeom.translate(0, 0, -0.08);
  const hingePlate = new THREE.Mesh(hingeGeom, materials.brushedMetal);
  hingePlate.name = 'HingePlate';
  hingePlate.castShadow = true;
  hingePlate.receiveShadow = true;
  hingeGroup.add(hingePlate);

  // Subtle dark hinge seam groove across the middle of the hinge plate
  const seamBarGeom = new THREE.BoxGeometry(2.02, 0.018, 0.11);
  const seamBar = new THREE.Mesh(seamBarGeom, materials.darkRecess);
  seamBar.position.z = -0.048;
  hingeGroup.add(seamBar);

  // Brushed cylindrical hinge knuckle barrel
  const barrelGeom = new THREE.CylinderGeometry(0.068, 0.068, 1.72, 24);
  barrelGeom.rotateZ(Math.PI * 0.5);
  const barrelMesh = new THREE.Mesh(barrelGeom, materials.brushedMetal);
  barrelMesh.position.z = -0.02;
  hingeGroup.add(barrelMesh);

  baseGroup.add(hingeGroup);

  // Side metallic lanyard / acoustic chime detail (as shown on the right side of reference image)
  const sideAccentGroup = new THREE.Group();
  sideAccentGroup.name = 'SideLanyardAccent';
  sideAccentGroup.position.set(halfW - 0.01, -1.02, 0);
  sideAccentGroup.rotation.y = Math.PI * 0.5;

  const sidePlateShape = createStadiumShape(0.24, 0.56, 0.12);
  const sidePlateGeom = new THREE.ExtrudeGeometry(sidePlateShape, {
    depth: 0.035,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 3,
    curveSegments: 20,
  });
  const sidePlate = new THREE.Mesh(sidePlateGeom, materials.brushedMetal);
  sideAccentGroup.add(sidePlate);

  // Two recessed dark circular holes inside the side metallic accent
  for (let i = -1; i <= 1; i += 2) {
    const holeGeom = new THREE.CylinderGeometry(0.048, 0.048, 0.04, 20);
    holeGeom.rotateX(Math.PI * 0.5);
    const holeMesh = new THREE.Mesh(holeGeom, materials.darkRecess);
    holeMesh.position.set(0, i * 0.12, 0.028);
    sideAccentGroup.add(holeMesh);
  }
  baseGroup.add(sideAccentGroup);

  // USB-C charging port underneath the case
  baseGroup.add(buildUsbCPort(materials));

  root.add(baseGroup);

  // ===========================================================================
  // 2. CASE LID (Pivoted at Rear Hinge Axis)
  // ===========================================================================
  const lidPivot = new THREE.Group();
  lidPivot.name = 'CaseLid_Pivot';
  // Pivot right at the rear hinge line
  lidPivot.position.set(0, 0, hingeZ);

  // Offset lid meshes back by -hingeZ so in closed pose (rotation.x = 0) they align with base
  const lidContent = new THREE.Group();
  lidContent.name = 'CaseLid';
  lidContent.position.set(0, 0, -hingeZ);

  const lidRings = createLidShellRings();
  const lidShellGeom = buildLoftedPebbleShell(lidRings, 128, {
    capBottomY: null,
    capTopY: lidTopY,
  });
  const lidShell = new THREE.Mesh(lidShellGeom, materials.mattePlastic);
  lidShell.name = 'CaseLid_Shell';
  lidShell.castShadow = true;
  lidShell.receiveShadow = true;
  lidContent.add(lidShell);

  // Sculpted interior liner of the lid with two deep concave domed pockets (matching reference image!)
  const lidLinerGeom = buildSculptedRoundedDeck({
    halfW: halfW - 0.025,
    halfD: halfD - 0.025,
    radius: cornerR - 0.025,
    radialSegments: 128,
    ringSegments: 52,
    baseY: 0.0,
    flipWinding: true,
    heightFn: (x, z) => {
      // Two smooth rounded concave pockets for left and right earbud bulbs
      const dLeft = sdRotatedEllipse(x, z, -1.34, 0.04, 0.92, 0.72, -0.05);
      const dRight = sdRotatedEllipse(x, z, 1.34, 0.04, 0.92, 0.72, 0.05);
      const dMin = Math.min(dLeft, dRight);

      let domeH = 0;
      if (dMin < 0.08) {
        // Smooth dome curving up inside the lid to +1.36 cm
        const u = Math.max(0, Math.min(1, (0.08 - dMin) / 0.85));
        // Circular/ellipsoidal dome cross-section
        domeH = 1.36 * Math.sqrt(Math.max(0, 1 - (1 - u) * (1 - u)));
      }
      return domeH;
    },
  });
  const lidLiner = new THREE.Mesh(lidLinerGeom, materials.innerPlastic);
  lidLiner.name = 'CaseLid_InnerPockets';
  lidLiner.receiveShadow = true;
  lidContent.add(lidLiner);

  // Subtle front magnetic latch lip bar on inner front rim of lid
  const latchGeom = new THREE.BoxGeometry(0.95, 0.025, 0.04);
  const latchMesh = new THREE.Mesh(latchGeom, materials.brushedMetal);
  latchMesh.position.set(0, 0.012, halfD - 0.08);
  lidContent.add(latchMesh);

  lidPivot.add(lidContent);
  root.add(lidPivot);

  return {
    root,
    baseGroup,
    lidPivot,
    ledDot,
  };
}
