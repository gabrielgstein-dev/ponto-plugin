import { describe, it, expect } from 'vitest';
import { buildShareSvg, CARD_W, CARD_H, type ShareCardData } from '../../lib/domain/achievements/share-card';

const colors = { bg: '#000', fg: '#fff', accent: '#7c5cff', muted: '#999' };

function data(over: Partial<ShareCardData> = {}): ShareCardData {
  return { appName: 'Punchy', icon: '🔥', big: '30', title: 'dias de ponto em dia', colors, ...over };
}

describe('buildShareSvg', () => {
  it('gera um SVG com dimensões do card', () => {
    const svg = buildShareSvg(data());
    expect(svg).toContain('<svg');
    expect(svg).toContain(`width="${CARD_W}"`);
    expect(svg).toContain(`height="${CARD_H}"`);
  });

  it('inclui número, título e nome do app', () => {
    const svg = buildShareSvg(data());
    expect(svg).toContain('>30<');
    expect(svg).toContain('dias de ponto em dia');
    expect(svg).toContain('Punchy');
  });

  it('usa a cor de destaque do tema', () => {
    expect(buildShareSvg(data())).toContain('#7c5cff');
  });

  it('renderiza subtitle só quando fornecido', () => {
    expect(buildShareSvg(data({ subtitle: 'Ofensiva ativa' }))).toContain('Ofensiva ativa');
    expect(buildShareSvg(data())).not.toContain('y="300"');
  });

  it('reduz a fonte quando o número é grande (>3 chars)', () => {
    expect(buildShareSvg(data({ big: '5' }))).toContain('font-size="132"');
    expect(buildShareSvg(data({ big: '3650' }))).toContain('font-size="108"');
  });

  it('escapa XML em título/app pra não quebrar o SVG (caminho de erro)', () => {
    const svg = buildShareSvg(data({ title: 'A & B <c> "d"', appName: "O'Ponto" }));
    expect(svg).toContain('A &amp; B &lt;c&gt; &quot;d&quot;');
    expect(svg).toContain('O&apos;Ponto');
    expect(svg).not.toContain('<c>');
  });

  it('cabeçalho: nome + eyebrow quando fornecidos (e escapa)', () => {
    const svg = buildShareSvg(data({ userName: 'Ana & Cia', eyebrow: 'OFENSIVA DE PONTO' }));
    expect(svg).toContain('Ana &amp; Cia');
    expect(svg).toContain('OFENSIVA DE PONTO');
  });

  it('inclui a foto como <image> só quando há avatarDataUrl', () => {
    const withPhoto = buildShareSvg(data({ userName: 'Ana', avatarDataUrl: 'data:image/png;base64,AAAA' }));
    expect(withPhoto).toContain('<image');
    expect(withPhoto).toContain('data:image/png;base64,AAAA');
    expect(buildShareSvg(data({ userName: 'Ana' }))).not.toContain('<image');
  });

  it('selo: sem big + com iconSvg desenha o medalhão (sem número gigante)', () => {
    const svg = buildShareSvg(data({ big: undefined, iconSvg: '<path d="M1 1"/>', eyebrow: 'CONQUISTA' }));
    expect(svg).toContain('<circle'); // medalhão
    expect(svg).toContain('<path d="M1 1"/>'); // ícone injetado
    expect(svg).not.toContain('>30<'); // não tem o número de ofensiva
    expect(svg).toContain('CONQUISTA');
  });

  it('sem eyebrow nem userName cai no ícone-emoji do cabeçalho', () => {
    const svg = buildShareSvg(data());
    expect(svg).toContain('>🔥<');
  });

  it('medalhão flat (default): sem gradiente nem glow', () => {
    const svg = buildShareSvg(data({ big: undefined, iconSvg: '<path d="M1 1"/>' }));
    expect(svg).not.toContain('radialGradient');
    expect(svg).not.toContain('feGaussianBlur');
  });

  it('medalhão medal (tier 3): ouro polido (sombreado + glint) com ícone branco', () => {
    const svg = buildShareSvg(data({ big: undefined, iconSvg: '<path d="M1 1"/>', treatment: 'medal' }));
    expect(svg).toContain('stroke="#ffffff"'); // ícone branco gravado
    expect(svg).toContain('url(#shade)'); // sombreado metálico (domo)
    expect(svg).toContain('url(#glint)'); // reflexo especular
    expect(svg).not.toContain('feGaussianBlur');
  });

  it('medalhão legendary: no card reaproveita o visual radiant (glow)', () => {
    const svg = buildShareSvg(data({ big: undefined, iconSvg: '<path d="M1 1"/>', treatment: 'legendary' }));
    expect(svg).toContain('feGaussianBlur'); // glow radiant
  });

  it('medalhão glass (tier 4): gradiente radial + reflexo de vidro, sem glow', () => {
    const svg = buildShareSvg(data({ big: undefined, iconSvg: '<path d="M1 1"/>', treatment: 'glass' }));
    expect(svg).toContain('radialGradient');
    expect(svg).toContain('url(#gloss)'); // reflexo de vidro
    expect(svg).not.toContain('feGaussianBlur');
  });

  it('medalhão radiant (tier 5+): glow (blur) + purpurina branca', () => {
    const svg = buildShareSvg(data({ big: undefined, iconSvg: '<path d="M1 1"/>', treatment: 'radiant' }));
    expect(svg).toContain('feGaussianBlur'); // aura/glow
    expect(svg).toContain('fill="#ffffff"'); // purpurina/sheen
  });
});
