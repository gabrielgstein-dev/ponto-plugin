#!/usr/bin/env node
/**
 * Aplica um preset de build (presets/<nome>.json) escrevendo-o em
 * lib/domain/build-flags.json — a fonte que build-flags.ts lê.
 *
 * Substitui a mutação in-place via `node -e` inline nos scripts do package.json:
 * agora cada alvo de build é DECLARATIVO (um arquivo por preset) e
 * DETERMINÍSTICO (o set de flags é completo, não herda estado anterior).
 *
 * Uso: node scripts/apply-preset.mjs <insi|punchy>
 */
import { readFileSync, writeFileSync, existsSync, copyFileSync, readdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TARGET = resolve(ROOT, 'lib/domain/build-flags.json');

// Contrato: toda flag que build-flags.ts consome. Um preset precisa definir
// TODAS (determinismo) e nenhuma a mais (evita flag morta silenciosa).
const REQUIRED_KEYS = [
  'DEBUG',
  'ACTIVE_COMPANY',
  'APP_NAME',
  'ENABLE_SENIOR_INTEGRATION',
  'ENABLE_SENIOR_PUNCH_BUTTON',
  'ENABLE_MANUAL_PUNCH',
  'ENABLE_WIDGET',
  'ENABLE_YESTERDAY',
  'ENABLE_NOTIFICATIONS',
  'ENABLE_META_TIMESHEET',
  'ENABLE_ACHIEVEMENTS',
  'ENABLE_NETLOG_CAPTURE',
  'ENABLE_SILENT_REFRESH',
  'THEME',
];

const name = process.argv[2];
if (!name) {
  console.error('❌ uso: node scripts/apply-preset.mjs <nome-do-preset>');
  process.exit(1);
}

const presetPath = resolve(ROOT, 'presets', `${name}.json`);
if (!existsSync(presetPath)) {
  console.error(`❌ preset não encontrado: presets/${name}.json`);
  process.exit(1);
}

const preset = JSON.parse(readFileSync(presetPath, 'utf8'));
const keys = Object.keys(preset);
const missing = REQUIRED_KEYS.filter((k) => !(k in preset));
const extra = keys.filter((k) => !REQUIRED_KEYS.includes(k));
if (missing.length) {
  console.error(`❌ preset '${name}' faltando flags: ${missing.join(', ')}`);
  process.exit(1);
}
if (extra.length) {
  console.error(`❌ preset '${name}' com flags desconhecidas: ${extra.join(', ')}`);
  process.exit(1);
}

writeFileSync(TARGET, JSON.stringify(preset, null, 2) + '\n');

// Ícones da marca: se houver presets/<name>.icons/, copia para public/icons/
// (todas as refs — manifest e notificações no runtime — usam public/icons).
const iconsDir = resolve(ROOT, 'presets', `${name}.icons`);
if (existsSync(iconsDir)) {
  const dest = resolve(ROOT, 'public/icons');
  for (const f of readdirSync(iconsDir)) {
    if (f.endsWith('.png')) copyFileSync(resolve(iconsDir, f), resolve(dest, f));
  }
  console.log(`   ↳ ícones aplicados de presets/${name}.icons/`);
}

console.log(`✅ preset aplicado: ${name} (APP_NAME="${preset.APP_NAME}", ACTIVE_COMPANY=${preset.ACTIVE_COMPANY})`);
