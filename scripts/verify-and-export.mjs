import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { createProductMaterials, COLOR_VARIANTS } from '../src/scene/materials.js';
import { buildChargingCase, CASE_DIMS } from '../src/models/chargingCaseModel.js';
import { buildEarbud } from '../src/models/earbudModel.js';

// Minimal FileReader polyfill for Three.js GLTFExporter binary mode in Node.js
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buf) => {
        this.result = buf;
        if (this.onloadend) this.onloadend({ target: this });
        if (this.onload) this.onload({ target: this });
      });
    }
  };
}

function checkGeometryIntegrity(root) {
  let meshCount = 0;
  let totalVertices = 0;
  let totalTriangles = 0;
  const issues = [];

  root.traverse((obj) => {
    if (!obj.isMesh) return;
    meshCount++;
    const geom = obj.geometry;
    const pos = geom.attributes.position;
    const norm = geom.attributes.normal;
    if (!pos) {
      issues.push(`Mesh ${obj.name} missing position attribute`);
      return;
    }
    totalVertices += pos.count;
    totalTriangles += geom.index ? geom.index.count / 3 : pos.count / 3;

    for (let i = 0; i < pos.count; i++) {
      if (
        Number.isNaN(pos.getX(i)) ||
        Number.isNaN(pos.getY(i)) ||
        Number.isNaN(pos.getZ(i))
      ) {
        issues.push(`NaN vertex in ${obj.name} at index ${i}`);
        break;
      }
      if (
        norm &&
        (Number.isNaN(norm.getX(i)) ||
          Number.isNaN(norm.getY(i)) ||
          Number.isNaN(norm.getZ(i)))
      ) {
        issues.push(`NaN normal in ${obj.name} at index ${i}`);
        break;
      }
    }
  });

  return { meshCount, totalVertices, totalTriangles, issues };
}

function verifyClearance(caseParts, leftEarbud, rightEarbud) {
  leftEarbud.position.set(CASE_DIMS.leftStemX, CASE_DIMS.dockedEarbudY, CASE_DIMS.stemZ);
  rightEarbud.position.set(CASE_DIMS.rightStemX, CASE_DIMS.dockedEarbudY, CASE_DIMS.stemZ);
  caseParts.lidPivot.rotation.x = 0; // closed

  caseParts.root.updateMatrixWorld(true);
  leftEarbud.updateMatrixWorld(true);
  rightEarbud.updateMatrixWorld(true);

  const caseBox = new THREE.Box3().setFromObject(caseParts.root);
  const leftBox = new THREE.Box3().setFromObject(leftEarbud);
  const rightBox = new THREE.Box3().setFromObject(rightEarbud);

  // Check earbuds fit inside case bounding envelope when docked and closed
  const fitsX = leftBox.min.x > caseBox.min.x && rightBox.max.x < caseBox.max.x;
  const fitsY =
    leftBox.min.y > caseBox.min.y + 0.5 &&
    leftBox.max.y < caseBox.max.y - 0.15 &&
    rightBox.min.y > caseBox.min.y + 0.5 &&
    rightBox.max.y < caseBox.max.y - 0.15;
  const fitsZ =
    leftBox.min.z > caseBox.min.z + 0.15 &&
    leftBox.max.z < caseBox.max.z - 0.15 &&
    rightBox.min.z > caseBox.min.z + 0.15 &&
    rightBox.max.z < caseBox.max.z - 0.15;

  // Check inner lid pocket clearance at earbud top Z/X coordinates
  const tempV = new THREE.Vector3();
  let maxEarbudY = -Infinity;
  let maxEarbudZ = -Infinity;
  let minEarbudZ = Infinity;

  for (const eb of [leftEarbud, rightEarbud]) {
    eb.traverse((obj) => {
      if (!obj.isMesh) return;
      const p = obj.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        tempV.fromBufferAttribute(p, i).applyMatrix4(obj.matrixWorld);
        if (tempV.y > maxEarbudY) maxEarbudY = tempV.y;
        if (tempV.z > maxEarbudZ) maxEarbudZ = tempV.z;
        if (tempV.z < minEarbudZ) minEarbudZ = tempV.z;
      }
    });
  }

  return {
    caseBox,
    leftBox,
    rightBox,
    fitsX,
    fitsY,
    fitsZ,
    maxEarbudY,
    minEarbudZ,
    maxEarbudZ,
  };
}

async function exportVariantGlb(variantId, outDir) {
  const { materials } = createProductMaterials(variantId);
  const caseParts = buildChargingCase(materials);
  const leftEarbud = buildEarbud('left', materials);
  const rightEarbud = buildEarbud('right', materials);

  // Export in open showcase pose (lid open, left docked, right slightly raised)
  caseParts.lidPivot.rotation.x = -1.82;
  leftEarbud.position.set(CASE_DIMS.leftStemX, CASE_DIMS.dockedEarbudY, CASE_DIMS.stemZ);
  rightEarbud.position.set(2.15, 2.28, 0.42);
  rightEarbud.rotation.set(0.08, 0.32, 0.14);

  const exportRoot = new THREE.Group();
  exportRoot.name = `AuraPods_${variantId}`;
  exportRoot.scale.setScalar(0.01); // 1 cm -> 0.01 m (standard glTF meter units)
  exportRoot.add(caseParts.root);
  exportRoot.add(leftEarbud);
  exportRoot.add(rightEarbud);
  exportRoot.updateMatrixWorld(true);

  const exporter = new GLTFExporter();
  const glbBuffer = await new Promise((resolve, reject) => {
    exporter.parse(
      exportRoot,
      (res) => resolve(res),
      (err) => reject(err),
      { binary: true }
    );
  });

  const outPath = path.join(outDir, `aurapods-${variantId}.glb`);
  fs.writeFileSync(outPath, Buffer.from(glbBuffer));
  return { outPath, bytes: glbBuffer.byteLength };
}

async function main() {
  const { materials } = createProductMaterials('white');
  const caseParts = buildChargingCase(materials);
  const leftEarbud = buildEarbud('left', materials);
  const rightEarbud = buildEarbud('right', materials);

  const root = new THREE.Group();
  root.add(caseParts.root, leftEarbud, rightEarbud);

  const integrity = checkGeometryIntegrity(root);
  console.log('Geometry integrity:', integrity);
  if (integrity.issues.length > 0) {
    console.error('Geometry issues found:', integrity.issues);
    process.exit(1);
  }

  const clearance = verifyClearance(caseParts, leftEarbud, rightEarbud);
  console.log('Docked clearance check:', {
    fitsX: clearance.fitsX,
    fitsY: clearance.fitsY,
    fitsZ: clearance.fitsZ,
    maxEarbudY: Number(clearance.maxEarbudY.toFixed(3)),
    minEarbudZ: Number(clearance.minEarbudZ.toFixed(3)),
    maxEarbudZ: Number(clearance.maxEarbudZ.toFixed(3)),
    caseMin: clearance.caseBox.min.toArray().map((n) => Number(n.toFixed(3))),
    caseMax: clearance.caseBox.max.toArray().map((n) => Number(n.toFixed(3))),
    leftMin: clearance.leftBox.min.toArray().map((n) => Number(n.toFixed(3))),
    leftMax: clearance.leftBox.max.toArray().map((n) => Number(n.toFixed(3))),
  });

  if (!clearance.fitsX || !clearance.fitsY || !clearance.fitsZ) {
    console.error('Clearance failure: earbuds protrude outside closed case bounds!');
    process.exit(1);
  }

  const outDir = path.resolve('public/models');
  fs.mkdirSync(outDir, { recursive: true });

  for (const variantId of Object.keys(COLOR_VARIANTS)) {
    const res = await exportVariantGlb(variantId, outDir);
    console.log(`Exported ${res.outPath} (${(res.bytes / 1024).toFixed(1)} KB)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
