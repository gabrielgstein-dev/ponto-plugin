/**
 * E2E (build GENÉRICO/manual) — onboarding no fluxo manual.
 * Overlay bloqueia até responder; no genérico, timesheet está desligado, então
 * a UI foca só no ponto ("Histórico", sem "& Timesheet").
 */
import { test, expect } from '@playwright/test'
import { launchExtension } from '../e2e/helpers/extension'
import type { BrowserContext } from '@playwright/test'
import path from 'path'
import os from 'os'
import fs from 'fs'

let ctx: BrowserContext
let popupUrl: string
let tmpDir: string

test.beforeAll(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ponto-e2e-manual-onb-'))
  const fx = await launchExtension(tmpDir)
  ctx = fx.context
  popupUrl = fx.popupUrl
})

test.afterAll(async () => {
  await ctx.close()
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

test.beforeEach(async () => {
  // Estado "recém instalado": sem userProfile → onboarding dispara.
  await ctx.serviceWorkers()[0].evaluate(async () => { await chrome.storage.local.clear() })
})

test('recém instalado → overlay de onboarding bloqueia o popup', async () => {
  const page = await ctx.newPage()
  await page.goto(popupUrl)
  await expect(page.locator('.onboarding-overlay')).toBeVisible()
  await expect(page.locator('.onboarding-question')).toHaveText('Você preenche timesheet?')
  await expect(page.locator('.onboarding-option')).toHaveCount(2)
  await page.close()
})

test('responder conclui o onboarding e libera o popup manual (só Histórico)', async () => {
  const page = await ctx.newPage()
  await page.goto(popupUrl)
  await expect(page.locator('.onboarding-overlay')).toBeVisible()

  await page.locator('.onboarding-option', { hasText: 'Não preencho' }).click()

  await expect(page.locator('.onboarding-overlay')).toHaveCount(0)
  // no genérico, sem aba Timesheet
  await expect(page.locator('.hour-bank-label')).toHaveText(/Hist[óo]rico$/i)
  const body = await page.locator('body').innerText()
  expect(body).not.toMatch(/TIMESHEET/i)
  expect(body).not.toMatch(/Conecte-se ao|Desconectado/i)

  // persistiu no storage
  const profile = await ctx.serviceWorkers()[0].evaluate(async () => (await chrome.storage.local.get('userProfile')).userProfile)
  expect(profile.onboardingCompleted).toBe(true)
  await page.close()
})
