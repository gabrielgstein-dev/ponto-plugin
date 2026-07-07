import type { CompanyManifestConfig } from '../domain/company';
import { ACTIVE_COMPANY } from '../domain/build-flags';
import { manifest as metaManifest } from './meta/manifest';
import { manifest as manualManifest } from './manual/manifest';

/**
 * Seleciona a config de manifest da empresa ativa. Diferente do runtime
 * (resolvido pelo alias `#company`, só a empresa ativa entra no bundle), este
 * agregador é import estático e dado puro — pode ser carregado pelo wxt.config
 * em Node (onde o alias não existe) e pelos content scripts. O custo de bundlar
 * as configs de todas as empresas é desprezível (só strings de host).
 */
const REGISTRY: Record<string, CompanyManifestConfig> = {
  meta: metaManifest,
  manual: manualManifest,
};

export const activeManifest: CompanyManifestConfig = REGISTRY[ACTIVE_COMPANY] ?? manualManifest;
