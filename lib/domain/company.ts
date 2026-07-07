import type { IPunchProvider, ITimesheetProvider } from './interfaces';

/**
 * Contexto onde os providers de batimento estão sendo montados. Existe porque
 * o background e a UI NÃO usam a mesma lista: o background inclui detectores
 * mais caros (ex: o active-user do Senior, que abre aba) que não queremos
 * disparando no polling de 15s da UI.
 */
export type ProviderContext = 'background' | 'ui';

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

  /** Providers de batimento na ordem de prioridade para o contexto dado. */
  getPunchProviders(ctx: ProviderContext): IPunchProvider[];

  /** Provider de espelho de ponto (timesheet), quando a empresa tem um. */
  getTimesheetProvider?(): ITimesheetProvider | null;
}
