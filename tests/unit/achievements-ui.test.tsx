import { describe, it, expect, vi } from 'vitest';
import { render, renderHook, screen, waitFor, act } from '@testing-library/react';

vi.mock('../../lib/domain/build-flags', () => ({
  ENABLE_MANUAL_PUNCH: true,
  ENABLE_META_TIMESHEET: false,
  APP_NAME: 'Punchy',
}));

import { useAchievements } from '../../lib/presentation/hooks/useAchievements';
import {
  AchievementCelebration,
  celebrationMessage,
} from '../../lib/presentation/components/achievements/AchievementCelebration';
import { AchievementsPanel, nextMarco } from '../../lib/presentation/components/achievements/AchievementsPanel';
import { streakCardData, seloCardData } from '../../lib/presentation/achievements/share';
import { LUCIDE, iconSvgForSelo, tierColorForSelo, tierTreatment, TIER_COLORS } from '../../lib/presentation/achievements/icons';
import { TRILHAS } from '../../lib/domain/achievements/registry';
import { createInitialState } from '../../lib/domain/achievements/engine';
import { ACHIEVEMENTS_KEY } from '../../lib/application/achievements-store';
import { mockStorageGet, triggerStorageChange } from '../setup/chrome-mock';

describe('useAchievements', () => {
  it('carrega o estado e reage a mudanças na chave achievements', async () => {
    const { result } = renderHook(() => useAchievements());
    await waitFor(() => expect(result.current.state).not.toBeNull());
    expect(result.current.state?.completeDays.total).toBe(0);

    const updated = { ...createInitialState(), completeDays: { total: 7 } };
    mockStorageGet.mockResolvedValue({ [ACHIEVEMENTS_KEY]: updated });
    act(() => triggerStorageChange({ achievements: { oldValue: undefined, newValue: updated } }));
    await waitFor(() => expect(result.current.state?.completeDays.total).toBe(7));
  });

  it('ignora mudanças de outra área ou de outra chave', async () => {
    const { result } = renderHook(() => useAchievements());
    await waitFor(() => expect(result.current.state).not.toBeNull());
    mockStorageGet.mockResolvedValue({ [ACHIEVEMENTS_KEY]: { ...createInitialState(), completeDays: { total: 99 } } });
    act(() => triggerStorageChange({ outraChave: { newValue: 1 } })); // chave irrelevante
    act(() => triggerStorageChange({ achievements: { newValue: 1 } }, 'sync')); // área errada
    // não recarregou → segue 0
    expect(result.current.state?.completeDays.total).toBe(0);
  });
});

describe('celebrationMessage', () => {
  it('1 selo → mensagem com nome; vários → contagem; desconhecido/vazio → null', () => {
    expect(celebrationMessage(['ponto-ofensiva-3'])).toContain('Conquista');
    expect(celebrationMessage(['ponto-ofensiva-3', 'ponto-ofensiva-7'])).toContain('2 novas conquistas');
    expect(celebrationMessage(['id-que-nao-existe'])).toBeNull();
    expect(celebrationMessage([])).toBeNull();
  });
});

describe('AchievementCelebration', () => {
  it('mostra toast quando há sinal de desbloqueio no storage', async () => {
    mockStorageGet.mockResolvedValue({ achievementUnlockedIds: ['ponto-ofensiva-7'] });
    render(<AchievementCelebration />);
    await waitFor(() => expect(screen.getByText(/Conquista:/)).toBeInTheDocument());
  });

  it('não mostra nada sem sinal', async () => {
    mockStorageGet.mockResolvedValue({});
    const { container } = render(<AchievementCelebration />);
    await waitFor(() => expect(container).toBeTruthy());
    expect(container.querySelector('.toast')).toBeNull();
  });
});

describe('nextMarco', () => {
  it('retorna o próximo marco acima do valor, ou null se todos alcançados', () => {
    const trilha = TRILHAS.find((t) => t.id === 'ponto-ofensiva')!;
    expect(nextMarco(trilha, 0)).toBe(3);
    expect(nextMarco(trilha, 3)).toBe(7);
    expect(nextMarco(trilha, 999)).toBeNull();
  });
});

describe('AchievementsPanel', () => {
  it('mostra loading e depois a hero + trilhas de ponto', async () => {
    mockStorageGet.mockResolvedValue({});
    render(<AchievementsPanel />);
    expect(screen.getByText(/Carregando conquistas/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/dias de ponto em dia/)).toBeInTheDocument());
    expect(screen.getByText('Compartilhar ofensiva')).toBeInTheDocument();
    expect(screen.getByText('Marcar hoje como folga')).toBeInTheDocument();
    // pelo menos um selo da ofensiva de ponto renderizado
    expect(screen.getByText('Esquentando')).toBeInTheDocument();
  });
});

describe('share data builders', () => {
  it('streakCardData ajusta singular/plural e tipo', () => {
    expect(streakCardData('ponto', 1).title).toBe('dia de ponto em dia');
    expect(streakCardData('ponto', 5).title).toBe('dias de ponto em dia');
    expect(streakCardData('insix', 1).title).toBe('semana de Insi X');
    expect(streakCardData('insix', 3).title).toBe('semanas de Insi X');
    expect(streakCardData('ponto', 5).appName).toBe('Punchy');
  });

  it('seloCardData usa nome do selo e injeta o ícone Lucide', () => {
    const d = seloCardData({ id: 'ponto-perfeito-12', marco: 12, nome: 'Ano Perfeito', icone: '🏆', iconKey: 'trophy' });
    expect(d.title).toBe('Ano Perfeito');
    expect(d.subtitle).toBe('Conquista desbloqueada');
    expect(d.iconSvg).toBe(LUCIDE.calendarCheck); // ícone da trilha Período Perfeito
    expect(d.big).toBeUndefined(); // selo usa medalhão, não número
    expect(d.colors.accent).toBe(tierColorForSelo('ponto-perfeito-12')); // card tingido pelo tier
  });
});

describe('ícones por conquista', () => {
  it('todo selo tem um iconKey que existe no Lucide', () => {
    for (const t of TRILHAS) {
      for (const s of t.selos) {
        expect(LUCIDE[s.iconKey], `selo ${s.id} → iconKey ${s.iconKey}`).toBeTruthy();
      }
    }
  });

  it('iconSvgForSelo resolve pelo ícone da trilha; fallback pra id desconhecido', () => {
    expect(iconSvgForSelo('ponto-ofensiva-3')).toBe(LUCIDE.flame);
    expect(iconSvgForSelo('ponto-ofensiva-365')).toBe(LUCIDE.flame); // mesma trilha, mesmo ícone
    expect(iconSvgForSelo('ponto-marco-1')).toBe(LUCIDE.fingerprint); // outra trilha, outro ícone
    expect(iconSvgForSelo('id-inexistente')).toBe(LUCIDE.target);
  });

  it('o ícone é o MESMO em toda a trilha (identifica a conquista, não o tier)', () => {
    for (const t of TRILHAS) {
      const keys = new Set(t.selos.map((s) => s.iconKey));
      expect(keys.size, `trilha ${t.id} deveria ter 1 ícone`).toBe(1);
    }
    // trilhas diferentes usam ícones diferentes
    const perTrilha = TRILHAS.map((t) => t.selos[0].iconKey);
    expect(new Set(perTrilha).size).toBe(TRILHAS.length);
  });

  it('tierColorForSelo escala a cor pela posição na trilha', () => {
    expect(tierColorForSelo('ponto-ofensiva-3')).toBe(TIER_COLORS[0]); // bronze
    expect(tierColorForSelo('ponto-ofensiva-365')).toBe(TIER_COLORS[7]); // rosa lendário
    expect(tierColorForSelo('id-inexistente')).toBe(TIER_COLORS[0]);
  });

  it('cores dos tiers de uma trilha são variadas (não monocromático)', () => {
    const cores = TRILHAS.find((t) => t.id === 'ponto-ofensiva')!.selos.map((s) => tierColorForSelo(s.id));
    expect(new Set(cores).size).toBe(cores.length); // toda tier tem cor distinta
  });

  it('toda trilha percorre os 8 tiers (bronze → rosa lendário), 1 selo por cor', () => {
    for (const t of TRILHAS) {
      expect(t.selos.length, `trilha ${t.id}`).toBe(TIER_COLORS.length);
      // marcos estritamente crescentes
      const marcos = t.selos.map((s) => s.marco);
      expect([...marcos].sort((a, b) => a - b)).toEqual(marcos);
      // cada selo cai numa cor de tier distinta, na ordem da escala
      expect(t.selos.map((s) => tierColorForSelo(s.id))).toEqual(TIER_COLORS);
      // e o topo de cada trilha é lendário
      expect(tierTreatment(t.selos[t.selos.length - 1].id)).toBe('legendary');
    }
  });

  it('tierTreatment escala: 1-2 chapado, 3 medalha, 4 vidro, 5-6 radiante, 7+ lendário', () => {
    const of = TRILHAS.find((t) => t.id === 'ponto-ofensiva')!.selos.map((s) => s.id);
    expect(of.map(tierTreatment)).toEqual([
      'flat', 'flat', 'medal', 'glass', 'radiant', 'radiant', 'legendary', 'legendary',
    ]);
    expect(tierTreatment('id-inexistente')).toBe('flat');
  });
});
