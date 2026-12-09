import type { InsiXState } from '../domain/types';
import { getIsoWeekKey, hasRespondedThisWeek } from '../domain/insi-x-status';
import { refreshInsiXBadge } from './insi-x-badge';

const STORAGE_KEYS = ['insiXPopupWindowId', 'insiXPopupContext'] as const;
// Nomes dos alarmes de versões antigas (adiar 30 min, 16h de quarta). Não são mais criados — um lembrete por dia, na entrada.
const RECURRING_SNOOZE_ALARM = 'insi_x_snooze';
const DAILY_NOTIFY_ALARM = 'insi_x_notify';
// No máximo 1 janela por dia: a entrada pode "reaparecer" no pontoState (re-detecção,
// reset de cache) e disparar o gatilho de novo no mesmo dia.
const SHOWN_DATE_KEY = 'insiXShownDate';

export type InsiXPopupContext = 'morning' | 'exit_gate' | 'snooze' | 'afternoon_notif' | 'tuesday_preview';

export async function openInsiXPopup(context: InsiXPopupContext): Promise<void> {
  if (!(await isReminderEligible())) return;

  const data = await chrome.storage.local.get('insiXPopupWindowId');
  const windowId = data.insiXPopupWindowId as number | undefined;
  if (windowId != null) {
    try {
      await chrome.windows.get(windowId);
      return;
    } catch {
      await chrome.storage.local.remove('insiXPopupWindowId');
    }
  }

  await chrome.storage.local.set({ insiXPopupContext: context });
  const base = chrome.runtime.getURL('insi-x-reminder.html');
  const url = `${base}?ctx=${context}`;
  const win = await chrome.windows.create({
    url,
    type: 'popup',
    width: 460,
    height: 380,
    focused: true,
  });
  if (win.id != null) {
    await chrome.storage.local.set({ insiXPopupWindowId: win.id });
  }
  await chrome.storage.local.set({ [SHOWN_DATE_KEY]: new Date().toDateString() });
}

export async function markInsiXResponded(now: Date = new Date()): Promise<void> {
  const state: InsiXState = {
    lastRespondedWeekKey: getIsoWeekKey(now),
    lastRespondedAt: now.getTime(),
  };
  await chrome.storage.local.set({ insiXState: state });
  await chrome.alarms.clear(RECURRING_SNOOZE_ALARM);
  await closePopup();
  await refreshInsiXBadge(now);
}

// "Agora não": fecha a janela sem agendar outra. O lembrete é um só por dia (na 1ª batida da quarta).
export async function dismissInsiXReminder(): Promise<void> {
  await chrome.alarms.clear(RECURRING_SNOOZE_ALARM);
  await closePopup();
}

async function isReminderEligible(now: Date = new Date()): Promise<boolean> {
  const data = await chrome.storage.local.get(['pontoSettings', 'insiXState', SHOWN_DATE_KEY]);
  if (data.pontoSettings?.insiXReminder === false) return false;
  if (data[SHOWN_DATE_KEY] === now.toDateString()) return false;
  const day = now.getDay();
  if (day !== 2 && day !== 3) return false;
  if (hasRespondedThisWeek(data.insiXState as InsiXState | null, now)) return false;
  return true;
}

async function closePopup(): Promise<void> {
  const data = await chrome.storage.local.get('insiXPopupWindowId');
  const windowId = data.insiXPopupWindowId as number | undefined;
  await chrome.storage.local.remove([...STORAGE_KEYS]);
  if (windowId != null) {
    try {
      await chrome.windows.remove(windowId);
    } catch {
      // Janela já fechada
    }
  }
}

export { RECURRING_SNOOZE_ALARM as INSI_X_SNOOZE_ALARM };
export { DAILY_NOTIFY_ALARM as INSI_X_NOTIFY_ALARM };
