#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
BACKUP_DIR="$REPO_ROOT/memory_backups"
TIMESTAMP="$(date +%Y-%m-%d_%H-%M)"

mkdir -p "$BACKUP_DIR"
cp "$REPO_ROOT/MEMORY.md" "$BACKUP_DIR/MEMORY_${TIMESTAMP}.md"
echo "Backup creado: $BACKUP_DIR/MEMORY_${TIMESTAMP}.md"
