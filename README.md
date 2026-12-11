# Mobile E2E Test Suite

WebdriverIO + Appium end-to-end test suite for the `com.aramis.ecomm` Android and iOS app.

## Cenários de execução

| Cenário | Comando | Requisitos |
|---|---|---|
| Android local (sem reinstalar) | `npm run wdio` ou `npm run wdio:android` | AVD-S24 rodando |
| Android local (com install) | `npm run wdio:fresh` | AVD-S24 + EAS token |
| iOS local (Device Farm Remote) | `npm run wdio:ios` | Sessão Device Farm aberta + IPA instalado + vars `.env` |
| CI Android | GitHub Actions | Secrets AWS + EXPO configurados |
| CI iOS | GitHub Actions | Secrets AWS + EXPO configurados |

---

## Pré-requisitos locais

- Node.js LTS
- Java JDK (necessário para bundletool no fluxo .aab → .apk)
- Appium: `npm install -g appium`
- Driver Android: `appium driver install uiautomator2`
- Driver iOS: `appium driver install xcuitest`
- Android Studio com AVD nomeado **AVD-S24**
- Arquivo `.env` na raiz do projeto (ver abaixo)

---

## Variáveis de ambiente (`.env`)

```env
# Credenciais do app
CLIENT_USER=<email de login>
CLIENT_PASSWORD=<senha>

# EAS / Expo (para download de builds)
EXPO_TOKEN=<token em expo.dev → Account Settings → Access Tokens>
EXPO_PROJECT_ID=<UUID em expo.dev → projeto → Project Settings>

# Seleção do build no EAS (opcionais — ver tabela abaixo)
BUILD_PROFILE_ANDROID=development
BUILD_PROFILE_IOS=development
BUILD_SELECTION=latest
BUILD_FROM=YYYY-MM-DD
BUILD_TO=YYYY-MM-DD
BUILD_VERSION_ANDROID=
BUILD_NUMBER_ANDROID=
BUILD_VERSION_IOS=
BUILD_NUMBER_IOS=

# iOS local via Device Farm Remote Access (apenas para npm run wdio:ios)
REMOTE_HOST=<hostname da sessão remota>
REMOTE_PORT=<porta, ex: 4723>
REMOTE_PATH_IOS=<Remote Path do Appium Inspector, ex: /wd/hub>
```

> `REMOTE_HOST`, `REMOTE_PORT` e `REMOTE_PATH_IOS` só são usados quando `PLATFORM=ios` está ativo. Não afetam execuções Android.

### Qual build do EAS é baixado

Todas as variáveis abaixo são **opcionais**. Sem nenhuma delas o comportamento é o histórico:
profile `development` e o build **FINISHED mais recente**.

| Variável | Valores | Default | Efeito |
|---|---|---|---|
| `BUILD_PROFILE_ANDROID` | nome do profile no `eas.json` (`development`, `preview`, `production`…) | `development` | Profile usado nas execuções Android |
| `BUILD_PROFILE_IOS` | idem | `development` | Profile usado com `--platform ios` (Android e iOS podem estar em profiles diferentes) |
| `BUILD_PROFILE` | idem | — | Fallback comum às duas plataformas, quando a variável específica não está definida |
| `BUILD_SELECTION` | `latest`, `date` ou `version` | `latest` | `latest`: build mais recente. `date`: mais recente dentro do intervalo. `version`: o build da versão/número pedidos |
| `BUILD_FROM` | `YYYY-MM-DD` | — | Início do intervalo (inclusivo). Só vale com `BUILD_SELECTION=date` |
| `BUILD_TO` | `YYYY-MM-DD` | — | Fim do intervalo (inclusivo, até 23:59:59 do dia) |
| `BUILD_VERSION_ANDROID` | versão do app, ex.: `1.22.2` | — | Só vale com `BUILD_SELECTION=version`, nas execuções Android |
| `BUILD_NUMBER_ANDROID` | número do build (versionCode), ex.: `513` | — | Idem |
| `BUILD_VERSION_IOS` | versão do app, ex.: `1.21.7` | — | Só vale com `BUILD_SELECTION=version`, com `--platform ios` |
| `BUILD_NUMBER_IOS` | número do build, ex.: `352` | — | Idem |
| `BUILD_VERSION` / `BUILD_NUMBER` | idem | — | Fallback comum às duas plataformas |

O literal `YYYY-MM-DD` (e valores vazios) conta como **não preenchido** — dá para deixar o
placeholder no `.env` sem afetar o modo `latest`. Com `BUILD_SELECTION=date` é obrigatório
preencher `BUILD_FROM` e/ou `BUILD_TO`; para um dia único, use a mesma data nos dois.

Com `BUILD_SELECTION=version` é obrigatório preencher a versão e/ou o número **da plataforma
que roda** (senão o script falha, em vez de baixar outro build). Com os dois, os dois têm que
bater; só a versão traz o build mais recente dela. Nesse modo o `BUILD_PROFILE_*` é **ignorado**
(a versão + número já identificam o build); o profile em que ele foi achado sai no log.

> **Limitação do modo `date`:** a consulta ao EAS traz os **20 builds mais recentes** da
> plataforma. Se o intervalo for antigo demais para caber nesses 20, o script encerra com erro
> e lista os builds que encontrou, para você ajustar as datas.

---

## Executando localmente

### Android (AVD-S24)

```bash
# Baixa o APK mais recente do EAS, instala no AVD-S24 e roda os testes
npm run wdio:fresh

# Roda os testes sem reinstalar o app
npm run wdio:android
```

### iOS (Device Farm Remote Access)

1. Abra uma sessão de **Remote Access** no AWS Device Farm e selecione um device iOS.
2. Instale o IPA manualmente na sessão antes de executar.
3. Copie os dados de conexão (hostname, porta e remote path) para o `.env`.
4. Execute:

```bash
npm run wdio:ios
```

O relatório Allure é gerado e aberto no browser ao final da execução.

### Rodar uma suíte ou um teste só (local)

Os argumentos depois do `--` vão direto para o `wdio run`:

```bash
# um arquivo de spec (Android, AVD-S24)
npx wdio run ./wdio.conf.ts --spec test/specs/01-fluxo-favoritar.spec.ts

# o mesmo no iOS (sessão de Remote Access aberta, ver acima)
npx cross-env PLATFORM=ios wdio run ./wdio.conf.ts --spec test/specs/01-fluxo-favoritar.spec.ts

# um teste só, pelo título (id) do `it`, dentro do spec escolhido
npx wdio run ./wdio.conf.ts --spec test/specs/01-fluxo-favoritar.spec.ts --mochaOpts.grep "<id>"
```

Isso vale **só para execução local**. No CI (GitHub Actions + Device Farm) não há filtro: todo
run executa **todos os testes em todos os devices**.

### Testes da suíte

| Spec | O que faz |
|---|---|
| `01-fluxo-favoritar` | onboarding, login, favorita a 1ª camisa, confere em Favoritos, desfavorita, logout |
| `02-compra-pix` | camiseta (busca) + camisa, pagamento com Pix até o Resumo, sem criar pedido |
| `03-compra-cartao` | onboarding negando permissões, 1 calça, cartão fake até o Resumo, sem criar pedido |
| `04-criar-conta` | cadastro de conta real, com os casos inválidos, e cadastro/edição de endereço (CEP inválido e válido) |
| `05-colecao-especial` | Menu → Coleção Especial, valida a tela de destino |
| `06-compartilhar-carrinho` | compartilha a Mochila e valida o carrinho recebido pelo link (15 cenários) |
| `07-carteira-digital` | 1 calça, pagamento com carteira digital (Google Pay no Android, Apple Pay no iOS) no 1x até o Resumo, sem criar pedido |
| `08-advisor` | Advisor: aviso deslogado (Cancel e Sign in → login), conversa até os looks, tamanho e Add da 1ª peça do 1º look, Mochila com a peça, chat reaberto vazio e conversa no histórico |
| `09-troca-senha` | "Esqueci a senha" com a conta fixa do aparelho (`test/utils/contas-troca-senha.ts`), link lido na caixa do QA (`QA_EMAIL_SCRIPT_URL`/`QA_EMAIL_SCRIPT_KEY` no `.env`), troca no site pelo navegador do celular e login no app com a senha nova |

Regras que valem para esses testes:

- **Preço mínimo nos testes de compra (`02`, `03`, `07`):** nenhum produto pode custar menos de R$ 29,90
  (preço lido na PDP; o promocional, quando houver). Abaixo disso o teste falha (`test/utils/preco-minimo.ts`).
- **Carteira digital e profile do build:** a flag da carteira fica no "Painel de controle" do Menu, que só existe no
  profile `development`. O `07` detecta o profile pela presença do Painel. No Android liga o `googlePayEnabled`; no
  iOS o Apple Pay vem ligado e só é ligado no Painel se faltar no Pagamento. No `production` (sem Painel) nada é
  ligado, e o teste falha com erro nomeado se a carteira não estiver na lista.
- **Advisor (`08`):** sem aba e sem botão flutuante do Advisor na Home, o teste liga o `advisorEnabled` no Painel de
  controle (profile `development`); no `production` falha com erro nomeado. O texto da IA não é validado.

---

## Relatórios

```bash
# Gera e abre o relatório Allure (após execução local)
npm run report:allure

# Exibe o CTRF JSON resumido
npm run report:ctrf
```

Relatórios de execuções CI ficam publicados no branch `reports` via GitHub Pages.

---

## CI/CD — GitHub Actions

O workflow `.github/workflows/mobile_test.yml` executa dois jobs em paralelo a cada `push` ou `pull_request`:

- **Job Android** — baixa APK do EAS, sobe para o Device Farm, roda no pool Android (`DEVICE_FARM_DEVICE_POOL_ARN`)
- **Job iOS** — baixa IPA do EAS, sobe para o Device Farm, roda no pool iOS (`DEVICE_FARM_IOS_DEVICE_POOL_ARN`)
- **Job publish-report** — mescla os resultados Allure de ambas as plataformas e publica no branch `reports`

### GitHub Secrets necessários

| Secret | Propósito |
|---|---|
| `AWS_ACCESS_KEY_ID` | IAM key com permissão `devicefarm:*` |
| `AWS_SECRET_ACCESS_KEY` | IAM secret |
| `DEVICE_FARM_PROJECT_ARN` | ARN do projeto no Device Farm |
| `DEVICE_FARM_DEVICE_POOL_ARN` | Pool de devices Android |
| `DEVICE_FARM_IOS_DEVICE_POOL_ARN` | Pool de devices iOS |
| `CLIENT_USER` | Email de login do app (fallback local / single device) |
| `CLIENT_PASSWORD` | Senha de login do app (comum a todas as contas) |
| `CLIENT_USERS_ANDROID_EMAILS` | CSV dos emails das contas Android (1 por device, na ordem do pool) — ver "Conta distinta por device" |
| `CLIENT_USERS_IOS_EMAILS` | CSV dos emails das contas iOS (1 por device, na ordem do pool) |
| `EXPO_TOKEN` | Token EAS para download de builds |
| `EXPO_PROJECT_ID` | UUID do projeto ecomm no EAS (expo.dev → projeto → Project Settings → Project ID) |

As variáveis de seleção de build também são **secrets** (Settings → Secrets and variables →
Actions → aba **Secrets**): `BUILD_PROFILE_ANDROID`, `BUILD_PROFILE_IOS`, `BUILD_SELECTION`,
`BUILD_FROM`, `BUILD_TO`, `BUILD_VERSION_ANDROID`, `BUILD_NUMBER_ANDROID`, `BUILD_VERSION_IOS` e
`BUILD_NUMBER_IOS`. Todas opcionais — secret não cadastrado chega vazio ao script e cai
no default (`development` + build mais recente), então a esteira roda sem configuração nova.

Elas ficaram um tempo como `${{ vars.X }}` no workflow enquanto estavam cadastradas na aba
Secrets. `vars.` e `secrets.` são namespaces separados e não têm fallback entre si, então
todas chegavam vazias e a esteira baixava silenciosamente o build `development`. Se voltar a
aparecer `Profile : development` no log com os secrets preenchidos, é esse descasamento.

### Conta distinta por device (multiusuário no Device Farm)

No Device Farm vários devices rodam em paralelo. Se todos logarem com a mesma conta, eles
disputam o mesmo produto na tela de Favoritos (um adiciona / outro remove) e o teste falha de
forma intermitente. Por isso **cada device usa uma conta distinta** — mas as duas plataformas
chegam nisso por caminhos diferentes, porque o Device Farm as trata de forma diferente:

**Android — um run com N devices, conta escolhida em runtime.** As variáveis de ambiente do
Device Farm são do *run*, não do *job*: os 6 aparelhos recebem a mesma lista de contas
(`CLIENT_USERS_EMAILS`, CSV em texto puro — o limite de 256 caracteres por variável não
comporta base64). Cada um escolhe seu índice pelo **modelo** do aparelho
(`browser.capabilities.deviceModel`, ex.: `SM-S918U1`), via `test/utils/device-index.ts`
(prefixo do modelo → índice) e `test/utils/credentials.ts`. Log em runtime:
`🔑 Device model "…" -> conta[N] = email`.

| Índice | Android (`device-index.ts`) |
|---|---|
| 0 | Galaxy S23 Ultra (`SM-S918`) |
| 1 | Galaxy S23+ (`SM-S916`) |
| 2 | Galaxy S24 Ultra (`SM-S928`) |
| 3 | Galaxy S24+ (`SM-S926`) |
| 4 | Galaxy S25 Ultra (`SM-S938`) |
| 5 | Galaxy S26 Ultra (`SM-S948`) |

> Se um device não casar nenhum prefixo, cai em `conta[0]` (com `warn` no log) — ajuste o
> mapa antes de confiar na unicidade.

**iOS — um run POR device, conta decidida pelo CI.** O host iOS não recebe as variáveis de
ambiente do run, e o XCUITest não devolve `deviceModel` (o UDID muda a cada run). Então o
workflow lê os ARNs do pool iOS, ordena os aparelhos por nome (`LC_ALL=C sort`, para a conta
de cada um ser estável entre runs e o Trend do Allure não quebrar), e agenda **um run por
aparelho** (`schedule-run --device-selection-configuration` mirando o ARN), injetando o email
daquele device no `testspec-ios.yml` do run (linha `__CREDENCIAIS_DO_RUN__`) junto com
`DEVICE_LABEL`. Nenhum mapa em runtime; nenhum aparelho fica de fora por não ser reconhecido.
A ordem dos emails em `CLIENT_USERS_IOS_EMAILS` é a ordem alfabética (byte a byte) dos nomes
dos devices do pool. Detalhes e histórico da decisão em `.planning/STATE.md`.

---

## Planejamento e roadmap

O planejamento do projeto fica em [`.planning/`](.planning/), no padrão GSD, como memória
persistente entre sessões:

- **[`ROADMAP.md`](.planning/ROADMAP.md)** — os marcos. O próximo é **replicar a suíte no
  iOS**, usando uma sessão de Remote Access do AWS Device Farm num device iPhone para
  levantar os elementos de cada tela e rodar exatamente o mesmo fluxo que roda hoje no
  Android.
- **[`STATE.md`](.planning/STATE.md)** — onde o projeto está agora e o que está pendente.
- **[`REQUIREMENTS.md`](.planning/REQUIREMENTS.md)** — o fluxo coberto e as regras que não
  podem ser quebradas.
- **[`PROJECT.md`](.planning/PROJECT.md)** — stack e os quatro ambientes de execução.

---

## Arquitetura

```
wdio.conf.ts          — configuração central (detecta plataforma por env vars)
testspec.yml          — Device Farm test spec para Android (CI)
testspec-ios.yml      — Device Farm test spec para iOS (CI, seta PLATFORM=ios)
test/
  specs/              — os 9 testes, um por arquivo (lista em "Testes da suíte", abaixo)
  pageobjects/        — Page Object Model
    BasePage.ts       — base com utilitários de scroll, espera e debug
    BuscaPage.ts
    CadastroPage.ts
    CategoriasPage.ts
    CheckoutPage.ts
    FavoritosPage.ts
    HomePage.ts
    LoginPage.ts
    OnboardingPage.ts
    PerfilPage.ts
    ProdutoPage.ts
scripts/
  install-apk.mjs     — download + install do APK/AAB do EAS via GraphQL API
  generate-report-index.mjs — gera índice HTML do branch reports
.planning/            — memória persistente do projeto (padrão GSD)
  PROJECT.md          — stack e ambientes de execução
  REQUIREMENTS.md     — fluxo coberto, critérios de aceite e regras invioláveis
  ROADMAP.md          — marcos: o que está feito e o que vem a seguir
  STATE.md            — estado atual e pendências abertas
  plans/              — um arquivo por iniciativa
.claude/agents/       — sub-agents especializados (fora do git: .claude está no .gitignore)
  mobile-ui-inspector.md  — inspeção de elementos: Android via adb, iOS via Appium/XCUITest
  mobile-draft-writer.md  — escreve os drafts de tela a partir das capturas (não toca no device)
```

### Flags de detecção de ambiente (`wdio.conf.ts`)

| Flag | Variável | Ativa quando |
|---|---|---|
| `isDeviceFarm` | `DEVICEFARM_DEVICE_UDID` | Rodando no Device Farm (CI) |
| `isIOS` | `PLATFORM=ios` | Target iOS — setado por `wdio:ios` ou `testspec-ios.yml` |
| `isRemote` | `isIOS && REMOTE_HOST` | iOS local via Device Farm Remote Access |
| `isCI` | `CI` | GitHub Actions |

---

