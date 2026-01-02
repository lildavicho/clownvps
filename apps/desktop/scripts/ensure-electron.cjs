/* eslint-disable no-console */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function log(message) {
  console.log(`[Electron] ${message}`);
}

function fail(message) {
  console.error(`[Electron] ${message}`);
  process.exit(1);
}

function getElectronPackageRoot() {
  const pkgPath = require.resolve('electron/package.json', { paths: [process.cwd()] });
  return path.dirname(pkgPath);
}

function main() {
  const electronRoot = getElectronPackageRoot();
  const markerPath = path.join(electronRoot, 'path.txt');

  if (fs.existsSync(markerPath)) {
    log('✅ Electron is installed');
    return;
  }

  const installScript = path.join(electronRoot, 'install.js');
  if (!fs.existsSync(installScript)) {
    fail(`❌ Could not find install script at ${installScript}`);
  }

  log('📦 Electron binary missing. Downloading...');
  const result = spawnSync(process.execPath, [installScript], {
    stdio: 'inherit',
    env: process.env,
  });

  if (result.status !== 0) {
    fail(`❌ Electron install failed (exit ${result.status ?? 'unknown'})`);
  }

  if (!fs.existsSync(markerPath)) {
    fail('❌ Electron install finished but `path.txt` is still missing');
  }

  log('✅ Electron installed successfully');
}

main();

