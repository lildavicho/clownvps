#!/usr/bin/env bash
set -euo pipefail

echo "Building ClownVPS Desktop Installer (Electron)..."

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "Installing dependencies..."
pnpm install

echo "Building app..."
pnpm run dist

echo "Done."
echo "Output folder: $ROOT_DIR/release"

