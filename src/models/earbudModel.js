import * as THREE from 'three';

/**
 * Builds an ergonomic, matte in-ear wireless earbud (left or right)
 * with sculpted acoustic bulb, angled tapered stem, dual metallic charging contacts,
 * outer acoustic vent grille, inner fine speaker grille mesh, and soft silicone ear tip.
 *
 * Local coordinate convention (docked pose):
 * - Origin (0, 0, 0) is near the stem-to-bulb junction at the case parting line height.
 * - Stem extends straight down along -Y to y = -1.92.
 * - Bulb & ear tip extend inward along +X * dir (dir = +1 for left, -1 for right)
 *   and slightly forward (+Z).
 */
export function buildEarbud(side, materials) {
  const isLeft = side === 'left';
  const dir = isLeft ? 1 : -1;

  const group = new THREE.Group();
  group.name = isLeft ? 'LeftEarbud' : 'RightEarbud';

  // ---------------------------------------------------------------------------
  // 1. Sculpted Organic Acoustic Bulb
  // ---------------------------------------------------------------------------
  const bulbGeom = new THREE.SphereGeometry(0.54, 64, 48);
  const pos = bulbGeom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Normalize coordinates relative to sphere radius
    const nx = x / 0.54;
    const ny = y / 0.54;
    const nz = z / 0.54;

    // Slight egg-shaped elongation inward (+X * dir) and ergonomic taper
    const inwardness = nx * dir; // +1 toward ear canal, -1 outer face
    x *= 1.08;
    y *= 1.02;
    z *= 0.88;

    // Taper smoothly toward the nozzle side (inward)
    if (inwardness > 0) {
      const t = inwardness;
      y *= 1 - 0.14 * t * t;
      z *= 1 - 0.12 * t * t;
      x += dir * 0.06 * t;
    } else {
      // Gently fuller rounded outer shell
      const t = -inwardness;
      z *= 1 - 0.06 * t * t;
    }

    // Gentle flattening on the lower-outer side where it blends into the stem
    if (ny < -0.2) {
      const stemPull = Math.max(0, -ny - 0.2) * (1 - Math.abs(nz) * 0.4);
      x -= dir * 0.07 * stemPull;
    }

    pos.setXYZ(i, x, y, z);
  }
  bulbGeom.computeVertexNormals();

  const bulbMesh = new THREE.Mesh(bulbGeom, materials.mattePlastic);
  bulbMesh.name = `${group.name}_Bulb`;
  bulbMesh.position.set(dir * 0.10, 0.48, 0.02);
  bulbMesh.rotation.z = dir * -0.14;
  bulbMesh.castShadow = true;
  bulbMesh.receiveShadow = true;
  group.add(bulbMesh);

  // ---------------------------------------------------------------------------
  // 2. Tapered Stem with Smooth Fillet Neck
  // ---------------------------------------------------------------------------
  const stemProfile = [];
  const tipSteps = 10;
  const tipRadius = 0.185;
  // Rounded bottom dome
  for (let i = 0; i <= tipSteps; i++) {
    const a = (i / tipSteps) * (Math.PI * 0.5);
    const r = Math.sin(a) * tipRadius;
    const y = -1.92 + (1 - Math.cos(a)) * 0.10;
    stemProfile.push(new THREE.Vector2(r, y));
  }
  // Straight/gently tapering stem shaft up to fillet neck
  stemProfile.push(new THREE.Vector2(0.192, -1.65));
  stemProfile.push(new THREE.Vector2(0.205, -1.05));
  stemProfile.push(new THREE.Vector2(0.222, -0.35));
  // Smooth bell flare blending into the acoustic bulb
  stemProfile.push(new THREE.Vector2(0.245, -0.10));
  stemProfile.push(new THREE.Vector2(0.295, 0.08));
  stemProfile.push(new THREE.Vector2(0.365, 0.24));
  stemProfile.push(new THREE.Vector2(0.385, 0.34));

  const stemGeom = new THREE.LatheGeometry(stemProfile, 48);
  // Add subtle ergonomic pinch-control flattening on the front-outer stem face
  const sPos = stemGeom.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    let x = sPos.getX(i);
    const y = sPos.getY(i);
    let z = sPos.getZ(i);

    // Slight oval cross-section + pinch flat between y = -1.35 and -0.45
    if (y > -1.45 && y < -0.30) {
      const band = Math.sin(((y + 1.45) / 1.15) * Math.PI);
      // Flatten front/outer diagonal slightly for touch control feel
      const outerSide = (x * -dir * 0.6 + z * 0.8);
      if (outerSide > 0.08) {
        const push = (outerSide - 0.08) * 0.28 * band;
        x -= -dir * 0.6 * push;
        z -= 0.8 * push;
      }
    }
    sPos.setXYZ(i, x, y, z);
  }
  stemGeom.computeVertexNormals();

  const stemMesh = new THREE.Mesh(stemGeom, materials.mattePlastic);
  stemMesh.name = `${group.name}_Stem`;
  stemMesh.castShadow = true;
  stemMesh.receiveShadow = true;
  group.add(stemMesh);

  // ---------------------------------------------------------------------------
  // 3. Dual Metal Charging Contacts at Stem Base
  // ---------------------------------------------------------------------------
  // Two split curved metallic contact arcs separated by a dielectric seam, plus bottom contact cap
  const contactGroup = new THREE.Group();
  contactGroup.name = `${group.name}_ChargingContacts`;

  for (let c = 0; c < 2; c++) {
    const startAngle = c === 0 ? 0.16 : Math.PI + 0.16;
    const arcLen = Math.PI - 0.32;
    const arcGeom = new THREE.CylinderGeometry(0.193, 0.186, 0.11, 28, 1, true, startAngle, arcLen);
    const arcMatMesh = new THREE.Mesh(arcGeom, materials.chargingContact);
    arcMatMesh.position.y = -1.75;
    contactGroup.add(arcMatMesh);
  }

  // Thin metallic collar ring and bottom contact button
  const collarRingGeom = new THREE.TorusGeometry(0.184, 0.013, 12, 40);
  collarRingGeom.rotateX(Math.PI * 0.5);
  const collarRing = new THREE.Mesh(collarRingGeom, materials.chargingContact);
  collarRing.position.y = -1.81;
  contactGroup.add(collarRing);

  const bottomPadGeom = new THREE.SphereGeometry(0.12, 24, 16, 0, Math.PI * 2, Math.PI * 0.68, Math.PI * 0.32);
  bottomPadGeom.scale(1.15, 0.9, 1.15);
  bottomPadGeom.computeVertexNormals();
  const bottomPad = new THREE.Mesh(bottomPadGeom, materials.chargingContact);
  bottomPad.position.y = -1.80;
  contactGroup.add(bottomPad);

  group.add(contactGroup);

  // ---------------------------------------------------------------------------
  // 4. Outer Acoustic Vent & Fine Speaker Grille
  // ---------------------------------------------------------------------------
  const ventGroup = new THREE.Group();
  ventGroup.name = `${group.name}_OuterVent`;

  const ventRimGeom = new THREE.CapsuleGeometry(0.068, 0.15, 8, 16);
  ventRimGeom.scale(1, 1, 0.28);
  ventRimGeom.computeVertexNormals();
  const ventRim = new THREE.Mesh(ventRimGeom, materials.darkRecess);
  ventGroup.add(ventRim);

  const ventMeshGeom = new THREE.CapsuleGeometry(0.056, 0.135, 8, 16);
  ventMeshGeom.scale(1, 1, 0.30);
  ventMeshGeom.computeVertexNormals();
  const ventMesh = new THREE.Mesh(ventMeshGeom, materials.speakerGrille);
  ventMesh.position.z = 0.008;
  ventGroup.add(ventMesh);

  // Position on upper-outer face of bulb
  ventGroup.position.set(dir * -0.34, 0.62, -0.18);
  ventGroup.rotation.set(-0.28, dir * -1.18, dir * 0.25);
  group.add(ventGroup);

  // Secondary inner-ear optical/skin sensor window (subtle dark pill on inner bulb)
  const sensorGeom = new THREE.CircleGeometry(0.075, 24);
  const sensorMesh = new THREE.Mesh(sensorGeom, materials.darkRecess);
  sensorMesh.position.set(dir * 0.26, 0.30, -0.39);
  sensorMesh.rotation.y = Math.PI + dir * -0.45;
  sensorMesh.rotation.x = 0.22;
  group.add(sensorMesh);

  // ---------------------------------------------------------------------------
  // 5. Angled Sound Nozzle, Fine Inner Speaker Grille & Soft Silicone Ear Tip
  // ---------------------------------------------------------------------------
  const nozzleAssembly = new THREE.Group();
  nozzleAssembly.name = `${group.name}_NozzleAndTip`;

  // Position on the inward/front side of the bulb, pointing inward (+X * dir) and slightly forward (+Z)
  nozzleAssembly.position.set(dir * 0.44, 0.38, 0.14);
  // Rotate so local +Y of the assembly points along the sound bore direction (inward + slightly forward/down)
  nozzleAssembly.rotation.order = 'ZYX';
  nozzleAssembly.rotation.z = dir * -Math.PI * 0.43; // points mostly inward (+X*dir) & slightly downward
  nozzleAssembly.rotation.y = dir * -0.24;            // points slightly forward (+Z)

  // Hard plastic acoustic stem/nozzle
  const nozzleGeom = new THREE.CylinderGeometry(0.22, 0.27, 0.32, 36);
  nozzleGeom.scale(1, 1, 0.90);
  nozzleGeom.computeVertexNormals();
  const nozzleMesh = new THREE.Mesh(nozzleGeom, materials.mattePlastic);
  nozzleMesh.position.y = 0.10;
  nozzleAssembly.add(nozzleMesh);

  // Dark acoustic interior bore behind the grille
  const boreGeom = new THREE.CylinderGeometry(0.175, 0.16, 0.18, 32);
  boreGeom.scale(1, 1, 0.90);
  boreGeom.computeVertexNormals();
  const boreMesh = new THREE.Mesh(boreGeom, materials.darkRecess);
  boreMesh.position.y = 0.22;
  nozzleAssembly.add(boreMesh);

  // Fine perforated speaker grille disc inside the nozzle mouth
  const grilleDiscGeom = new THREE.CylinderGeometry(0.172, 0.172, 0.02, 36);
  grilleDiscGeom.scale(1, 1, 0.90);
  grilleDiscGeom.computeVertexNormals();
  const grilleDisc = new THREE.Mesh(grilleDiscGeom, materials.speakerGrille);
  grilleDisc.name = `${group.name}_SpeakerGrille`;
  grilleDisc.position.y = 0.295;
  nozzleAssembly.add(grilleDisc);

  // Thin dark retaining ring around speaker grille
  const grilleRimGeom = new THREE.TorusGeometry(0.176, 0.016, 12, 36);
  grilleRimGeom.rotateX(Math.PI * 0.5);
  grilleRimGeom.scale(1, 1, 0.90);
  grilleRimGeom.computeVertexNormals();
  const grilleRim = new THREE.Mesh(grilleRimGeom, materials.darkRecess);
  grilleRim.position.y = 0.30;
  nozzleAssembly.add(grilleRim);

  // Soft-touch silicone ear tip umbrella (Lathe profile wrapping back over the nozzle)
  const tipProfile = [
    // Inner wall gripping nozzle
    new THREE.Vector2(0.182, 0.10),
    new THREE.Vector2(0.182, 0.28),
    // Soft rounded mouth lip around speaker grille
    new THREE.Vector2(0.195, 0.345),
    new THREE.Vector2(0.235, 0.365),
    new THREE.Vector2(0.295, 0.352),
    // Smooth convex outer silicone dome flaring backward
    new THREE.Vector2(0.365, 0.305),
    new THREE.Vector2(0.425, 0.220),
    new THREE.Vector2(0.458, 0.115),
    new THREE.Vector2(0.466, 0.020),
    // Rolled bottom edge of silicone skirt
    new THREE.Vector2(0.452, -0.025),
    new THREE.Vector2(0.428, -0.015),
    // Inner underside of umbrella skirt
    new THREE.Vector2(0.415, 0.060),
    new THREE.Vector2(0.365, 0.165),
    new THREE.Vector2(0.285, 0.245),
    new THREE.Vector2(0.235, 0.220),
    new THREE.Vector2(0.220, 0.100),
  ];
  const earTipGeom = new THREE.LatheGeometry(tipProfile, 56);
  // Subtle ergonomic oval profile
  earTipGeom.scale(1, 1, 0.91);
  earTipGeom.computeVertexNormals();

  const earTipMesh = new THREE.Mesh(earTipGeom, materials.siliconeTip);
  earTipMesh.name = `${group.name}_SiliconeTip`;
  earTipMesh.castShadow = true;
  earTipMesh.receiveShadow = true;
  nozzleAssembly.add(earTipMesh);

  group.add(nozzleAssembly);

  return group;
}
