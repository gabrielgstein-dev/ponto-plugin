import { useCallback, type CSSProperties } from 'react';
import { ENABLE_MANUAL_PUNCH, ENABLE_META_TIMESHEET } from '../../../domain/build-flags';
import { activeTrilhas } from '../../../domain/achievements/registry';
import type { AchievementsState, Trilha } from '../../../domain/achievements/types';
import { FREEZE_CAP, FREEZE_EARN_EVERY } from '../../../domain/achievements/engine';
import { todayDateStr } from '../../../domain/time-utils';
import { useAchievements } from '../../hooks/useAchievements';
import { setOffDay } from '../../../application/achievements-manager';
import { shareProfile, shareSelo } from '../../achievements/share';
import { LUCIDE, iconSvgForSelo, tierColorForSelo, tierTreatment } from '../../achievements/icons';

export function nextMarco(trilha: Trilha, value: number): number | null {
  for (const s of trilha.selos) if (s.marco > value) return s.marco;
  return null;
}

/** Ícone Lucide inline (markup 24x24 confiável do nosso próprio módulo). */
function SvgIcon({ svg, size = 22 }: { svg: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

function TrilhaRow({ trilha, value, unlocked }: { trilha: Trilha; value: number; unlocked: Record<string, number> }) {
  const next = nextMarco(trilha, value);
  return (
    <div className="achv-trilha">
      <div className="achv-trilha-head">
        <span className="achv-trilha-name">{trilha.nome}</span>
        {next !== null && <span className="achv-trilha-next">{value}/{next}</span>}
      </div>
      <div className="achv-selos">
        {trilha.selos.map((s) => {
          const isUnlocked = unlocked[s.id] !== undefined;
          const color = tierColorForSelo(s.id);
          const treatment = tierTreatment(s.id);
          return (
            <div className="achv-selo-item" key={s.id}>
              <button
                className={`achv-badge ${isUnlocked ? treatment : 'locked'}`}
                style={isUnlocked ? ({ '--c': color } as CSSProperties) : undefined}
                title={isUnlocked ? `Compartilhar: ${s.nome}` : `${s.nome} — bloqueado`}
                disabled={!isUnlocked}
                onClick={() => { if (isUnlocked) void shareSelo(s); }}
              >
                {isUnlocked && treatment === 'radiant' && (
                  <>
                    <span className="achv-aura" aria-hidden="true" />
                    <span className="achv-glitter" aria-hidden="true">
                      <span className="p p1" /><span className="p p2" /><span className="p p3" /><span className="p p4" /><span className="p p5" />
                    </span>
                  </>
                )}
                {isUnlocked && treatment === 'legendary' && (
                  <span className="achv-glory" aria-hidden="true">
                    <span className="rays" /><span className="halo" />
                    <span className="mote m1" /><span className="mote m2" /><span className="mote m3" /><span className="mote m4" /><span className="mote m5" />
                  </span>
                )}
                {isUnlocked && (treatment === 'glass' || treatment === 'medal') && (
                  <span className="achv-shine" aria-hidden="true" />
                )}
                {isUnlocked && <span className="achv-badge-icon"><SvgIcon svg={iconSvgForSelo(s.id)} size={22} /></span>}
              </button>
              <span className="achv-selo-name">{s.nome}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Hero({ state }: { state: AchievementsState }) {
  // Ponto existe nos dois builds (manual no Punchy, Senior no Insi) — a
  // ofensiva de dias de ponto é sempre o herói.
  const current = state.punchStreak.current;
  const share = useCallback(() => {
    void shareProfile(state);
  }, [state]);
  const toNextFreeze = FREEZE_EARN_EVERY - (state.punchStreak.freezeProgress % FREEZE_EARN_EVERY);
  return (
    <div className="achv-hero">
      <div className="achv-hero-num">
        <span style={{ color: '#ff7a3c', display: 'inline-flex' }}><SvgIcon svg={LUCIDE.flame} size={34} /></span>
        {current}
      </div>
      <div className="achv-hero-label">{current === 1 ? 'dia de ponto em dia' : 'dias de ponto em dia'}</div>
      <div className="achv-hero-freeze">
        ❄️ {state.punchStreak.freezes}/{FREEZE_CAP} · próximo freeze em {toNextFreeze} dia(s)
      </div>
      <button className="achv-share-btn" onClick={share}>Compartilhar ofensiva</button>
    </div>
  );
}

export function AchievementsPanel() {
  const { state } = useAchievements();
  const markOff = useCallback(() => { void setOffDay(todayDateStr(), true); }, []);

  if (!state) return <div className="achv-loading">Carregando conquistas…</div>;

  const trilhas = activeTrilhas({ ENABLE_MANUAL_PUNCH, ENABLE_META_TIMESHEET });
  return (
    <div className="achv-panel">
      <Hero state={state} />
      {trilhas.map((t) => (
        <TrilhaRow key={t.id} trilha={t} value={t.valueOf(state)} unlocked={state.unlocked} />
      ))}
      <button className="achv-offday-btn" onClick={markOff}>
        Marcar hoje como folga
      </button>
    </div>
  );
}
