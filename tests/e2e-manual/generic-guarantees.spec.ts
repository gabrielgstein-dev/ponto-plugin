/**
 * E2E (build GENÉRICO/manual) — garantias de que o genérico é Senior-free.
 * Trava, contra o bundle real carregado no browser, que trocar pra manual
 * remove qualquer integração Senior (hosts, permissions) e a UI de timesheet.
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
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ponto-e2e-manual-guard-'))
  const fx = await launchExtension(tmpDir)
  ctx = fx.context
  popupUrl = fx.popupUrl
  await ctx.serviceWorkers()[0]?.evaluate(async () => {
    await chrome.storage.local.set({ userProfile: { onboardingCompleted: true, hasTimesheet: false } })
  })
})

test.afterAll(async () => {
  await ctx.close()
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

test('manifest é Senior-free: sem host_permissions e sem permissions de host', async () => {
  const manifest = await ctx.serviceWorkers()[0].evaluate(() => chrome.runtime.getManifest())
  expect(manifest.host_permissions ?? []).toEqual([])
  const perms = manifest.permissions ?? []
  for (const p of ['tabs', 'scripting', 'webRequest', 'cookies']) {
    expect(perms).not.toContain(p)
  }
  // base permanece
  expect(perms).toEqual(expect.arrayContaining(['storage', 'alarms', 'sidePanel']))
})

test('popup não mostra conexão Senior nem aba Timesheet', async () => {
  const page = await ctx.newPage()
  await page.goto(popupUrl)
  await page.waitForTimeout(800)
  const body = await page.locator('body').innerText()
  expect(body).not.toMatch(/Conecte-se ao|Desconectado/i)
  expect(body).toMatch(/HIST[ÓO]RICO/i)
  expect(body).not.toMatch(/TIMESHEET/i)
  // sem features da Insi vazando no genérico (InsiX e Paytrack são da Insi)
  expect(body).not.toMatch(/INSI X/i)
  expect(body).not.toMatch(/PAYTRACK/i)
  // botão de ponto manual presente
  expect(await page.locator('button', { hasText: 'Bater Ponto' }).count()).toBe(1)
  await page.close()
})
