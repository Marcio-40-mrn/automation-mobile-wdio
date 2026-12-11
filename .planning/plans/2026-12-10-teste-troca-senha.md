# Plano — teste de troca de senha pelo e-mail (`09-troca-senha`)

**Status: IMPLEMENTADO (2026-12-10, aprovado pelo Marcio), só `tsc`; NÃO RODADO (AVD, iOS e CI).**
Build de referência: Android 1.25.0/576 (AVD), Samsung Galaxy S25 Ultra / Android 15 (Remote Access) e iOS no iPhone 17 Pro / iOS 26.3.1 (Remote Access), 2026-12-10.

## Requisito

- Pedido do Marcio (2026-12-09/10): testar "Esqueci a senha" → e-mail → link no navegador do celular → nova
  senha → login no app, no CI, com os 11 aparelhos rodando ao mesmo tempo e **cada aparelho lendo só o link do
  SEU endereço `+`** (sem conflito entre aparelhos).
- Decisões do Marcio (2026-12-10): **spec separado** (não dentro do `04`); **1 conta fixa por aparelho**;
  leitura do e-mail pelo **Apps Script** `link-troca-senha` (`QA_EMAIL_SCRIPT_URL`/`QA_EMAIL_SCRIPT_KEY`);
  **aprovada a diferença Android × iOS no preenchimento do site**; **pedir testID** do campo de e-mail do
  "Esqueci a senha" no iOS; **contas: 12 e-mails fixos (11 do CI + 1 local), criados no AVD**.
  **Mecanismo do Android TROCADO (Marcio, 2026-12-10, depois da validação no S25 Ultra): contexto web do Appium
  (`WEBVIEW_chrome`) no lugar do canal DevTools com `adb forward` + WebSocket.** Com isso sai a decisão do `ws`
  (nada muda no `package.json`). Diferença que fica: Android = contexto web do Appium; iOS = árvore do XCUITest.
- Regras do `REQUIREMENTS.md` tocadas: uma suíte só (if de plataforma dentro do método); mesmo fluxo e mesma
  validação nas duas plataformas (diferença só na tabela); não validar texto; nenhum passo no `wdio.conf.ts`;
  toda mudança de dependência exige run real no Device Farm; nunca declarar `appium`.

## Como funciona hoje

Não existe teste de troca de senha. O que existe e foi provado em 2026-12-10 (spec descartável, apagado):

| Passo | Android (AVD, 576) | iOS (iPhone 17 Pro) |
|---|---|---|
| Abrir o Login | `LoginPage.abrirLogin()` (o `logar()` não achou o `menu-login-button` no 576 — não investigado) | `LoginPage.abrirLogin()` |
| Esqueci a senha | `login-forgot-password` | igual |
| Campo e-mail | `forgot-password-email-input` (testID) | **sem testID**: `Other` `name="E-mail"`; toque no centro + tecla W3C por caractere; conferido pelo `forgot-password-submit` habilitado |
| Enviar | `forgot-password-submit` → "Check your e-mail" (`forgot-password-back-to-login`) | igual; **1º toque perdido, 2º funcionou** |
| Ler o link | Apps Script, 2–3 s | igual, 2 s |
| Abrir o link | `mobile: deepLink` `package: com.android.chrome` | `mobile: deepLink` `bundleId: com.apple.mobilesafari` |
| Preencher o site | página **fora** da árvore do UiAutomator2. AVD: DevTools do Chrome (`adb forward`). **S25 Ultra (Remote Access): `switchContext('WEBVIEW_chrome')` em 5,7–7,1 s, aba achada pela URL, setter nativo do `value` + eventos `input`/`change` + `click()` pelo JS em `input[name=newPassword]` / `newPasswordConfirmation` e no botão "TROCAR SENHA" (`type=submit`). O `setValue` + clique WebDriver NÃO trocou a senha (1 de 1, causa não provada)** | página **na** árvore: 2 `XCUIElementTypeSecureTextField` + botão por label "TROCAR" |
| reCAPTCHA | não bloqueou (AVD 1/1, S25 Ultra 1/1) | não bloqueou (1/1) |
| Resultado no site | vai para `/login/authenticate` | vai para a página de login do site |
| Volta ao app | `activateApp`; Chrome do emulador dá ANR na 1ª abertura (no S25 Ultra não houve) | `activateApp`; banner do Insider (raspadinha) por cima |
| Login com a senha nova | passou (AVD e S25 Ultra) | passou |

Contas no CI hoje: Android recebe `CLIENT_USERS_EMAILS` (CSV, limite de 256 caracteres por variável do Device
Farm); iOS recebe `CLIENT_USER` por run (`testspec-ios.yml` monta o `.env`). O host do Device Farm roda **Node 18**
(tem `fetch`; o contexto web não precisa de WebSocket do nosso lado).

ChromeDriver: **AVD local PROVADO sem configuração nova (2026-12-10)** — capabilities exatas do `wdio.conf.ts` e
Appium com os mesmos argumentos (`--relaxed-security --allow-cors`): `switchContext('WEBVIEW_chrome')` ok em 21 s
(1ª vez), DOM lido; o Appium baixou sozinho o `chromedriver-win64_v158.0.8127.107.exe` para
`~/.appium/.../appium-chromedriver/chromedriver/win` (a `--relaxed-security` libera o download). Device Farm: na
sessão do S25 Ultra o script passou `appium:chromedriverAutodownload: true` por conta própria; sem ela NÃO testado
(o host do CI também sobe com `--relaxed-security`). **O `wdio.conf.ts` não muda (Marcio, 2026-12-10).**

## Como vai funcionar

### 1. Conta por aparelho — tabela fixa de 12 e-mails, contas criadas no AVD (NOVO)
Decisão do Marcio (2026-12-10): **12 contas**, as 11 do CI + **1 local**, usada pelo AVD e pelo iOS Remote Access
(local roda 1 teste por vez, sempre na mesma conta). Uma conta depende só do e-mail, então as 12 são **criadas uma
vez no AVD** (spec descartável só com o cadastro do `04`); o CI não cria conta. Sai o `CADASTRO_EMAIL` e o `04` não muda.

| Aparelho | Chave no código | E-mail |
|---|---|---|
| Galaxy S23 Ultra | modelo `SM-S918` | `mrn.quality.assurance+senha-s23u@gmail.com` |
| Galaxy S23+ | `SM-S916` | `…+senha-s23p@gmail.com` |
| Galaxy S24 Ultra | `SM-S928` | `…+senha-s24u@gmail.com` |
| Galaxy S24+ | `SM-S926` | `…+senha-s24p@gmail.com` |
| Galaxy S25 Ultra | `SM-S938` | `…+senha-s25u@gmail.com` |
| Galaxy S26 Ultra | `SM-S948` | `…+senha-s26u@gmail.com` |
| iPhone 13 | `DEVICE_LABEL` | `…+senha-ip13@gmail.com` |
| iPhone 14 | `DEVICE_LABEL` | `…+senha-ip14@gmail.com` |
| iPhone 14 Pro Max | `DEVICE_LABEL` | `…+senha-ip14pm@gmail.com` |
| iPhone 15 | `DEVICE_LABEL` | `…+senha-ip15@gmail.com` |
| iPhone 15 Pro Max | `DEVICE_LABEL` | `…+senha-ip15pm@gmail.com` |
| Local (AVD e iOS Remote Access) | fora do Device Farm | `…+senha-local@gmail.com` |

Android acha a linha pelo prefixo do modelo (como `device-index.ts`); iOS pelo `DEVICE_LABEL` que o CI já injeta
(nomes exatos dos 5 iPhones a conferir no workflow ao escrever o código). Aparelho fora da tabela no Device Farm =
erro nomeado. A senha **não é guardada para o teste**: cada run sorteia a nova (o "Esqueci a senha" não pede a antiga).
Tabela em `test/utils/contas-troca-senha.ts` (NOVO).

### 2. Leitura do link (NOVO) — `test/utils/email-qa.ts`
`lerLinkDeTrocaDeSenha(email, desde)`: `fetch` ao Apps Script a cada 5 s, até 180 s; erro nomeado se não chegar
ou se o script responder `erro`. A URL e a chave nunca vão para log nem Allure.

### 3. Contexto web do Chrome (NOVO, só Android) — dentro do `SiteRecuperacaoPage`
`mobile: deepLink` com `package: com.android.chrome` → `switchContext('WEBVIEW_chrome')` (espera o contexto aparecer
em `getContexts()` até 30 s) → percorre `getWindowHandles()` até a aba cuja URL contém `/login/password/recovery`
(a chave do link nunca vai para log) → `execute()` com o setter nativo do `value` + eventos `input`/`change` nos 2
campos, confere os valores e `click()` no botão achado pelo texto "trocar" → espera a URL sair de
`/login/password/recovery` (até 30 s) → `switchContext('NATIVE_APP')` sempre, também em falha (`finally`).
Sem `adb`, sem `adb forward`, sem WebSocket, sem pacote novo.

`switchContext` sem capability nova: provado no AVD local. No Device Farm, provado só com a capability passada no
script; sem ela, a prova é o 1º run do `09` no CI (ou numa sessão aberta antes). Se falhar, vai para o Marcio decidir;
nada muda no `wdio.conf.ts`.

### 4. Page objects (NOVOS)
- `RecuperarSenhaPage.ts` (app): `abrirEsqueciASenha()`, `pedirLink(email)` (Android digita no testID; iOS toca no
  `Other` "E-mail" e digita por tecla — mecanismo do `EnderecoPage`), `confirmarEnvio()` (até 2 toques no
  `forgot-password-submit`, valida pelo `forgot-password-back-to-login`), `voltarAoLogin()` (fecha o banner antes).
- `SiteRecuperacaoPage.ts` (navegador): `abrirLink(link)`, `trocarSenha(nova)`, `validarTrocaAceita()`. O `if` de
  plataforma fica DENTRO de cada método: Android = contexto web do Appium (`WEBVIEW_chrome`); iOS = árvore do XCUITest.
  **Validação igual nas duas:** o formulário de recuperação sumiu e a página foi para o login do site (Android pela
  URL `/login/authenticate`; iOS pela ausência dos 2 campos de senha) — sem texto. Prova final: login no app.
- Reuso: `HomePage.ativarApp()`, `LoginPage.abrirLogin()`/`preencherEmail()`/`preencherSenha()`/`entrar()`,
  `BasePage.fechaBanner()`.

### 5. Spec (NOVO) — `test/specs/09-troca-senha.spec.ts`
`describe('Conta')` / `it('Troca de senha pelo link do e-mail')`, limite 15 min, `rotularTeste`:
onboarding → Login → Esqueci a senha → e-mail do aparelho → enviar → "Check your e-mail" → link (desde = hora do
pedido − 60 s) → navegador → senha nova sorteada → trocar → site no login → volta ao app → login com a senha nova
→ `tab-home`. Anexos no Allure: e-mail do aparelho, tempo até o link, prints; **senha não anexada**.

### 6. CI (ALTERADO)
- `mobile_test.yml`: `QA_EMAIL_SCRIPT_URL`/`QA_EMAIL_SCRIPT_KEY` (secrets) nas `environmentVariables` do run
  Android e no testspec gerado por aparelho do iOS.
- `testspec.yml`: 2 linhas `echo … >> .env`. `testspec-ios.yml`: as 2 variáveis no bloco que monta o `.env`.

### 7. Documentação
- `REQUIREMENTS.md`: linha do `09` na tabela de fluxos e **linha na tabela Android × iOS** (site: contexto web
  `WEBVIEW_chrome` × árvore do XCUITest; campo de e-mail do iOS por toque no `Other` + tecla — aprovado pelo Marcio em 2026-12-10).
- `ELEMENTOS-SEM-TESTID-IOS` (não existe na raiz hoje; criar ou usar o doc do iOS que o Marcio indicar): campo de
  e-mail do "Esqueci a senha" sem testID.
- `README.md` ("Testes da suíte"), `STATE.md`, `ROADMAP.md` (M10).

## Arquivos

| Arquivo | O quê |
|---|---|
| `test/specs/09-troca-senha.spec.ts` | novo |
| `test/pageobjects/RecuperarSenhaPage.ts` | novo |
| `test/pageobjects/SiteRecuperacaoPage.ts` | novo |
| `test/utils/email-qa.ts` | novo |
| `test/utils/contas-troca-senha.ts` | novo: tabela dos 12 e-mails e a escolha pelo aparelho |
| `.github/workflows/mobile_test.yml`, `testspec.yml`, `testspec-ios.yml` | 2 variáveis novas |
| `.planning/REQUIREMENTS.md`, `README.md`, `STATE.md`, `ROADMAP.md`, doc de testID iOS | registro |

## O que NÃO muda

`wdio.conf.ts` (nenhuma linha); `04-criar-conta` e `massa.ts` (nada por causa deste teste); `package.json`/`package-lock.json` (sem `ws`); specs `01`–`08`; `LoginPage`, `HomePage`, `BasePage`, `EnderecoPage` (só reuso); `credentials.ts`
e as contas de login atuais; o Apps Script (já publicado); `appium` continua fora do `package.json`.

## Riscos

- **Contexto web no Appium do host do CI:** provado no Remote Access do S25 Ultra (Appium do Device Farm), não no
  processo do CI. Se o ChromeDriver não baixar (rede ou permissão), o `09` falha nomeado no `switchContext`.
- **Contexto web no CI sem configuração nova:** não provado (no AVD, provado). 1ª entrada no contexto levou 21 s no AVD (download do ChromeDriver).
- **Preenchimento:** o `setValue` + clique WebDriver não trocou a senha no S25 Ultra (causa não provada); o teste usa
  o setter nativo, que passou no AVD e no S25 Ultra (1 de 1 cada).
- **Tempo:** +5 a 7 min por aparelho; os iPhones já levam 45–50 min de um job de 60 min.
- **reCAPTCHA:** passou 1/1 em cada plataforma; em 11 aparelhos simultâneos pode bloquear.
- **Universal link no iPhone real do CI:** no 17 Pro o `deepLink` com o Safari abriu o site; não conferido nos
  5 iPhones do pool.
- O 1º toque perdido no `forgot-password-submit` (iOS) e o banner do Insider na volta ao app.

## Verificação

1. `npx tsc --noEmit` (ignorar `test/Draft.ts`).
2. `git diff` só nos arquivos da tabela.
3. AVD: `npx wdio run ./wdio.conf.ts --spec test/specs/09-troca-senha.spec.ts` (AVD com 4 GB se faltar memória).
4. iOS Remote Access: o mesmo spec com `PLATFORM=ios`.
5. CI (contas já criadas no AVD): o `09` nos 11: procurar `📧 Link recebido em N s`, `🌐 Contexto web em N ms` (Android), `🌐 Senha trocada no site`,
   `✅ Login com a senha nova`; no Android, se falhar, a mensagem nomeada do `switchContext`.
