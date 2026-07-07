/**
 * E2E (build GENÉRICO/manual) — onboarding.
 * O onboarding só pergunta "Você preenche timesheet?"; no genérico não há
 * timesheet, então NÃO deve aparecer overlay nenhum — o usuário cai direto no
 * popup de ponto.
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

test('recém instalado NÃO mostra onboarding de timesheet e cai direto no popup', async () => {
  // estado "recém instalado": sem userProfile
  await ctx.serviceWorkers()[0].evaluate(async () => { await chrome.storage.local.clear() })

  const page = await ctx.newPage()
  await page.goto(popupUrl)
  await page.waitForTimeout(800)

  // nenhum overlay bloqueando o popup
  await expect(page.locator('.onboarding-overlay')).toHaveCount(0)
  // popup de ponto direto usável
  await expect(page.locator('button', { hasText: 'Bater Ponto' })).toBeVisible()
  // sem a pergunta de timesheet (que não existe no genérico)
  const body = await page.locator('body').innerText()
  expect(body).not.toMatch(/preenche timesheet/i)
  await page.close()
})
