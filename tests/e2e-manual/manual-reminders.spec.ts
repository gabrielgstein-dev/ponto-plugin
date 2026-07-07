/**
 * E2E (build GENÉRICO/manual) — lembrete de bater ponto funciona no modo manual.
 * Fecha a ressalva de que a notificação/lembrete só tinha cobertura unit.
 *
 * O agendamento é company-agnóstico (lê pontoState + ENABLE_NOTIFICATIONS, que o
 * build:manual fixa em true): backgroundDetect sem batimentos agenda o alarme
 * punch_popup_entrada.
 */
import { test, expect } from '@playwright/test'
import { launchExtension } from '../e2e/helpers/extension'
import type { BrowserContext, Worker } from '@playwright/test'
import path from 'path'
import os from 'os'
import fs from 'fs'

let ctx: BrowserContext
let extensionId: string
let sw: Worker
let tmpDir: string

test.beforeAll(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ponto-e2e-manual-rem-'))
  const fx = await launchExtension(tmpDir)
  ctx = fx.context
  extensionId = fx.extensionId
  sw = ctx.serviceWorkers()[0]
})

test.afterAll(async () => {
  await ctx.close()
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

/** "HH:MM" 30min no futuro do dia corrente (sentinel vazio perto da meia-noite). */
function futureTimeToday(): string {
  const now = new Date()
  const future = new Date(now.getTime() + 30 * 60 * 1000)
  if (future.getDate() !== now.getDate()) return ''
  return `${String(future.getHours()).padStart(2, '0')}:${String(future.getMinutes()).padStart(2, '0')}`
}

test('backgroundDetect sem batimentos agenda o lembrete de entrada (modo manual)', async () => {
  const entradaTime = futureTimeToday()
  test.skip(!entradaTime, 'rodando muito perto da meia-noite — teste pula')

  await sw.evaluate(async (data) => {
    await chrome.storage.local.clear()
    await chrome.storage.local.set(data)
    const alarms = await chrome.alarms.getAll()
    await Promise.all(alarms.map(a => chrome.alarms.clear(a.name)))
  }, {
    userProfile: { onboardingCompleted: true, hasTimesheet: false },
    pontoState: null,
    pontoDate: new Date().toDateString(),
    pontoSettings: { entradaHorario: entradaTime, notifAntecip: 10, lembreteAtraso: 30, weekdaysOnly: false },
  })

  // Dispara o backgroundDetect real via o handler do background.
  const page = await ctx.newPage()
  await page.goto(`chrome-extension://${extensionId}/sidepanel.html`)
  await page.waitForLoadState('domcontentloaded')
  await page.evaluate(() => new Promise<void>((resolve) => {
    chrome.runtime.sendMessage({ type: 'FORCE_REDETECT' }, () => resolve())
  }))
  await page.close()

  await expect.poll(async () => {
    return sw.evaluate(async () => (await chrome.alarms.getAll()).map(a => a.name))
  }, { timeout: 6000 }).toContain('punch_popup_entrada')
})
