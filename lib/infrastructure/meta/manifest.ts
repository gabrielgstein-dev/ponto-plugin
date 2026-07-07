import type { CompanyManifestConfig } from '../../domain/company';

// Hosts da empresa Meta (SSO Senior + gestaoponto + plataforma/API Meta).
const SENIOR_PLATFORM = '*://platform.senior.com.br/*';
const GESTAOPONTO = '*://gestaoponto.meta.com.br/*';
const META_PLATAFORMA = '*://plataforma.meta.com.br/*';
const META_API = '*://api.meta.com.br/*';

export const manifest: CompanyManifestConfig = {
  hostPermissions: [SENIOR_PLATFORM, GESTAOPONTO, META_PLATAFORMA, META_API],
  // tabs/scripting/webRequest/cookies: necessárias pra captura de token via
  // webRequest, injeção de script e leitura de cookie de sessão.
  permissions: ['tabs', 'scripting', 'webRequest', 'cookies'],
  matches: {
    interceptor: [SENIOR_PLATFORM, GESTAOPONTO],
    metaInterceptor: [META_PLATAFORMA],
    metaPlatform: [META_PLATAFORMA],
    seniorPlatform: [SENIOR_PLATFORM],
    widget: [SENIOR_PLATFORM, GESTAOPONTO, META_PLATAFORMA],
  },
};
