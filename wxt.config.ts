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

function injectThemeCSS() {
  const themeCSSPath = resolve(__dirname, 'lib/presentation/theme.css');
  let themeCSS = readFileSync(themeCSSPath, 'utf-8');
  const cssVars = generateCSSVariables();
  themeCSS = themeCSS.replace('/* CSS variables will be injected here by the build process */', cssVars);
  writeFileSync(themeCSSPath, themeCSS);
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
