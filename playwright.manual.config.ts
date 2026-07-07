import { defineConfig } from '@playwright/test'

// Suíte E2E do build GENÉRICO (manual). Roda contra .output/chrome-mv3 já
// compilado em modo manual (ver script test:e2e:manual). Usa asserções
// funcionais (sem pixel-snapshot) pra ser robusta em qualquer máquina/CI.
export default defineConfig({
  testDir: './tests/e2e-manual',
  timeout: 45_000,
  retries: process.env.CI ? 2 : 0,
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
