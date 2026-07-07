import { describe, it, expect, beforeEach } from 'vitest'
import {
  ManualPunchProvider,
  saveManualPunch,
  removeManualPunch,
  saveManualPunchForDate,
  removeManualPunchForDate,
  updateManualPunchForDate,
  getManualPunchHistory,
} from '../../lib/infrastructure/manual/manual-punch-provider'
import { ManualHourBankProvider } from '../../lib/infrastructure/manual/manual-hour-bank-provider'
import { todayDateStr } from '../../lib/domain/time-utils'
import { mockStorageGet, mockStorageSet } from '../setup/chrome-mock'

const today = todayDateStr()
const lastSetPunches = () => mockStorageSet.mock.calls.at(-1)?.[0].manualPunches

beforeEach(() => {
  mockStorageGet.mockReset()
  mockStorageSet.mockReset()
  mockStorageGet.mockResolvedValue({})
  mockStorageSet.mockResolvedValue(undefined)
})

describe('ManualPunchProvider.fetchPunches', () => {
  it('retorna os batimentos de hoje ordenados', async () => {
    mockStorageGet.mockResolvedValue({ manualPunches: { [today]: ['12:00', '08:00'] } })
    expect(await new ManualPunchProvider().fetchPunches(new Date())).toEqual(['08:00', '12:00'])
  })

  it('retorna [] quando não há batimentos hoje', async () => {
    mockStorageGet.mockResolvedValue({ manualPunches: {} })
    expect(await new ManualPunchProvider().fetchPunches(new Date())).toEqual([])
  })

  it('tem name "manual" e priority 0', () => {
    const p = new ManualPunchProvider()
    expect(p.name).toBe('manual')
    expect(p.priority).toBe(0)
  })
})

describe('saveManualPunch (fluxo do botão Bater Ponto)', () => {
  it('adiciona e mantém ordenado', async () => {
    mockStorageGet.mockResolvedValue({ manualPunches: { [today]: ['12:00'] } })
    await saveManualPunch('08:00')
    expect(lastSetPunches()[today]).toEqual(['08:00', '12:00'])
  })

  it('DEDUPLICA batimento no mesmo minuto', async () => {
    mockStorageGet.mockResolvedValue({ manualPunches: { [today]: ['08:00'] } })
    await saveManualPunch('08:00')
    expect(lastSetPunches()[today]).toEqual(['08:00'])
  })

  it('cria o array do dia quando ausente', async () => {
    mockStorageGet.mockResolvedValue({})
    await saveManualPunch('09:15')
    expect(lastSetPunches()[today]).toEqual(['09:15'])
  })
})

describe('remoção e edição de batimentos (sidepanel)', () => {
  it('removeManualPunch remove do dia atual', async () => {
    mockStorageGet.mockResolvedValue({ manualPunches: { [today]: ['08:00', '12:00'] } })
    await removeManualPunch('08:00')
    expect(lastSetPunches()[today]).toEqual(['12:00'])
  })

  it('saveManualPunchForDate adiciona/ordena numa data específica', async () => {
    mockStorageGet.mockResolvedValue({ manualPunches: { '2026-01-10': ['13:00'] } })
    await saveManualPunchForDate('2026-01-10', '09:00')
    expect(lastSetPunches()['2026-01-10']).toEqual(['09:00', '13:00'])
  })

  it('removeManualPunchForDate apaga o dia quando fica vazio', async () => {
    mockStorageGet.mockResolvedValue({ manualPunches: { '2026-01-10': ['09:00'] } })
    await removeManualPunchForDate('2026-01-10', '09:00')
    expect(lastSetPunches()['2026-01-10']).toBeUndefined()
  })

  it('updateManualPunchForDate troca o horário e reordena', async () => {
    mockStorageGet.mockResolvedValue({ manualPunches: { '2026-01-10': ['09:00', '13:00'] } })
    await updateManualPunchForDate('2026-01-10', '09:00', '14:00')
    expect(lastSetPunches()['2026-01-10']).toEqual(['13:00', '14:00'])
  })

  it('getManualPunchHistory poda dias antigos (>7d)', async () => {
    mockStorageGet.mockResolvedValue({ manualPunches: { '2000-01-01': ['08:00'], [today]: ['09:00'] } })
    const hist = await getManualPunchHistory()
    expect(hist['2000-01-01']).toBeUndefined()
    expect(hist[today]).toEqual(['09:00'])
  })
})

describe('ManualHourBankProvider (banco de horas do genérico)', () => {
  it('getBalance retorna null quando não inicializado', async () => {
    mockStorageGet.mockResolvedValue({})
    expect(await new ManualHourBankProvider().getBalance()).toBeNull()
  })

  it('getHistory filtra batimentos pelo intervalo do período', async () => {
    mockStorageGet.mockResolvedValue({
      manualPunches: {
        '2026-03-10': ['08:00', '17:00'], // dentro
        '2026-02-01': ['08:00', '17:00'], // fora (antes)
        '2026-04-01': ['08:00', '17:00'], // fora (depois)
      },
    })
    const records = await new ManualHourBankProvider().getHistory('2026-03-01', '2026-03-31', 480)
    const dates = records.map(r => r.date)
    expect(dates).toContain('2026-03-10')
    expect(dates).not.toContain('2026-02-01')
    expect(dates).not.toContain('2026-04-01')
  })

  it('ensureInitialized cria um saldo quando não existe', async () => {
    mockStorageGet.mockResolvedValue({})
    const balance = await new ManualHourBankProvider().ensureInitialized(25)
    expect(balance).toBeTruthy()
    expect(balance.periodStart).toBeTruthy()
    expect(balance.periodEnd).toBeTruthy()
    expect(mockStorageSet).toHaveBeenCalled()
  })

  it('closePeriod: carrega saldo, limpa batimentos do período anterior e persiste novo saldo', async () => {
    const settings = { closingDay: 25, jornada: 480 } as any
    // getBalance → saldo antigo; depois leituras de manualPunches nos vários passos
    mockStorageGet.mockImplementation(async (keys) => {
      const k = Array.isArray(keys) ? keys : [keys]
      if (k.includes('hourBankBalance')) {
        return { hourBankBalance: { periodStart: '2026-02-26', periodEnd: '2026-03-25', totalMinutes: 120, carryOverMinutes: 0 } }
      }
      if (k.includes('manualPunches')) {
        return { manualPunches: { '2026-03-10': ['08:00', '17:00'] } }
      }
      return {}
    })
    const newBalance = await new ManualHourBankProvider().closePeriod(settings)
    // novo saldo persistido com carryover = totalMinutes antigo (120)
    expect(newBalance.carryOverMinutes).toBe(120)
    expect(newBalance.periodStart).toBeTruthy()
    expect(newBalance.periodEnd).toBeTruthy()
    // batimentos do período anterior foram limpos em algum set
    const clearedPunches = mockStorageSet.mock.calls
      .map(c => c[0].manualPunches)
      .find(p => p && p['2026-03-10'] === undefined)
    expect(clearedPunches).toBeDefined()
    // saldo novo foi persistido
    expect(mockStorageSet.mock.calls.some(c => c[0].hourBankBalance)).toBe(true)
  })
})
