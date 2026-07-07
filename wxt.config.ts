import { resolve } from 'path';
import { defineConfig } from 'wxt';
import { ACTIVE_COMPANY, APP_NAME, ENABLE_NOTIFICATIONS } from './lib/domain/build-flags';
import { activeManifest } from './lib/infrastructure/company-manifest';
import { generateCSSVariables } from './lib/domain/theme-utils';
import { readFileSync, writeFileSync } from 'fs';

const basePermissions: string[] = ['storage', 'alarms', 'sidePanel'];
const notifPermissions: string[] = ['notifications'];

// host_permissions e permissions de host vêm da empresa ativa (declaradas em
// lib/infrastructure/<company>/manifest.ts). Base + notificações continuam
// global/por flag.
const permissions = Array.from(new Set([
  ...basePermissions,
  ...activeManifest.permissions,
  ...(ENABLE_NOTIFICATIONS ? notifPermissions : []),
]));

const hostPermissions = activeManifest.hostPermissions;

// Injeta as vars do THEME ativo ENTRE os marcadores THEME:START/END do
// theme.css. Idempotente (dá pra reinjetar a cada build, ao contrário do
// placeholder one-shot antigo que era consumido e travava o tema em insi).
function injectThemeCSS() {
  const themeCSSPath = resolve(__dirname, 'lib/presentation/theme.css');
  const themeCSS = readFileSync(themeCSSPath, 'utf-8');
  const cssVars = generateCSSVariables();
  const marker = /(\/\* THEME:START \*\/)[\s\S]*?(\/\* THEME:END \*\/)/;
  if (!marker.test(themeCSS)) {
    throw new Error('[theme] marcadores THEME:START/END não encontrados em theme.css');
  }
  writeFileSync(themeCSSPath, themeCSS.replace(marker, `$1\n  ${cssVars}\n  $2`));
}

injectThemeCSS();

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: `${APP_NAME}`,
    description: 'Controle de ponto eletrônico. Calcula horários de almoço, volta e saída. Visualize banco de horas e receba notificações.',
    permissions,
    host_permissions: hostPermissions,
    icons: {
      16: '/icons/icon16.png',
      32: '/icons/icon32.png',
      48: '/icons/icon48.png',
      128: '/icons/icon128.png',
    },
  },
  vite: () => ({
    resolve: {
      alias: {
        '#company': resolve(__dirname, `lib/infrastructure/${ACTIVE_COMPANY}`),
      },
    },
  }),
});
