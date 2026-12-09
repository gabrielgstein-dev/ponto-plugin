import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  mockStorageGet,
  mockStorageSet,
  mockStorageRemove,
  mockWindowsGet,
  mockWindowsCreate,
  mockWindowsRemove,
  mockAlarmsCreate,
  mockAlarmsClear,
  mockActionSetBadgeText,
} from '../setup/chrome-mock';
import {
  openInsiXPopup,
  markInsiXResponded,
  dismissInsiXReminder,
  INSI_X_SNOOZE_ALARM,
} from '../../lib/application/insi-x-reminder-manager';
import { getIsoWeekKey } from '../../lib/domain/insi-x-status';

const wed = new Date(2026, 4, 20); // quarta
const tue = new Date(2026, 4, 19); // terça
const thu = new Date(2026, 4, 21); // quinta

function storageWith(data: Record<string, unknown>) {
  mockStorageGet.mockResolvedValue(data);
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('openInsiXPopup', () => {
  it('abre janela quando elegível (quarta, não respondido, toggle ON)', async () => {
    storageWith({
      pontoSettings: { insiXReminder: true },
      insiXState: null,
      insiXPopupWindowId: undefined,
    });
    vi.setSystemTime(wed);
    await openInsiXPopup('morning');
    expect(mockWindowsCreate).toHaveBeenCalledWith(expect.objectContaining({
      url: expect.stringContaining('insi-x-reminder.html'),
      type: 'popup',
    }));
  });

  it('não abre se toggle OFF', async () => {
    storageWith({ pontoSettings: { insiXReminder: false }, insiXState: null });
    vi.setSystemTime(wed);
    await openInsiXPopup('morning');
    expect(mockWindowsCreate).not.toHaveBeenCalled();
  });

  it('não abre se já respondeu nessa semana', async () => {
    storageWith({
      pontoSettings: { insiXReminder: true },
      insiXState: { lastRespondedWeekKey: getIsoWeekKey(wed), lastRespondedAt: Date.now() },
    });
    vi.setSystemTime(wed);
    await openInsiXPopup('morning');
    expect(mockWindowsCreate).not.toHaveBeenCalled();
  });

  it('não abre fora de terça/quarta', async () => {
    storageWith({ pontoSettings: { insiXReminder: true }, insiXState: null });
    vi.setSystemTime(thu);
    await openInsiXPopup('morning');
    expect(mockWindowsCreate).not.toHaveBeenCalled();
  });

  it('abre na terça também', async () => {
    storageWith({ pontoSettings: { insiXReminder: true }, insiXState: null });
    vi.setSystemTime(tue);
    await openInsiXPopup('morning');
    expect(mockWindowsCreate).toHaveBeenCalled();
  });

  it('não abre segunda janela se uma já está aberta', async () => {
    storageWith({
      pontoSettings: { insiXReminder: true },
      insiXState: null,
      insiXPopupWindowId: 77,
    });
    mockWindowsGet.mockResolvedValueOnce({ id: 77 });
    vi.setSystemTime(wed);
    await openInsiXPopup('morning');
    expect(mockWindowsCreate).not.toHaveBeenCalled();
  });
});

describe('openInsiXPopup — no máximo 1 vez por dia', () => {
  it('grava o dia em que abriu', async () => {
    storageWith({ pontoSettings: { insiXReminder: true }, insiXState: null });
    vi.setSystemTime(wed);
    await openInsiXPopup('morning');
    expect(mockStorageSet).toHaveBeenCalledWith({ insiXShownDate: wed.toDateString() });
  });

  it('não abre de novo no mesmo dia, mesmo com a janela já fechada', async () => {
    storageWith({ pontoSettings: { insiXReminder: true }, insiXState: null, insiXShownDate: wed.toDateString() });
    vi.setSystemTime(wed);
    await openInsiXPopup('morning');
    expect(mockWindowsCreate).not.toHaveBeenCalled();
  });

  it('abre na quarta mesmo tendo aberto na terça', async () => {
    storageWith({ pontoSettings: { insiXReminder: true }, insiXState: null, insiXShownDate: tue.toDateString() });
    vi.setSystemTime(wed);
    await openInsiXPopup('morning');
    expect(mockWindowsCreate).toHaveBeenCalled();
  });
});

describe('markInsiXResponded', () => {
  it('persiste weekKey, cancela snooze e fecha janela', async () => {
    storageWith({ insiXPopupWindowId: 42 });
    await markInsiXResponded(wed);
    expect(mockStorageSet).toHaveBeenCalledWith({
      insiXState: { lastRespondedWeekKey: getIsoWeekKey(wed), lastRespondedAt: wed.getTime() },
    });
    expect(mockAlarmsClear).toHaveBeenCalledWith(INSI_X_SNOOZE_ALARM);
    expect(mockWindowsRemove).toHaveBeenCalledWith(42);
  });

  it('atualiza badge ao responder', async () => {
    storageWith({ insiXPopupWindowId: undefined });
    await markInsiXResponded(wed);
    expect(mockActionSetBadgeText).toHaveBeenCalled();
  });
});

// Um lembrete por dia: "Agora não" fecha a janela e NÃO agenda outra (antes reabria a cada 30 min).
describe('dismissInsiXReminder', () => {
  it('fecha a janela sem agendar nenhum alarme', async () => {
    storageWith({ insiXPopupWindowId: 55 });
    await dismissInsiXReminder();
    expect(mockWindowsRemove).toHaveBeenCalledWith(55);
    expect(mockAlarmsCreate).not.toHaveBeenCalled();
  });

  it('cancela um adiar de 30 min que tenha ficado de versão antiga', async () => {
    storageWith({ insiXPopupWindowId: undefined });
    await dismissInsiXReminder();
    expect(mockAlarmsClear).toHaveBeenCalledWith(INSI_X_SNOOZE_ALARM);
  });
});
