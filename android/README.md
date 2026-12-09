# APK — Bater Ponto (Senior)

Um botão que registra o ponto direto pela API do Senior, sem depender do front do Senior X.
Mesmo fluxo do `SeniorPunchRegistrar` do plugin: `getEmployeeClockingConfigQuery` e depois `clockingEventImportByBrowser`.

- **Login:** WebView com o SSO da Insi. O app guarda o bearer que a SPA envia para `platform.senior.com.br`.
- **Token expirado (401):** o app reabre o login. Depois de entrar, toque em BATER PONTO de novo.
- **Rede caiu no meio do envio:** o app NÃO tenta de novo, porque o ponto pode ter entrado. Confira no Senior.

## Batida automática

Liga no switch da tela (seg a sex). Um alarme por vez, para a próxima batida:

- Ao disparar, relê as batidas de hoje no servidor (qualquer origem: app, plugin, web) e só bate se a
  contagem for a da posição (entrada = 0, almoço = 1, volta = 2, saída = 3). Bateu manual? A contagem
  mudou, ele não bate e recalcula o próximo horário em cima do horário real.
- Horários: entrada e almoço vêm da config; volta = almoço real + duração; saída completa a jornada
  em cima do trabalhado de fato. Variação de 1 a 8 min, mesmas regras do plugin.
- Passou mais de 20 min do horário (celular desligado, sem rede): não bate sozinho, notifica.
- Login expirado: notifica e para até você entrar de novo.
- O botão manual bate no minuto exato e mostra antes quantas batidas já existem hoje.

Não sabe de feriado nem férias: desligue o switch nesses dias.

## Lembrete Insi X

Notificação **sem som**, no máximo 1 vez por dia, na terça (prévia) e na quarta, depois da 1ª batida
do dia, enquanto a semana não foi respondida. Tocar abre a pesquisa; "Já respondi" silencia até a
semana seguinte. É conferido nos alarmes da batida automática e ao abrir o app.

## Build

```sh
cd android
echo "sdk.dir=$HOME/Library/Android/sdk" > local.properties
./gradlew testDebugUnitTest assembleDebug
# APK: app/build/outputs/apk/debug/app-debug.apk
adb install -r app/build/outputs/apk/debug/app-debug.apk
```
