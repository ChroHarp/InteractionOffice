'use strict';
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const pkgDir = path.join(root, 'node_modules', '@shapeshift-labs', 'ink-studio');
const outDir = path.join(root, 'vendor', 'ink-studio');

if (!fs.existsSync(pkgDir)) {
  console.error('Missing @shapeshift-labs/ink-studio in node_modules. Run npm install first.');
  process.exit(1);
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

function copyFile(relSrc, relDst = relSrc) {
  const src = path.join(pkgDir, relSrc);
  const dst = path.join(outDir, relDst);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}

function copyDirRecursive(relDir, excludeDirs = new Set()) {
  const absDir = path.join(pkgDir, relDir);
  if (!fs.existsSync(absDir)) return;
  for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
    const relChild = path.join(relDir, entry.name);
    if (entry.isDirectory()) {
      if (!excludeDirs.has(entry.name)) {
        copyDirRecursive(relChild);
      }
    } else if (entry.isFile()) {
      copyFile(relChild);
    }
  }
}

// Lightweight bake bundle provides PixelLook, KIT, CameraLens, etc. (~3.1 MB vs 14.8 MB full browser bundle)
copyFile('dist/ink-studio.bake.js', 'ink-studio.bake.js');
copyFile('webgl.mjs');
copyFile('webgpu.mjs');
copyFile('show-control.mjs');

// Copy everything under src/ except src/kit (already bundled in ink-studio.bake.js)
copyDirRecursive('src', new Set(['kit']));

console.log('Synced @shapeshift-labs/ink-studio vendor assets to vendor/ink-studio/');
