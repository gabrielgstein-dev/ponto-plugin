// Builder PURO do card compartilhável (SVG string). Sem browser/canvas — a
// rasterização pra PNG e o share ficam na camada de apresentação.
// Privacidade: o card só mostra ofensiva/selo + marca; NUNCA horário, empresa,
// centro de custo ou saldo. Ver docs/gamificacao.md §8.

export interface CardColors {
  bg: string;
  fg: string;
  accent: string;
  muted: string;
}

export type CardTreatment = 'flat' | 'medal' | 'glass' | 'radiant' | 'legendary';

export interface ShareCardData {
  appName: string;
  eyebrow?: string; // rótulo do cabeçalho (ex.: "OFENSIVA DE PONTO", "CONQUISTA")
  icon: string; // emoji (fallback quando não há iconSvg)
  iconSvg?: string; // ícone Lucide (markup interno 24x24) exibido no medalhão
  big?: string; // número grande (ofensiva). Ausente + iconSvg → medalhão de selo
  title: string; // ex.: "dias de ponto em dia" / nome do selo
  subtitle?: string;
  userName?: string; // nome da pessoa (opcional)
  avatarDataUrl?: string; // foto como data: URI (self-contained; nunca URL remota)
  treatment?: CardTreatment; // tier 3+ vidro, tier 5+ resplandecente
  colors: CardColors;
}

/** Medalhão do selo com tratamento por tier (medalha/vidro/resplandecência). */
function medallion(cx: number, cy: number, r: number, accent: string, iconSvg: string, treatment: CardTreatment): string {
  const iconAt = (stroke: string, w = 1.7) =>
    `<g transform="translate(${cx},${cy}) scale(2.6) translate(-12,-12)" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${iconSvg}</g>`;
  const iconG = iconAt(accent);
  // No card estático, legendary reaproveita o visual radiant (o halo giratório
  // só existe no app/DOM). O tingimento e o glow diferenciam o tier.
  if (treatment === 'legendary') treatment = 'radiant';
  if (treatment === 'flat') {
    return `  <circle cx="${cx}" cy="${cy}" r="${r}" fill="${accent}" fill-opacity="0.14" stroke="${accent}" stroke-opacity="0.55" stroke-width="2"/>
${iconG}`;
  }
  if (treatment === 'medal') {
    // Disco de ouro polido: base + sombreado radial (bordas escuras = domo
    // metálico), glint especular no topo e faixa de reflexo diagonal.
    return `  <defs>
    <radialGradient id="shade" cx="50%" cy="42%" r="62%">
      <stop offset="0.45" stop-color="#000000" stop-opacity="0"/>
      <stop offset="1" stop-color="#000000" stop-opacity="0.45"/>
    </radialGradient>
    <linearGradient id="glint" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0.30" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="0.47" stop-color="#ffffff" stop-opacity="0.6"/>
      <stop offset="0.55" stop-color="#ffffff" stop-opacity="0.12"/>
      <stop offset="0.66" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <clipPath id="mc"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>
  </defs>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="${accent}"/>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#shade)"/>
  <ellipse cx="${cx}" cy="${cy - r * 0.44}" rx="${r * 0.6}" ry="${r * 0.26}" fill="#ffffff" opacity="0.35"/>
  <rect x="${cx - r}" y="${cy - r}" width="${2 * r}" height="${2 * r}" fill="url(#glint)" clip-path="url(#mc)"/>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#000000" stroke-opacity="0.35" stroke-width="2"/>
${iconAt('#ffffff', 1.8)}`;
  }
  const defs = `  <defs>
    <radialGradient id="med" cx="38%" cy="30%" r="80%">
      <stop offset="0" stop-color="${accent}" stop-opacity="0.6"/>
      <stop offset="1" stop-color="${accent}" stop-opacity="0.12"/>
    </radialGradient>
    <linearGradient id="gloss" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0.28" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="0.46" stop-color="#ffffff" stop-opacity="0.4"/>
      <stop offset="0.54" stop-color="#ffffff" stop-opacity="0.08"/>
      <stop offset="0.64" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <clipPath id="mclip"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>${treatment === 'radiant' ? `
    <filter id="glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="7"/></filter>` : ''}
  </defs>`;
  // Reflexo diagonal de vidro (só no tier 4; no radiant o brilho vem do glow).
  const gloss = treatment === 'glass'
    ? `  <rect x="${cx - r}" y="${cy - r}" width="${2 * r}" height="${2 * r}" fill="url(#gloss)" clip-path="url(#mclip)"/>`
    : '';
  const glow = treatment === 'radiant'
    ? `  <circle cx="${cx}" cy="${cy}" r="${r + 5}" fill="${accent}" opacity="0.55" filter="url(#glow)"/>`
    : '';
  const sheen = treatment === 'radiant'
    ? `  <ellipse cx="${cx}" cy="${cy - r * 0.45}" rx="${r * 0.55}" ry="${r * 0.26}" fill="#ffffff" opacity="0.3"/>`
    : `  <path d="M ${cx - r * 0.72} ${cy - r * 0.28} A ${r} ${r} 0 0 1 ${cx + r * 0.72} ${cy - r * 0.28}" fill="none" stroke="#ffffff" stroke-opacity="0.32" stroke-width="3" stroke-linecap="round"/>`;
  // Purpurina estática ao redor do medalhão (posições determinísticas).
  const glitter = treatment === 'radiant'
    ? [[-0.95, -0.55, 2.4], [0.8, -0.85, 3], [1.05, 0.1, 2], [-0.75, 0.7, 2.6], [0.35, 1.0, 1.8], [-1.1, 0.15, 1.8], [0.95, 0.75, 2.2]]
        .map(([dx, dy, s], i) =>
          `<circle cx="${(cx + dx * (r + 8)).toFixed(1)}" cy="${(cy + dy * (r + 8)).toFixed(1)}" r="${s}" fill="${i % 2 ? '#ffffff' : accent}" opacity="0.9"/>`)
        .join('\n  ')
    : '';
  return `${defs}
${glow}
  ${glitter}
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#med)" stroke="${accent}" stroke-opacity="${treatment === 'radiant' ? '0.9' : '0.7'}" stroke-width="${treatment === 'radiant' ? '2.5' : '2'}"/>
${gloss}
${sheen}
${iconG}`;
}

export const CARD_W = 600;
export const CARD_H = 340;

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const SANS = 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif';

/** Gera o SVG do card (string). Determinístico — testável sem DOM. */
export function buildShareSvg(data: ShareCardData): string {
  const { colors } = data;
  const title = escapeXml(data.title);
  const icon = escapeXml(data.icon);
  const app = escapeXml(data.appName);
  const subtitle = data.subtitle ? escapeXml(data.subtitle) : '';
  const userName = data.userName ? escapeXml(data.userName) : '';
  const eyebrow = escapeXml(data.eyebrow ?? '');
  const hasAvatar = !!data.avatarDataUrl;

  // ── Cabeçalho ──────────────────────────────────────────────────────────
  const nameX = hasAvatar ? 104 : 40;
  let header: string;
  if (userName) {
    header = `${hasAvatar ? `
  <clipPath id="av"><circle cx="66" cy="54" r="25"/></clipPath>
  <circle cx="66" cy="54" r="26" fill="none" stroke="${colors.accent}" stroke-width="2"/>
  <image href="${data.avatarDataUrl}" x="41" y="29" width="50" height="50" clip-path="url(#av)" preserveAspectRatio="xMidYMid slice"/>` : ''}
  <text x="${nameX}" y="50" font-family="${SANS}" font-weight="700" font-size="22" fill="${colors.fg}">${userName}</text>
  ${eyebrow ? `<text x="${nameX}" y="72" font-family="${SANS}" font-size="12" fill="${colors.muted}" letter-spacing="1.5">${eyebrow}</text>` : ''}`;
  } else if (eyebrow) {
    header = `  <text x="40" y="58" font-family="${SANS}" font-size="13" fill="${colors.muted}" letter-spacing="1.5">${eyebrow}</text>`;
  } else {
    header = `  <text x="40" y="64" font-family="${SANS}" font-size="34">${icon}</text>`;
  }

  // ── Herói central ──────────────────────────────────────────────────────
  let hero: string;
  if (data.big !== undefined) {
    const big = escapeXml(data.big);
    const size = big.length > 3 ? 108 : 132;
    hero = `  <text x="${CARD_W / 2}" y="215" text-anchor="middle" font-family="${SANS}" font-weight="800" font-size="${size}" fill="${colors.accent}">${big}</text>`;
  } else if (data.iconSvg) {
    hero = medallion(CARD_W / 2, 162, 58, colors.accent, data.iconSvg, data.treatment ?? 'flat');
  } else {
    hero = `  <text x="${CARD_W / 2}" y="200" text-anchor="middle" font-family="${SANS}" font-size="120">${icon}</text>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${CARD_H}" viewBox="0 0 ${CARD_W} ${CARD_H}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${colors.bg}"/>
      <stop offset="1" stop-color="${colors.accent}" stop-opacity="0.25"/>
    </linearGradient>
  </defs>
  <rect width="${CARD_W}" height="${CARD_H}" rx="24" fill="url(#bg)"/>
  <rect x="8" y="8" width="${CARD_W - 16}" height="${CARD_H - 16}" rx="18" fill="none" stroke="${colors.accent}" stroke-opacity="0.5" stroke-width="2"/>
${header}
${hero}
  <text x="${CARD_W / 2}" y="272" text-anchor="middle" font-family="${SANS}" font-weight="600" font-size="28" fill="${colors.fg}">${title}</text>
  ${subtitle ? `<text x="${CARD_W / 2}" y="300" text-anchor="middle" font-family="${SANS}" font-size="18" fill="${colors.muted}">${subtitle}</text>` : ''}
  <text x="${CARD_W - 40}" y="${CARD_H - 26}" text-anchor="end" font-family="${SANS}" font-weight="700" font-size="20" fill="${colors.muted}">${app}</text>
</svg>`;
}

// ─── Cartão de perfil (ofensiva + fruteira de medalhas) ────────────────────
// "Cartão de general": foto + nome, o número gigante da ofensiva com fogo, e
// TODAS as conquistas como medalhinhas tingidas pelo tier. Privacidade igual:
// nunca horário/empresa/saldo — só ofensiva e conquistas.

export const PROFILE_W = 640;
export const PROFILE_H = 480;

export interface ProfileMedal {
  color: string; // cor do tier (prestígio)
  iconSvg: string; // ícone Lucide da trilha (markup interno 24x24)
}

export interface ProfileCardData {
  appName: string;
  streak: number; // dias da ofensiva
  streakLabel: string; // "dias de ponto em dia"
  flameSvg: string; // ícone da chama (injetado pela apresentação)
  userName?: string;
  avatarDataUrl?: string; // foto como data: URI (nunca URL remota)
  medals: ProfileMedal[]; // já ordenadas (mais prestigiosas primeiro)
  medalTotal: number; // total conquistado (pode exceder o exibido)
  colors: CardColors;
}

/** Iniciais (até 2) do nome, pra avatar sem foto. */
function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  const first = parts[0][0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase();
}

/** Medalha 2D chapada: disco sólido na cor do tier + ícone branco + aro sutil.
 * Sem domo/reflexo/vidro — plano e limpo, que é o que renderiza bem numa imagem
 * estática. O prestígio vem só da COR do tier. */
function smallMedal(cx: number, cy: number, r: number, color: string, iconSvg: string): string {
  const s = (r * 1.05) / 24; // ícone 24x24 ocupa ~metade do disco (folga na borda)
  const iconG = `<g transform="translate(${cx},${cy}) scale(${s.toFixed(3)}) translate(-12,-12)" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${iconSvg}</g>`;
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}"/>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#ffffff" stroke-opacity="0.18" stroke-width="1"/>
  ${iconG}`;
}

/** SVG do cartão de perfil. Determinístico — testável sem DOM. */
export function buildProfileSvg(data: ProfileCardData): string {
  const { colors } = data;
  const app = escapeXml(data.appName);
  const streak = escapeXml(String(data.streak));
  const label = escapeXml(data.streakLabel);
  const userName = data.userName ? escapeXml(data.userName) : '';
  const hasAvatar = !!data.avatarDataUrl;
  const cx = PROFILE_W / 2;

  // ── Cabeçalho: avatar (foto/iniciais) + nome + eyebrow ──────────────────
  const avA = { x: 58, y: 60, r: 32 };
  let avatar: string;
  if (hasAvatar) {
    avatar = `<clipPath id="pav"><circle cx="${avA.x}" cy="${avA.y}" r="${avA.r}"/></clipPath>
  <image href="${data.avatarDataUrl}" x="${avA.x - avA.r}" y="${avA.y - avA.r}" width="${avA.r * 2}" height="${avA.r * 2}" clip-path="url(#pav)" preserveAspectRatio="xMidYMid slice"/>
  <circle cx="${avA.x}" cy="${avA.y}" r="${avA.r}" fill="none" stroke="${colors.accent}" stroke-width="2.5"/>`;
  } else {
    // Avatar 2D chapado (mesma linguagem das medalhas) — disco cheio na cor de
    // destaque com conteúdo branco e aro sutil.
    const ini = escapeXml(initials(userName));
    avatar = `<circle cx="${avA.x}" cy="${avA.y}" r="${avA.r}" fill="${colors.accent}"/>
  <circle cx="${avA.x}" cy="${avA.y}" r="${avA.r}" fill="none" stroke="#ffffff" stroke-opacity="0.25" stroke-width="1.5"/>
  ${ini
      ? `<text x="${avA.x}" y="${avA.y + 8}" text-anchor="middle" font-family="${SANS}" font-weight="700" font-size="24" fill="#ffffff">${ini}</text>`
      : `<g transform="translate(${avA.x},${avA.y}) scale(1.5) translate(-12,-12)" fill="#ffffff">${data.flameSvg}</g>`}`;
  }
  const nameX = 108;
  const header = `${avatar}
  <text x="${nameX}" y="54" font-family="${SANS}" font-weight="700" font-size="25" fill="${colors.fg}">${userName || app}</text>
  <text x="${nameX}" y="80" font-family="${SANS}" font-size="12.5" fill="${colors.accent}" letter-spacing="2">OFENSIVA DE PONTO</text>`;

  // ── Herói: chama flamejante + número gigante + rótulo ───────────────────
  const numSize = streak.length >= 4 ? 82 : streak.length === 3 ? 100 : 118;
  const flameScale = 2.3;
  const flameY = 150;
  const hero = `  <g transform="translate(${cx},${flameY})">
    <g filter="url(#fglow)" transform="scale(${flameScale}) translate(-12,-12)" fill="#ff6a2c" opacity="0.7">${data.flameSvg}</g>
    <g transform="scale(${flameScale}) translate(-12,-12)" fill="url(#fire)">${data.flameSvg}</g>
  </g>
  <text x="${cx}" y="272" text-anchor="middle" font-family="${SANS}" font-weight="800" font-size="${numSize}" fill="url(#fire)">${streak}</text>
  <text x="${cx}" y="312" text-anchor="middle" font-family="${SANS}" font-weight="600" font-size="24" fill="${colors.fg}">${label}</text>`;

  // ── Fruteira de medalhas ────────────────────────────────────────────────
  const MAX = 30;
  const shown = data.medals.slice(0, MAX);
  const overflow = data.medalTotal - shown.length;
  const r = 15;
  const pitch = 36;
  let rack: string;
  if (shown.length === 0) {
    rack = `  <text x="${cx}" y="404" text-anchor="middle" font-family="${SANS}" font-size="16" fill="${colors.muted}">Suas conquistas aparecerão aqui</text>`;
  } else {
    const rowsCount = Math.min(2, Math.ceil(shown.length / 15));
    const perRow = Math.ceil(shown.length / rowsCount);
    const rowTop = rowsCount === 1 ? 396 : 378;
    const medalsSvg = shown
      .map((m, i) => {
        const row = Math.floor(i / perRow);
        const col = i % perRow;
        const n = Math.min(perRow, shown.length - row * perRow);
        const mx = cx - ((n - 1) * pitch) / 2 + col * pitch;
        const my = rowTop + row * 40;
        return smallMedal(mx, my, r, m.color, m.iconSvg);
      })
      .join('\n  ');
    const overflowSvg = overflow > 0
      ? `<text x="${cx}" y="${rowTop + (rowsCount - 1) * 40 + 40}" text-anchor="middle" font-family="${SANS}" font-size="13" fill="${colors.muted}">+${overflow} conquistas</text>`
      : '';
    rack = `  ${medalsSvg}\n  ${overflowSvg}`;
  }
  const rackLabel = `  <text x="40" y="350" font-family="${SANS}" font-weight="600" font-size="12" fill="${colors.muted}" letter-spacing="2">MINHAS CONQUISTAS · ${data.medalTotal}</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PROFILE_W}" height="${PROFILE_H}" viewBox="0 0 ${PROFILE_W} ${PROFILE_H}">
  <defs>
    <linearGradient id="fire" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffd27a"/>
      <stop offset="0.5" stop-color="#ff8a3c"/>
      <stop offset="1" stop-color="#ff5a2c"/>
    </linearGradient>
    <radialGradient id="heroGlow" cx="50%" cy="44%" r="58%">
      <stop offset="0" stop-color="#ff7a3c" stop-opacity="0.38"/>
      <stop offset="1" stop-color="#ff7a3c" stop-opacity="0"/>
    </radialGradient>
    <filter id="fglow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="6"/></filter>
  </defs>
  <rect width="${PROFILE_W}" height="${PROFILE_H}" rx="28" fill="${colors.bg}"/>
  <ellipse cx="${cx}" cy="205" rx="330" ry="200" fill="url(#heroGlow)"/>
  <rect x="8" y="8" width="${PROFILE_W - 16}" height="${PROFILE_H - 16}" rx="22" fill="none" stroke="${colors.accent}" stroke-opacity="0.7" stroke-width="2"/>
${header}
${hero}
  <line x1="40" y1="332" x2="${PROFILE_W - 40}" y2="332" stroke="${colors.accent}" stroke-opacity="0.25" stroke-width="1.5"/>
${rackLabel}
${rack}
  <text x="${PROFILE_W - 40}" y="${PROFILE_H - 26}" text-anchor="end" font-family="${SANS}" font-weight="700" font-size="20" fill="${colors.muted}">${app}</text>
</svg>`;
}
