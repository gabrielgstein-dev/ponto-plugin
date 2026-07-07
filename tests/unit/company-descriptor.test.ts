import { describe, it, expect } from 'vitest'
import { company as metaCompany } from '../../lib/infrastructure/meta/providers'
import { company as manualCompany } from '../../lib/infrastructure/manual/providers'

// Contrato CompanyDescriptor: garante que a empresa Senior-backed (meta) expõe
// TODAS as capacidades e que a genérica (manual) é Senior-free — read/write-path
// inertes e capacidades externas OMITIDAS (não apenas retornando vazio).

describe('CompanyDescriptor — meta (Senior-backed)', () => {
  it('expõe metadados completos', () => {
    expect(metaCompany.id).toBe('meta')
    expect(metaCompany.name).toBe('Meta')
    expect(metaCompany.loginUrl).toBeTruthy()
    expect(metaCompany.punchUrl).toBeTruthy()
    expect(metaCompany.authStorageKeys.length).toBeGreaterThan(0)
  })

  it('implementa todas as capacidades externas', () => {
    expect(typeof metaCompany.getTimesheetProvider).toBe('function')
    expect(typeof metaCompany.getWorkedHoursForDate).toBe('function')
    expect(typeof metaCompany.getHistoryForPeriod).toBe('function')
    expect(typeof metaCompany.getYesterdayPunches).toBe('function')
  })

  it('inclui o provider active-user só no contexto background', () => {
    const bg = metaCompany.getPunchProviders('background')
    const ui = metaCompany.getPunchProviders('ui')
    expect(bg.length).toBe(ui.length + 1)
    expect(bg.some(p => p.name.includes('ActiveUser'))).toBe(true)
    expect(ui.some(p => p.name.includes('ActiveUser'))).toBe(false)
  })
})

describe('CompanyDescriptor — manual (genérico, sem Senior)', () => {
  it('tem metadados inertes', async () => {
    expect(manualCompany.id).toBe('manual')
    expect(manualCompany.name).toBe('Manual')
    expect(manualCompany.loginUrl).toBeUndefined()
    expect(manualCompany.punchUrl).toBeUndefined()
    expect(manualCompany.authStorageKeys).toEqual([])
    expect(await manualCompany.checkAuthStatus()).toBe(true)
  })

  it('write-path inerte', () => {
    expect(manualCompany.getAuthProviders()).toEqual([])
    expect(manualCompany.getPunchRegistrar()).toBeNull()
    expect(() => manualCompany.resetProviderCaches()).not.toThrow()
  })

  it('read-path é só o provider manual (storage local)', () => {
    const providers = manualCompany.getPunchProviders('background')
    expect(providers).toHaveLength(1)
    expect(providers[0].name).toBe('manual')
  })

  it('não tem timesheet e OMITE as capacidades externas', () => {
    expect(manualCompany.getTimesheetProvider?.()).toBeNull()
    expect(manualCompany.getWorkedHoursForDate).toBeUndefined()
    expect(manualCompany.getHistoryForPeriod).toBeUndefined()
    expect(manualCompany.getYesterdayPunches).toBeUndefined()
  })
})
