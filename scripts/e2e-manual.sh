#!/usr/bin/env bash
# Roda a suíte E2E do build GENÉRICO (manual):
#   1. compila em modo manual (muta lib/domain/build-flags.json)
#   2. roda os specs de tests/e2e-manual em headless novo (sem janela)
#   3. restaura build-flags.json e recompila meta (deixa .output no estado meta)
# O status dos testes é preservado independentemente do passo de restauração.
set -u
cd "$(dirname "$0")/.."

# Só compila (sem zipar — build:manual agora gera o zip, desnecessário no teste).
node scripts/apply-preset.mjs punchy && pnpm exec wxt build

PW_HEADLESS=new pnpm exec playwright test --config=playwright.manual.config.ts
status=$?

echo "→ restaurando flags/tema/ícones (meta) e recompilando…"
git checkout lib/domain/build-flags.json lib/presentation/theme.css public/icons
pnpm build >/dev/null 2>&1 || true

exit $status
