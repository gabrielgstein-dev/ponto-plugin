import type { CompanyManifestConfig } from '../../domain/company';

// Modo manual não fala com nenhuma plataforma externa: sem host_permissions e
// sem permissions de host. Os content scripts existem no bundle (WXT gera todos
// os entrypoints) mas apontam pra um host inerte que nunca casa — mesmo padrão
// do netcap desabilitado.
const DISABLED = ['https://disabled.invalid/*'];

export const manifest: CompanyManifestConfig = {
  hostPermissions: [],
  permissions: [],
  matches: {
    interceptor: DISABLED,
    metaInterceptor: DISABLED,
    metaPlatform: DISABLED,
    seniorPlatform: DISABLED,
    widget: DISABLED,
  },
};
