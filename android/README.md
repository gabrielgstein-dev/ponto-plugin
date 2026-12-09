# APK — Bater Ponto (Senior)

Um botão que registra o ponto direto pela API do Senior, sem depender do front do Senior X.
Mesmo fluxo do `SeniorPunchRegistrar` do plugin: `getEmployeeClockingConfigQuery` e depois `clockingEventImportByBrowser`.

- **Login:** WebView com o SSO da Insi. O app guarda o bearer que a SPA envia para `platform.senior.com.br`.
- **Token expirado (401):** o app reabre o login. Depois de entrar, toque em BATER PONTO de novo.
- **Rede caiu no meio do envio:** o app NÃO tenta de novo, porque o ponto pode ter entrado. Confira no Senior.

## Build

```sh
cd android
echo "sdk.dir=$HOME/Library/Android/sdk" > local.properties
./gradlew testDebugUnitTest assembleDebug
# APK: app/build/outputs/apk/debug/app-debug.apk
adb install -r app/build/outputs/apk/debug/app-debug.apk
```
