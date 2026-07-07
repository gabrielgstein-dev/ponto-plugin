/**
 * Helper para carregar a extensão no Playwright.
 *
 * Pré-requisito: extensão compilada em .output/chrome-mv3
 * Execute `pnpm build:insi` antes dos testes E2E.
 */
import { chromium, type BrowserContext, type Page } from '@playwright/test'
import path from 'path'
import fs from 'fs'

export const EXTENSION_PATH = path.resolve(__dirname, '../../../.output/chrome-mv3')

export interface ExtensionFixture {
  context: BrowserContext
  extensionId: string
  popupUrl: string
  sidepanelUrl: string
  settingsUrl: string
}

export async function launchExtension(profileDir = ''): Promise<ExtensionFixture> {
  if (!fs.existsSync(EXTENSION_PATH)) {
    throw new Error(
      `Extensão não compilada. Execute 'pnpm build:insi' antes dos testes E2E.\n` +
        `Esperado em: ${EXTENSION_PATH}`,
    )
  }

  // PW_HEADLESS=new usa o novo headless do Chromium (sem janela visível, mas
  // ainda registra o service worker MV3). O default segue headed pra não mudar
  // o rendering dos snapshots visuais da suíte meta (gerados headed).
  const headlessNew = process.env.PW_HEADLESS === 'new'
  const context = await chromium.launchPersistentContext(profileDir, {
    headless: false,
    args: [
      ...(headlessNew ? ['--headless=new'] : []),
      `--disable-extensions-except=${EXTENSION_PATH}`,
      `--load-extension=${EXTENSION_PATH}`,
      '--no-sandbox',
      '--disable-setuid-sandbox',
    ],
  })

  // Aguarda service worker registrar
  const sw =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent('serviceworker', { timeout: 15_000 }).catch(() => null))

  if (!sw) throw new Error('Service worker não registrou em 15s')

  const extensionId = new URL(sw.url()).hostname

  return {
    context,
    extensionId,
    popupUrl: `chrome-extension://${extensionId}/popup.html`,
    sidepanelUrl: `chrome-extension://${extensionId}/sidepanel.html`,
    settingsUrl: `chrome-extension://${extensionId}/settings.html`,
  }
}

/**
 * Marca o onboarding como completo no storage da extensão.
 *
 * Specs que interagem com o popup (cliques) e não testam o onboarding em si
 * DEVEM chamar isso no beforeAll: sem userProfile, o OnboardingOverlay cobre
 * o popup e intercepta qualquer clique (timeout de 45s no locator.click).
 */
export async function completeOnboarding(context: BrowserContext): Promise<void> {
  const sw = context.serviceWorkers()[0]
  if (!sw) throw new Error('Service worker não disponível pra seedar onboarding')
  await sw.evaluate(async () => {
    await chrome.storage.local.set({
      userProfile: {
        hasTimesheet: true,
        onboardingCompleted: true,
        completedAt: new Date().toISOString(),
      },
    })
  })
}

/**
 * Cria uma página que intercepta chamadas às APIs Senior e Meta.
 * Útil para simular respostas sem depender de servidores reais.
 *
 * Sempre adiciona um catch-all que retorna HTML vazio para a URL principal
 * de navegação, garantindo que o `page.goto()` não falhe por DNS.
 */
export async function openPageWithApiMocks(
  context: BrowserContext,
  targetUrl: string,
  mocks: Array<{ url: string | RegExp; responseBody: unknown; status?: number }>,
): Promise<Page> {
  const page = await context.newPage()

  for (const mock of mocks) {
    await page.route(mock.url, route =>
      route.fulfill({
        status: mock.status ?? 200,
        contentType: 'application/json',
        body: JSON.stringify(mock.responseBody),
      }),
    )
  }

  // Catch-all para qualquer request restante (HTML, assets, APIs sem mock)
  // do mesmo origin do targetUrl. Retorna 200 com corpo vazio para evitar
  // falhas de DNS ou network ao subir páginas externas.
  const origin = new URL(targetUrl).origin
  await page.route(`${origin}/**`, route => {
    if (route.request().resourceType() === 'document') {
      return route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<!doctype html><html><body></body></html>',
      })
    }
    return route.fulfill({ status: 200, contentType: 'text/plain', body: '' })
  })

  await page.goto(targetUrl)
  return page
}

export const SENIOR_API_BASE =
  'https://platform.senior.com.br/t/senior.com.br/bridge/1.0/rest'
export const SENIOR_PLATFORM_URL = 'https://rh.senior.com.br'
export const META_PLATFORM_URL = 'https://plataforma.meta.com.br'
