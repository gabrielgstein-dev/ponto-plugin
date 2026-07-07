import type { IPunchProvider, ITimesheetProvider, IAuthProvider, IPunchRegistrar } from './interfaces';
import type { DayRecord, HourBankBalance } from './types';

/** Histórico + banco de horas de um período, vindo de uma fonte externa. */
export interface CompanyHistoryResult {
  records: DayRecord[];
  balance: HourBankBalance;
}

/**
 * Contexto onde os providers de batimento estão sendo montados. Existe porque
 * o background e a UI NÃO usam a mesma lista: o background inclui detectores
 * mais caros (ex: o active-user do Senior, que abre aba) que não queremos
 * disparando no polling de 15s da UI.
 */
export type ProviderContext = 'background' | 'ui';

/**
 * Config estática de manifest de uma empresa — dados PUROS (sem dependência de
 * chrome, providers ou qualquer módulo de runtime). Por ser dado puro pode ser
 * lida tanto pelo wxt.config (Node, antes do Vite, sem o alias `#company`)
 * quanto pelos content scripts. Trocar ACTIVE_COMPANY troca os hosts/matches
 * do manifest gerado.
 *
 * As chaves de `matches` correspondem 1:1 aos content scripts em entrypoints/.
 * Uma empresa que não usa um dado content script aponta ele para um host
 * inerte (nunca casa), em vez de removê-lo.
 */
export interface CompanyManifestConfig {
  /** host_permissions do manifest. */
  hostPermissions: string[];
  /** Permissions exigidas por esta empresa, além das base (storage/alarms/
   *  sidePanel) e das globais por flag (notifications). */
  permissions: string[];
  /** matches de cada content script, por chave estável = nome do entrypoint. */
  matches: {
    interceptor: string[];
    metaInterceptor: string[];
    metaPlatform: string[];
    seniorPlatform: string[];
    widget: string[];
  };
}

/**
 * Contrato que cada empresa suportada implementa. É a "porta" pela qual a
 * aplicação seleciona os adapters certos sem conhecer classes concretas.
 *
 * O módulo concreto é resolvido em build-time pelo alias `#company` (ver
 * wxt.config.ts) → `lib/infrastructure/${ACTIVE_COMPANY}/providers`, então só
 * a empresa ativa entra no bundle. Este tipo é o que esse módulo exporta como
 * `company`.
 */
export interface CompanyDescriptor {
  /** id estável — igual ao valor de ACTIVE_COMPANY (ex: 'meta', 'manual'). */
  readonly id: string;

  /** Nome exibido na UI (ex: 'Meta'). */
  readonly name: string;

  /** URL de login/SSO. Ausente em empresas sem plataforma externa (manual). */
  readonly loginUrl?: string;

  /** Deep link pro registro de ponto na plataforma. Ausente se não se aplica. */
  readonly punchUrl?: string;

  /** Chaves de chrome.storage.local que sinalizam mudança de auth (dispara
   *  recheck). Vazio quando a empresa não depende de auth externa. */
  readonly authStorageKeys: readonly string[];

  /** true se existe algum caminho vivo pra ler dados (token/cookie/assertion). */
  checkAuthStatus(): Promise<boolean>;

  /** Providers de batimento na ordem de prioridade para o contexto dado. */
  getPunchProviders(ctx: ProviderContext): IPunchProvider[];

  /**
   * Zera os caches dos providers de leitura. Chamado após um novo batimento
   * pra forçar re-fetch imediato em vez de servir dado velho do cache. No-op
   * em empresas cujos providers não têm cache (ex: manual, lê do storage).
   */
  resetProviderCaches(): void;

  // ── Capacidades opcionais de fonte externa. Empresas sem plataforma (manual)
  // simplesmente as omitem; os consumidores chamam via `?.` e/ou já gateiam por
  // flag (ENABLE_META_TIMESHEET / ENABLE_YESTERDAY / ENABLE_SENIOR_INTEGRATION).

  /** Provider de espelho de ponto (timesheet), quando a empresa tem um. */
  getTimesheetProvider?(): ITimesheetProvider | null;

  /** Horas trabalhadas registradas na fonte externa para uma data (YYYY-MM-DD). */
  getWorkedHoursForDate?(dateStr: string): Promise<number | null>;

  /** Histórico/banco de horas de um período (offset em meses; 0 = atual). */
  getHistoryForPeriod?(monthOffset: number): Promise<CompanyHistoryResult | null>;

  /** Batimentos de ontem na fonte externa, pra pré-preencher a UI. */
  getYesterdayPunches?(): Promise<string[]>;

  // ── Write-path: registro de ponto pela própria extensão (botão de bater
  // ponto). Empresas sem esse fluxo retornam lista vazia / null.

  /** Provedores de token para o registro, em ordem de tentativa. */
  getAuthProviders(): IAuthProvider[];

  /** Registrador de ponto. null quando a empresa não registra pela extensão. */
  getPunchRegistrar(): IPunchRegistrar | null;

  /**
   * Opcional: injeta o ponto recém-batido no storage local da plataforma pra
   * refletir na UI dela sem esperar o sync (hoje só o Senior faz isso). Deve
   * ser exportado por todo módulo de empresa (no-op quando não se aplica), já
   * que o hook de registro importa a função nomeada.
   */
  injectPunchLocally?(time: string): Promise<void>;
}
