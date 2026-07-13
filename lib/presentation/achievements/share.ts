// Glue de apresentação do card: lê tokens do tema, rasteriza o SVG (domínio)
// pra PNG via canvas e compartilha (Web Share → clipboard → download).

import { APP_NAME, ENABLE_MANUAL_PUNCH, ENABLE_META_TIMESHEET } from '../../domain/build-flags';
import {
  buildShareSvg,
  buildProfileSvg,
  CARD_W,
  CARD_H,
  PROFILE_W,
  PROFILE_H,
  type CardColors,
  type ShareCardData,
  type ProfileCardData,
  type ProfileMedal,
} from '../../domain/achievements/share-card';
import { activeTrilhas } from '../../domain/achievements/registry';
import type { AchievementsState, Selo } from '../../domain/achievements/types';
import { LUCIDE, iconSvgForSelo, tierColorForSelo, tierTreatment } from './icons';

export function themeColors(): CardColors {
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
  return {
    bg: v('--bg', '#0f0f14'),
    fg: v('--text', '#ffffff'),
    accent: v('--accent', '#7c5cff'),
    muted: v('--text-dim', '#9aa0a6'),
  };
}

export interface UserIdentity {
  name?: string;
  avatarDataUrl?: string;
}

/** Nome/foto pra personalizar o card (populado pela captura de credencial). */
export async function loadUserIdentity(): Promise<UserIdentity> {
  const d = await chrome.storage.local.get('userIdentity');
  const id = d.userIdentity as UserIdentity | undefined;
  return { name: id?.name, avatarDataUrl: id?.avatarDataUrl };
}

export function streakCardData(kind: 'ponto' | 'insix', current: number, identity: UserIdentity = {}): ShareCardData {
  const isPonto = kind === 'ponto';
  const unit = isPonto
    ? current === 1 ? 'dia de ponto em dia' : 'dias de ponto em dia'
    : current === 1 ? 'semana de Insi X' : 'semanas de Insi X';
  return {
    appName: APP_NAME,
    eyebrow: isPonto ? 'OFENSIVA DE PONTO' : 'OFENSIVA DE INSI X',
    icon: isPonto ? '🔥' : '🗳️',
    big: String(current),
    title: unit,
    subtitle: 'Ofensiva ativa',
    userName: identity.name,
    avatarDataUrl: identity.avatarDataUrl,
    colors: themeColors(),
  };
}

export function seloCardData(selo: Selo, identity: UserIdentity = {}): ShareCardData {
  // O card do selo é tingido com a cor do tier (bronze/ouro/ametista…) —
  // gradiente, medalhão e ícone acompanham o prestígio da conquista.
  return {
    appName: APP_NAME,
    eyebrow: 'CONQUISTA',
    icon: selo.icone,
    iconSvg: iconSvgForSelo(selo.id),
    title: selo.nome,
    subtitle: 'Conquista desbloqueada',
    userName: identity.name,
    avatarDataUrl: identity.avatarDataUrl,
    treatment: tierTreatment(selo.id),
    colors: { ...themeColors(), accent: tierColorForSelo(selo.id) },
  };
}

/**
 * Todas as conquistas desbloqueadas viram medalhas, AGRUPADAS por tipo (ordem
 * das trilhas) e, dentro de cada trilha, do menor marco pro maior — que é a
 * ordem natural do registry. Nada de embaralhar por prestígio.
 */
export function collectMedals(state: AchievementsState): { medals: ProfileMedal[]; total: number } {
  const trilhas = activeTrilhas({ ENABLE_MANUAL_PUNCH, ENABLE_META_TIMESHEET });
  const selos = trilhas
    .flatMap((t) => t.selos)
    .filter((s) => state.unlocked[s.id] !== undefined);
  const medals = selos.map((s) => ({ color: tierColorForSelo(s.id), iconSvg: iconSvgForSelo(s.id) }));
  return { medals, total: selos.length };
}

/** Monta os dados do cartão de perfil (ofensiva + fruteira de medalhas). */
export function profileCardData(state: AchievementsState, identity: UserIdentity = {}): ProfileCardData {
  const current = state.punchStreak.current;
  const { medals, total } = collectMedals(state);
  return {
    appName: APP_NAME,
    streak: current,
    streakLabel: streakCardData('ponto', current).title,
    flameSvg: LUCIDE.flame,
    userName: identity.name,
    avatarDataUrl: identity.avatarDataUrl,
    medals,
    medalTotal: total,
    colors: themeColors(),
  };
}

/** Compartilha o cartão de perfil (ofensiva + conquistas), com nome/foto se houver. */
export async function shareProfile(state: AchievementsState): Promise<ShareResult> {
  const svg = buildProfileSvg(profileCardData(state, await loadUserIdentity()));
  const blob = await svgToPngBlob(svg, PROFILE_W, PROFILE_H);
  return shareBlob(blob, 'ofensiva.png');
}

/** Compartilha só a ofensiva (card compacto) — mantido para reuso/compat. */
export async function shareStreak(kind: 'ponto' | 'insix', current: number): Promise<ShareResult> {
  return shareCard(streakCardData(kind, current, await loadUserIdentity()), 'ofensiva.png');
}

/** Compartilha um selo, personalizando com nome/foto se disponíveis. */
export async function shareSelo(selo: Selo): Promise<ShareResult> {
  return shareCard(seloCardData(selo, await loadUserIdentity()), `${selo.id}.png`);
}

export async function svgToPngBlob(svg: string, w: number = CARD_W, h: number = CARD_H): Promise<Blob> {
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('svg load failed'));
    img.src = url;
  });
  const canvas = document.createElement('canvas');
  canvas.width = w * 2;
  canvas.height = h * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no 2d context');
  ctx.scale(2, 2);
  ctx.drawImage(img, 0, 0);
  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob null'))), 'image/png');
  });
}

export type ShareResult = 'shared' | 'copied' | 'downloaded';

export async function shareBlob(blob: Blob, filename: string): Promise<ShareResult> {
  const file = new File([blob], filename, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file] } as ShareData);
      return 'shared';
    } catch {
      /* usuário cancelou ou falhou → tenta próximo */
    }
  }
  const CI = (globalThis as { ClipboardItem?: new (i: Record<string, Blob>) => ClipboardItem }).ClipboardItem;
  if (navigator.clipboard?.write && CI) {
    try {
      await navigator.clipboard.write([new CI({ 'image/png': blob })]);
      return 'copied';
    } catch {
      /* sem permissão de clipboard → cai pro download */
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return 'downloaded';
}

export async function shareCard(data: ShareCardData, filename: string): Promise<ShareResult> {
  const blob = await svgToPngBlob(buildShareSvg(data));
  return shareBlob(blob, filename);
}
