/**
 * E2E (build GENÉRICO/manual) — Configurações e tema.
 * No genérico (sem integração Senior) o campo "Dia Fechamento" APARECE — é o
 * inverso do build meta, onde fica oculto. Tema é compartilhado.
 */
import { test, expect } from '@playwright/test'
import { launchExtension } from '../e2e/helpers/extension'
import type { BrowserContext } from '@playwright/test'
import path from 'path'
import os from 'os'
import fs from 'fs'

let ctx: BrowserContext
let popupUrl: string
let settingsUrl: string
let tmpDir: string
const THEME_KEY = 'senior-ponto-theme-mode'

test.beforeAll(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ponto-e2e-manual-set-'))
  const fx = await launchExtension(tmpDir)
  ctx = fx.context
  popupUrl = fx.popupUrl
  settingsUrl = fx.settingsUrl
  await ctx.serviceWorkers()[0].evaluate(async () => {
    await chrome.storage.local.set({ userProfile: { onboardingCompleted: true, hasTimesheet: false } })
  })
})

test.afterAll(async () => {
  await ctx.close()
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

test('Configurações mostra "Dia Fechamento" (exclusivo do genérico) + campos base', async () => {
  const page = await ctx.newPage()
  await page.goto(settingsUrl)
  await page.waitForLoadState('domcontentloaded')
  await expect(page.locator('text=Dia Fechamento')).toBeVisible()
  await expect(page.locator('text=Jornada (horas)')).toBeVisible()
  await expect(page.locator('text=Só dias úteis (seg-sex)')).toBeVisible()
  await page.close()
})

test('alterar "Dia Fechamento" persiste em pontoSettings', async () => {
  const page = await ctx.newPage()
  await page.goto(settingsUrl)
  await page.waitForLoadState('domcontentloaded')
  const row = page.locator('.setting-row', { hasText: 'Dia Fechamento' })
  const input = row.locator('input')
  await input.fill('15')
  await input.blur()
  await page.waitForTimeout(400)
  const settings = await ctx.serviceWorkers()[0].evaluate(async () => (await chrome.storage.local.get('pontoSettings')).pontoSettings)
  expect(settings?.closingDay).toBe(15)
  await page.close()
})

test('toggle de tema alterna o modo dark e persiste', async () => {
  const page = await ctx.newPage()
  await page.goto(popupUrl)
  const toggle = page.locator('button.theme-toggle').first()
  await expect(toggle).toBeVisible()

  const before = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  await toggle.click()
  await page.waitForFunction((prev) => document.documentElement.classList.contains('dark') !== prev, before, { timeout: 4000 })
  const after = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  expect(after).toBe(!before)

  const stored = await ctx.serviceWorkers()[0].evaluate(async (k) => (await chrome.storage.local.get(k))[k], THEME_KEY)
  expect(stored).toBeTruthy()
  await page.close()
})
