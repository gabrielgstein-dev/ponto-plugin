/**
 * E2E (build GENÉRICO/manual) — editar e remover batimentos pela UI do sidepanel
 * (click-driven, não só a lógica). Fecha a ressalva de que a edição só tinha
 * cobertura unit.
 */
import { test, expect } from '@playwright/test'
import { launchExtension } from '../e2e/helpers/extension'
import type { BrowserContext } from '@playwright/test'
import path from 'path'
import os from 'os'
import fs from 'fs'

let ctx: BrowserContext
let sidepanelUrl: string
let tmpDir: string

// A linha de HOJE é read-only por design (bate-se ao vivo pelo popup); a edição
// no sidepanel é pra dias passados. Usamos ontem, e fixamos closingDay = dia de
// hoje pra garantir que ontem cai no período corrente em qualquer data de run.
const now = new Date()
const closingDay = now.getDate()
const yest = new Date(now.getTime() - 24 * 60 * 60 * 1000)
const pastDay = `${yest.getFullYear()}-${String(yest.getMonth() + 1).padStart(2, '0')}-${String(yest.getDate()).padStart(2, '0')}`

const punchesPast = () =>
  ctx.serviceWorkers()[0].evaluate(async (d) => (await chrome.storage.local.get('manualPunches')).manualPunches?.[d] || [], pastDay)

test.beforeAll(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ponto-e2e-manual-edit-'))
  const fx = await launchExtension(tmpDir)
  ctx = fx.context
  sidepanelUrl = fx.sidepanelUrl
})

test.afterAll(async () => {
  await ctx.close()
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

test.beforeEach(async () => {
  await ctx.serviceWorkers()[0].evaluate(async (args) => {
    await chrome.storage.local.clear()
    await chrome.storage.local.set({
      userProfile: { onboardingCompleted: true, hasTimesheet: false },
      pontoSettings: { closingDay: args.closingDay },
      manualPunches: { [args.pastDay]: ['08:00', '12:00'] },
    })
  }, { pastDay, closingDay })
})

// Espera o sidepanel montar e a linha do dia (loadData async) assentar.
async function openSidepanelSettled(page: import('@playwright/test').Page) {
  await page.goto(sidepanelUrl)
  await page.waitForLoadState('domcontentloaded')
  await page.waitForSelector('.sp-punch-time', { state: 'visible', timeout: 20000 })
  await page.waitForTimeout(1200) // deixa o re-render do loadData assentar
}

test('sidepanel genérico não tem botão Sincronizar (nada pra sincronizar)', async () => {
  const page = await ctx.newPage()
  await openSidepanelSettled(page)
  const body = await page.locator('body').innerText()
  expect(body).not.toMatch(/Sincroniz/i)
  await page.close()
})

test('editar um batimento pela UI atualiza o storage', async () => {
  const page = await ctx.newPage()
  await openSidepanelSettled(page)

  await page.locator('.sp-punch-time', { hasText: '08:00' }).click()
  const input = page.locator('input.sp-punch-input')
  await expect(input).toBeVisible()
  await input.fill('09:15')
  await input.press('Enter')

  await expect.poll(async () => await punchesPast(), { timeout: 8000 }).toContain('09:15')
  expect(await punchesPast()).not.toContain('08:00')
  await page.close()
})

test('remover um batimento pela UI (botão ×) atualiza o storage', async () => {
  const page = await ctx.newPage()
  await openSidepanelSettled(page)

  await page.locator('.sp-punch-chip', { hasText: '12:00' }).locator('.sp-punch-remove').click()

  await expect.poll(async () => await punchesPast(), { timeout: 8000 }).not.toContain('12:00')
  expect(await punchesPast()).toContain('08:00')
  await page.close()
})
