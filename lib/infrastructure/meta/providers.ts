import type { IPunchProvider } from '../../domain/interfaces';
import type { ITimesheetProvider, IAuthProvider, IPunchRegistrar } from '../../domain/interfaces';
import type { CompanyDescriptor, ProviderContext } from '../../domain/company';
import { isValidJWT } from '../../domain/jwt-utils';
import { SENIOR_TOKEN_MAX_AGE_MS } from '../senior/constants';
import { GpPunchProvider } from './gestaoponto/gp-provider';
import { metaTimesheetProvider } from './timesheet/meta-ts-provider';
import { SeniorActiveUserPunchProvider } from '../senior/senior-active-user-provider';
import { SeniorApiPunchProvider } from '../senior/senior-api-provider';
import { SeniorStoragePunchProvider } from '../senior/senior-storage-provider';
import { SeniorScraperProvider } from '../senior/senior-scraper';
import { SeniorCookieAuth } from '../senior/senior-cookie-auth';
import { SeniorPageAuth } from '../senior/senior-page-auth';
import { SeniorInterceptorAuth } from '../senior/senior-interceptor-auth';
import { SeniorPunchRegistrar } from '../senior/senior-registrar';
import { injectPunchIntoLocalStorage } from '../senior/senior-local-inject';
import { resetSeniorApiCache } from '../senior/senior-api-provider';
import { resetSeniorStorageCache } from '../senior/senior-storage-provider';
import { resetSeniorActiveUserCache } from '../senior/senior-active-user-provider';
import { resetGpPunchCache } from './gestaoponto/gp-provider';
import { fetchGpHistoryForPeriod, getWorkedHoursForDate } from './gestaoponto/gp-history-provider';
import { getYesterdayPunches } from './gestaoponto/gp-yesterday';

// Entry point pro SSO Senior. O usuário cai em platform.senior.com.br,
// autentica e o cookie `.senior.com.br/com.senior.token` é setado — esse
// cookie é o que o resto da extensão precisa pra autenticar gestaoponto e
// pra capturar o Bearer via webRequest. O cookie de sessão NextAuth da
// plataforma Meta é estabelecido depois, na primeira navegação dela
// (silent refresh /api/auth/session usa esse cookie sem precisar de aba).
const COMPANY_LOGIN_URL = 'https://platform.senior.com.br';

const COMPANY_NAME = 'Meta';

const COMPANY_AUTH_STORAGE_KEYS = [
  'metaTsToken',
  'gpAssertion',
  'gpAssertionTs',
  'seniorToken',
  'seniorTokenTs',
] as const;

// Verdade única de "tem como ler dados de alguma fonte?". Qualquer caminho
// vivo (JWT Meta válido, assertion gestaoponto ou Senior token fresh) basta —
// um detector usa o que tiver. Quando todos falham é hora real de mostrar
// "desconectado" na UI.
async function checkAuthStatus(): Promise<boolean> {
  const data = await chrome.storage.local.get(COMPANY_AUTH_STORAGE_KEYS as unknown as string[]);
  if (typeof data.metaTsToken === 'string' && isValidJWT(data.metaTsToken)) return true;
  if (data.gpAssertion && data.gpAssertionTs) return true;
  if (
    data.seniorToken &&
    data.seniorTokenTs &&
    Date.now() - (data.seniorTokenTs as number) < SENIOR_TOKEN_MAX_AGE_MS
  ) return true;
  return false;
}

const COMPANY_PUNCH_URL = 'https://platform.senior.com.br/senior-x/#/Favoritos/1/res:%2F%2Fsenior.com.br%2Fhcm%2Fpontomobile%2FclockingEvent?category=frame&link=https:%2F%2Fplatform.senior.com.br%2Fhcm-pontomobile%2Fhcm%2Fpontomobile%2F%23%2Fclocking-event&withCredentials=true&r=0';

export function getCompanyPunchProviders(): IPunchProvider[] {
  return [new GpPunchProvider()];
}

export function getTimesheetProvider(): ITimesheetProvider {
  return metaTimesheetProvider;
}

/**
 * Lista completa e ordenada de providers de batimento da Meta. Antes esta
 * montagem estava duplicada (e divergente) entre background-detect e
 * useAutoDetect, com os providers Senior importados direto lá — furando o
 * alias `#company`. Agora vive aqui, atrás da porta.
 *
 * Só o background inclui o SeniorActiveUserPunchProvider (priority 1, igual ao
 * GP): roda em paralelo e é mergeado pelo PunchDetector, cobrindo o lag de
 * mobile-sync do GP. Fora da UI pra não abrir aba no polling de 15s.
 */
export function getPunchProviders(ctx: ProviderContext): IPunchProvider[] {
  const providers: IPunchProvider[] = [];
  if (ctx === 'background') providers.push(new SeniorActiveUserPunchProvider());
  providers.push(...getCompanyPunchProviders());
  providers.push(new SeniorApiPunchProvider());
  providers.push(new SeniorStoragePunchProvider());
  providers.push(new SeniorScraperProvider());
  return providers;
}

/**
 * Write-path do registro de ponto (botão de bater ponto via API Senior).
 * Antes essas classes concretas eram instanciadas direto no usePunchAction,
 * furando o alias `#company`. A ordem dos auth providers é a de tentativa de
 * obtenção do token: cookie → página → interceptor.
 */
export function getAuthProviders(): IAuthProvider[] {
  return [new SeniorCookieAuth(), new SeniorPageAuth(), new SeniorInterceptorAuth()];
}

export function getPunchRegistrar(): IPunchRegistrar {
  return new SeniorPunchRegistrar();
}

export function injectPunchLocally(time: string): Promise<void> {
  return injectPunchIntoLocalStorage(time);
}

// Reset unificado dos caches de leitura (GP + os três caminhos Senior). Antes
// esse bloco estava replicado em useAutoDetect, punch-reminder-manager e
// background, cada um importando os resets concretos.
export function resetProviderCaches(): void {
  resetGpPunchCache();
  resetSeniorApiCache();
  resetSeniorStorageCache();
  resetSeniorActiveUserCache();
}

export const company: CompanyDescriptor = {
  id: 'meta',
  name: COMPANY_NAME,
  loginUrl: COMPANY_LOGIN_URL,
  punchUrl: COMPANY_PUNCH_URL,
  authStorageKeys: COMPANY_AUTH_STORAGE_KEYS,
  checkAuthStatus,
  getPunchProviders,
  resetProviderCaches,
  getTimesheetProvider: () => metaTimesheetProvider,
  getWorkedHoursForDate,
  getHistoryForPeriod: fetchGpHistoryForPeriod,
  getYesterdayPunches,
  getAuthProviders,
  getPunchRegistrar,
  injectPunchLocally,
};

export { getGpAssertion, invalidateGpCache } from './gestaoponto/gp-auth';
export { parseGpResponse } from './gestaoponto/gp-provider';
export type { GpHistoryResult } from './gestaoponto/gp-history-provider';
