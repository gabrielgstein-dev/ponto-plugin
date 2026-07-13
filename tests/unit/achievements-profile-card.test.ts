import { describe, it, expect } from 'vitest';
import { buildProfileSvg, PROFILE_W, PROFILE_H, type ProfileCardData, type ProfileMedal } from '../../lib/domain/achievements/share-card';

const colors = { bg: '#000', fg: '#fff', accent: '#7c5cff', muted: '#999' };
const medal = (color = '#cf9a1e'): ProfileMedal => ({ color, iconSvg: '<path d="M1 1"/>' });

function data(over: Partial<ProfileCardData> = {}): ProfileCardData {
  return {
    appName: 'Punchy',
    streak: 127,
    streakLabel: 'dias de ponto em dia',
    flameSvg: '<path d="M8 2z"/>',
    medals: [medal(), medal('#a56b30'), medal('#d64d8a')],
    medalTotal: 3,
    colors,
    ...over,
  };
}

// nº de medalhas = nº de ícones brancos traço-2 (exclusivo do medalhão de medalha)
const glints = (svg: string) => (svg.match(/stroke="#ffffff" stroke-width="2"/g) ?? []).length;

describe('buildProfileSvg', () => {
  it('gera SVG com as dimensões do cartão de perfil', () => {
    const svg = buildProfileSvg(data());
    expect(svg).toContain('<svg');
    expect(svg).toContain(`width="${PROFILE_W}"`);
    expect(svg).toContain(`height="${PROFILE_H}"`);
  });

  it('mostra ofensiva (número), rótulo e app', () => {
    const svg = buildProfileSvg(data());
    expect(svg).toContain('>127<');
    expect(svg).toContain('dias de ponto em dia');
    expect(svg).toContain('Punchy');
    expect(svg).toContain('OFENSIVA DE PONTO');
  });

  it('desenha uma medalha por conquista + total no rótulo', () => {
    const svg = buildProfileSvg(data());
    expect(glints(svg)).toBe(3);
    expect(svg).toContain('MINHAS CONQUISTAS · 3');
  });

  it('medalhas são sólidas: sem vidro/halo (nenhum blur de tier)', () => {
    const svg = buildProfileSvg(data());
    expect(svg).not.toContain('url(#mglow)'); // sem halo borrado
    expect(svg).not.toContain('backdrop'); // sem glassmorphism
    // cada medalha é um disco cheio na cor do tier
    expect(svg).toContain('fill="#cf9a1e"');
    expect(svg).toContain('fill="#d64d8a"');
  });

  it('reduz a fonte do número conforme os dígitos', () => {
    expect(buildProfileSvg(data({ streak: 5 }))).toContain('font-size="118"');
    expect(buildProfileSvg(data({ streak: 100 }))).toContain('font-size="100"');
    expect(buildProfileSvg(data({ streak: 3650 }))).toContain('font-size="82"');
  });

  it('foto: <image> só quando há avatarDataUrl; senão iniciais do nome', () => {
    const withPhoto = buildProfileSvg(data({ userName: 'Gabriel Stein', avatarDataUrl: 'data:image/png;base64,AAAA' }));
    expect(withPhoto).toContain('<image');
    expect(withPhoto).toContain('data:image/png;base64,AAAA');

    const noPhoto = buildProfileSvg(data({ userName: 'Gabriel Stein' }));
    expect(noPhoto).not.toContain('<image');
    expect(noPhoto).toContain('>GS<'); // iniciais
    expect(noPhoto).toContain('Gabriel Stein');
  });

  it('sem nome cai no nome do app no cabeçalho', () => {
    const svg = buildProfileSvg(data({ userName: undefined }));
    expect(svg).toContain('>Punchy<');
  });

  it('exibe no máximo 30 medalhas e sinaliza "+N conquistas"', () => {
    const many = Array.from({ length: 42 }, () => medal());
    const svg = buildProfileSvg(data({ medals: many, medalTotal: 42 }));
    expect(glints(svg)).toBe(30);
    expect(svg).toContain('+12 conquistas');
    expect(svg).toContain('MINHAS CONQUISTAS · 42');
  });

  it('sem conquistas mostra o placeholder (caminho vazio)', () => {
    const svg = buildProfileSvg(data({ medals: [], medalTotal: 0 }));
    expect(glints(svg)).toBe(0);
    expect(svg).toContain('Suas conquistas aparecerão aqui');
  });

  it('escapa XML no nome pra não quebrar o SVG (caminho de erro)', () => {
    const svg = buildProfileSvg(data({ userName: 'Ana & <b>' }));
    expect(svg).toContain('Ana &amp; &lt;b&gt;');
    expect(svg).not.toContain('<b>');
  });
});
