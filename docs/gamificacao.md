# Gamificação — Conquistas, Ofensivas e Compartilhamento

> Spec de design. Escrito antes da implementação. As âncoras `arquivo:linha` refletem
> o código no momento da investigação — reconfirmar ao implementar.

## 1. Objetivo

Aumentar engajamento e pontualidade transformando ações repetitivas (bater ponto,
preencher timesheet, responder Insi X) em progresso visível, com **ofensivas**
(streaks), **conquistas** (badges) e **cards compartilháveis**. Inspiração direta:
ofensivas do Duolingo (aversão à perda) temperadas com rede anti-abandono (marcos
cumulativos que nunca resetam).

## 2. Princípios

1. **Aversão à perda com rede.** Ofensiva puxa pelo "não quero perder N dias", mas
   sempre há uma trilha cumulativa que nunca zera — o modo de falha nº1 desses apps é
   o streak único que, ao quebrar, mata a retenção.
2. **Privacidade primeiro.** É dado de trabalho. Nada sai do dispositivo: cards são
   gerados 100% localmente e **nunca** exibem horário de batida, empresa, centro de
   custo ou saldo de banco de horas.
3. **Só gamificar o que o usuário controla.** Nada de selo por "timesheet aprovado"
   (depende do gestor). Frustra premiar o que a pessoa não decide.
4. **Adicionar selo é dado, não código.** Registro declarativo de trilhas (ver §4).

## 3. Restrições do código que moldam o design (evidência)

- **Histórico é podado a 7 dias** (`manualPunches`, `DISPLAY_DAYS=7`) e apagado no
  fechamento de período. → Não dá pra recalcular streak do histórico. **Todo estado de
  gamificação é agregado próprio**, atualizado evento-a-evento, em chave nova.
- **Feriado não existe no código** (grep `feriado`/`holiday` = 0). → Ofensiva pura
  quebraria injustamente em feriado/ponte. Exige rede de segurança (freeze + folga).
- **Timesheet não tem timestamp por entrada** — `status.date` da API é descartado no
  mapeamento (`timesheet-provider.ts:178`). → Pontualidade "≤24h" **não é mensurável
  no timesheet**; usar "período zerado".
- **Insi X guarda só a última resposta** (`insiXState`, sem histórico) e a conclusão é
  detectada por heurística de URL (`/engagement/survey/finish`, `background.ts:156`).
  → Streak semanal exige persistir histórico próprio; detecção tem falso-negativo
  possível se a plataforma mudar a URL.

## 4. Arquitetura

Motor genérico + **registro declarativo de trilhas**. Cada trilha é dado:

```ts
type Trilha = {
  id: string
  tipo: 'streak' | 'counter' | 'periodic'
  cadencia: 'diaria' | 'semanal' | 'periodo'
  buildFlag: keyof BuildFlags        // gating por preset
  freeze?: boolean                    // aplica rede de freeze?
  selos: { marco: number; nome: string; icone: string }[]
}
```

- **Motor** (`lib/domain/achievements-engine.ts`, domínio puro e testável): funções sem
  side-effect — `onEvento(trilha, data, ctx)`, `onViradaDia(hoje)`,
  `onFechamentoPeriodo(periodo)`. Cobertura unitária (o repo já testa `calc-hour-bank`).
- **Gatilhos:**
  - Avançar: `chrome.storage.onChanged` em `punchSuccessTs` / `manualPunches` /
    `insiXState` / `tsMutationTs` (todos já existem no repo).
  - Detectar falha: `chrome.alarms` diário na virada (permissão `alarms` já em
    `wxt.config.ts`).
  - Período: hook em `checkAndClosePeriod` (`manage-period.ts`) e no período fiscal
    26→25 (`timesheet-period.ts`).

## 5. Modelo de dados (`chrome.storage.local`, chave `achievements`)

```ts
{
  version: 1,
  // Ponto (Punchy)
  punchStreak:       { current, longest, lastCompleteDate, freezes, freezeProgress },
  punctualityStreak: { current, longest, lastOnTimeDate },
  perfectPeriod:     { currentStreak, longest, totalCount, currentPeriodClean },
  totals:            { completeDays, filledEntries },   // nunca resetam
  // Insi X (semanal)
  insiX:             { weekStreak, longest, respondedWeeks: string[], earlyStreak },
  // Timesheet (Insi)
  tsZeroStreak:      { current, longest, totalZeroPeriods },
  // Comum
  unlocked:          { [seloId]: unlockedTs },
  offDays:           string[]   // 'YYYY-MM-DD' feriado/ponte marcado pelo usuário
}
```

`currentPeriodClean` começa `true` a cada período; vira `false` no 1º dia útil
incompleto. Não depende do histórico podado.

## 6. Regras das mecânicas

### Dia válido (ponto)
Os **4 pontos** completos (`entrada, almoco, volta, saida`). 1–3 pontos não avança a
ofensiva; dia útil terminando parcial = falha.

### Freeze (estilo Duolingo)
- Ganha **+1 a cada 7 dias completos**, teto **2** acumulados.
- Na virada, dia útil esperado incompleto (não fim de semana, não folga): tem freeze →
  consome 1, ofensiva preservada, dia "congelado"; sem freeze → ofensiva zera.
- Fim de semana já ignorado (`weekdaysOnly` + `isWeekend`). Feriado/ponte → folga
  manual (`offDays`).

### Período Perfeito (mais rígido que a ofensiva)
O mês só é perfeito se **todos** os dias úteis esperados tiveram os 4 pontos **sem usar
freeze**. Freeze salva a ofensiva mas suja o mês. Folga marcada não conta contra.
Contagem **consecutiva** (prestígio) + **acumulada** (nunca zera).

## 7. Catálogo de selos por trilha

### 🟢 Punchy / Ponto
| Trilha | Marcos | Tipo |
|---|---|---|
| 🔥 Ofensiva de ponto | 3, 7, 14, 30, 60, 100, 180, 365 dias | streak (com freeze) |
| ⏱️ Pontualidade | 5, 15, 30 dias preenchendo ≤24h | streak |
| 🗓️ Período Perfeito | 1, 3, 6, 12, 24, 36 meses (consec.+acum.) | periodic |
| 🏅 Marcos totais | 10, 50, 100, 250, 500 dias completos | counter (nunca reseta) |

### 🔵 Insi / Insi X (semanal, quarta)
| Trilha | Marcos | Sinal |
|---|---|---|
| 🗳️ Insi X em dia | 4, 12, 26, 52 semanas seguidas | `insiXState` (histórico próprio) |
| ⚡ Adiantado | respondeu na terça, em streak | `lastRespondedAt` no dia 2 |
| 📊 Voz ativa | 10, 25, 50 respostas totais | counter |

### 🔵 Insi / Timesheet Meta
| Trilha | Marcos | Sinal |
|---|---|---|
| ✅ Timesheet zerado | período fiscal (26→25) sem `PENDING && !observation` | contagem de pendências |
| 📈 Em dia sempre | 3, 6, 12 períodos zerados seguidos | periodic streak |
| 📝 Apontador | 10, 50, 100 entradas preenchidas | counter (`updateEntry ok`) |

## 8. Card compartilhável

- **Geração 100% local:** template SVG → rasteriza pra PNG via `<canvas>` (`toBlob`).
  Sem `html2canvas` (bundle/quirks). Crisp em qualquer resolução.
- **Temável por preset:** lê `APP_NAME` + `THEME` das build-flags → card com a cara do
  Punchy ou da Insi, sem hardcode.
- **Privacidade:** mostra só ofensiva/selo + marca do app + frase. **Nunca** horário,
  empresa, centro de custo ou saldo.
- **Cobertura v1:** card de ofensiva atual + card por conquista desbloqueada (mesmo
  template parametrizado).
- **Compartilhar (progressive enhancement):** copiar imagem (`ClipboardItem` PNG) →
  baixar PNG (fallback universal) → `navigator.share({files})` quando suportado.
- **Gatilhos de UI:** botão em cada conquista na aba Conquistas + no Toast de
  celebração pós-4º-ponto (pico emocional = maior conversão de share).

## 9. UI e pontos de injeção

- Nova aba **Conquistas** no side panel (tabs `'ponto' | 'timesheet'` já extensíveis,
  `SidePanelApp.tsx:14`).
- **Toast** + **ProgressBar** de celebração no popup ao completar (componentes já
  existem em `lib/presentation/components/`).
- Marcar folga (feriado/ponte) a partir da aba Conquistas.

## 10. Feature gating

Flag `ENABLE_ACHIEVEMENTS` nos dois presets JSON (`presets/punchy.json`,
`presets/insi.json`), exportada em `lib/domain/build-flags.ts`. Cada trilha declara seu
`buildFlag`: ponto → Punchy; Insi X + timesheet → Insi. Motor é build-agnostic.

## 11. Riscos e limitações conhecidas

- **Insi X por heurística de URL** — se TeamCulture mudar `/engagement/survey/finish`, a
  resposta não é marcada (falso-negativo). Streak semanal herda isso. Mitigar: log +
  tolerância de 1 semana pulada (freeze semanal).
- **Timesheet sem pontualidade ≤24h** — decisão: usar "período zerado". Reabrir só se
  re-mapear `status.date` (custo/semântica a apurar).
- **Histórico podado** — nunca recalcular do histórico; agregado é fonte da verdade.
- **Dois conceitos de período** — banco de horas (`closingDay`) ≠ fiscal timesheet
  (26→25). Período Perfeito (ponto) usa `closingDay`; Timesheet zerado usa fiscal.

## 12. Fases de entrega

1. **Motor + registro + storage + testes** (sem UI) — valida streak/freeze/periódico.
2. **Gatilhos** — `onChanged` + alarm de virada + hook de fechamento de período.
3. **UI Conquistas** — aba + toast de celebração.
4. **Folga manual** — marcar feriado/ponte (`offDays`).
5. **Card compartilhável** — SVG→PNG (ofensiva + conquista) + share.
6. **Trilhas Insi** — Insi X (histórico semanal) + Timesheet zerado, mesmo motor.

> v1 = cross-build completo (todas as fases). Implementação em branch + PR
> (`master` não aceita commit direto).

## 13. Decisões travadas

- Dia válido = 4 pontos. Freeze +1/7 dias, teto 2. Ofensiva de ponto + pontualidade
  ≤24h (só ponto) + Período Perfeito consecutivo+acumulado + marcos cumulativos.
- Card: ofensiva + conquistas, local, temável, sem dado sensível.
- Insi X (semanal) + Timesheet zerado, tudo na v1.
