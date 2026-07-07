import { defineConfig } from '@playwright/test'

// Suíte E2E do build GENÉRICO (manual). Roda contra .output/chrome-mv3 já
// compilado em modo manual (ver script test:e2e:manual). Usa asserções
// funcionais (sem pixel-snapshot) pra ser robusta em qualquer máquina/CI.
export default defineConfig({
  testDir: './tests/e2e-manual',
  timeout: 45_000,
  // 1 retry local (2 em CI): manual-reminders depende de timing de alarme de
  // background que o headless estrangula mais, ficando ocasionalmente flaky.
  retries: process.env.CI ? 2 : 1,
  reporter: [['list']],
  use: { trace: 'on-first-retry' },
  projects: [
    {
      name: 'chrome-extension-manual',
      testMatch: '**/*.spec.ts',
      use: { browserName: 'chromium' },
    },
  ],
  outputDir: 'test-results-manual',
})
