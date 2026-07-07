/**
 * E2E (build GENÉRICO/manual) — fluxo real de bater ponto:
 * clicar "Bater Ponto" → salva em storage → detecta → UI atualiza →
 * acumula → banco de horas calcula no sidepanel.
 */
import { test, expect } from '@playwright/test'
import { launchExtension } from '../e2e/helpers/extension'
import type { BrowserContext } from '@playwright/test'
import path from 'path'
import os from 'os'
import fs from 'fs'

let ctx: BrowserContext
let popupUrl: string
let sidepanelUrl: string
let tmpDir: string
const today = new Date().toISOString().slice(0, 10)

const punchesToday = () =>
  ctx.serviceWorkers()[0].evaluate(async (d) => (await chrome.storage.local.get('manualPunches')).manualPunches?.[d] || [], today)

test.beforeAll(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ponto-e2e-manual-punch-'))
  const fx = await launchExtension(tmpDir)
  ctx = fx.context
  popupUrl = fx.popupUrl
  sidepanelUrl = fx.sidepanelUrl
  await ctx.serviceWorkers()[0].evaluate(async () => {
    await chrome.storage.local.clear()
    await chrome.storage.local.set({ userProfile: { onboardingCompleted: true, hasTimesheet: false } })
  })
})

test.afterAll(async () => {
  await ctx.close()
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

test('bater ponto salva o 1º batimento e a UI reflete', async () => {
  const page = await ctx.newPage()
  await page.goto(popupUrl)
  const entrada = page.locator('.punch-card', { hasText: 'ENTRADA' })
  await expect(entrada).toContainText('--')

  await page.locator('button', { hasText: 'Bater Ponto' }).click()

  await expect.poll(async () => (await punchesToday()).length, { timeout: 8000 }).toBe(1)
  // card ENTRADA passa a mostrar HH:MM (re-detect vem em 2s/6s/15s)
  await expect(entrada).toContainText(/\d\d\s*:\s*\d\d/, { timeout: 18000 })
  await page.close()
})

test('acumula 2º batimento e o banco de horas calcula no sidepanel', async () => {
  // adiciona um 2º batimento em minuto distinto (determinístico)
  await ctx.serviceWorkers()[0].evaluate(async (d) => {
    const data = await chrome.storage.local.get('manualPunches')
    const p = data.manualPunches || {}
    p[d] = [...new Set([...(p[d] || []), '18:30'])].sort()
    await chrome.storage.local.set({ manualPunches: p, punchSuccessTs: Date.now() })
  }, today)
  expect((await punchesToday()).length).toBe(2)

  const side = await ctx.newPage()
  await side.goto(sidepanelUrl)
  await side.waitForTimeout(2500)
  const text = (await side.locator('body').innerText())
  // os dois batimentos aparecem no histórico + saldo do período calculado
  expect(text).toMatch(/18\s*:\s*30/)
  expect(text).toMatch(/SALDO/i)
  expect(text).toMatch(/\d+h\d\d/) // trabalhado/saldo formatado
  await side.close()
})
