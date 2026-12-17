# REQUIREMENTS

## O fluxo coberto hoje

**Os quatro testes principais** (decisão do Marcio, 2026-10-16) **e o `05-colecao-especial`** (ordem do Marcio, 2026-11-04), em `test/specs/`, cada um
rodando por device nas duas plataformas. Comando de cada um: `README.md` ("Rodar uma suíte ou um teste só" e "Testes da suíte").

| Spec | Cenário |
|---|---|
| `01-fluxo-favoritar` | onboarding, login, Categorias → Roupas → Camisas, favoritar a 1ª camisa, conferir em Favoritos, desfavoritar, logout |
| `02-compra-pix` | jornada de compra com Pix até o Resumo, sem criar pedido, com os valores do resumo validados pelos preços lidos na PDP (M10, Marcio, 2026-11-04) |
| `03-compra-cartao` | onboarding negando as permissões, 1 calça, pagamento com cartão fake até o Resumo, sem criar pedido, com o valor dos produtos validado pelo preço lido na PDP (M10, Marcio, 2026-11-04) |
| `04-criar-conta` | cadastro de conta real, com os casos inválidos de cada etapa no mesmo teste |
| `05-colecao-especial` | Menu → Coleção Especial (item `menu-item-richard-stad`), valida a tela de destino, sem login (M9, Marcio, 2026-11-04) |
| `06-compartilhar-carrinho` | compartilha a Mochila, abre o link, soma, edita, link inválido e sem login, com os 15 cenários do M9, sem criar pedido (Marcio, 2026-11-06) |
| `07-carteira-digital` | 1 calça, pagamento com carteira digital (Google Pay no Android, Apple Pay no iOS) no 1x, até o Resumo, sem criar pedido; liga a flag no Painel de controle quando o profile é development (Marcio, 2026-12-03) |
| `08-advisor` | Advisor: FAB deslogado → aviso → Cancel; aba deslogada → aviso → Sign in → login; chat (sugestão, resposta, opção) → looks → 1º look → tamanho e Add da 1ª peça → Mochila com 1 peça no tamanho gravado → chat reaberto vazio → conversa no histórico; Mochila esvaziada no início e no fim; sem Advisor na Home, liga o `advisorEnabled` no Painel (development) ou falha nomeado (production). Fora: foto, Like/Dislike, Add all (Marcio, 2026-12-03, `plans/2026-12-03-teste-advisor.md` Parte B) |
| `09-troca-senha` | Login → "Esqueci a senha" com a conta fixa do aparelho (12 contas `mrn.quality.assurance+senha-<aparelho>`: 11 do CI + 1 local) → link lido na caixa do QA pelo Apps Script (só o do endereço exato) → site no navegador do celular → senha nova sorteada → "Trocar senha" → login no app com a senha nova (Marcio, 2026-12-10, `plans/2026-12-10-teste-troca-senha.md`) |

**Preço mínimo nos testes de compra (`02`, `03` e `07`; Marcio, 2026-12-03):** nenhum produto pode custar menos de
R$ 29,90 (preço lido na PDP, o promocional quando houver); abaixo disso o teste falha (`test/utils/preco-minimo.ts`).

## Critérios de aceite

- **O teste não valida texto e ignora o idioma** (decisão do Marcio, 2026-10-01): nenhuma
  configuração de idioma/locale, nenhuma asserção por string exibida; seletor por
  testID/estrutura e asserção pelo destino/estado da tela. Não é assunto para perguntar.
- **O teste segue como o APLICATIVO funciona, nunca o PDF** (decisão do Marcio, 2026-10-01):
  onde o Gherkin do `cenarios-gherkin-2026-09-28.pdf` diverge do app (ordem de diálogos, telas a
  mais/a menos, navegação), o teste valida o comportamento do app e só registra a diferença em
  comentário/SUMMARY. Não é assunto para perguntar — vale para todas as etapas do M6.
- **Cobertura mínima e simples: um teste por decisão** (decisão do Marcio, 2026-10-02). Vale para
  todas as etapas do M6 e para qualquer teste novo. Cada teste automatizado cobre uma **decisão**
  do usuário ou do app, como permitir ou negar, campo válido ou inválido, ou confirmar ou cancelar.
  Um cenário do PDF que repete o caminho de outro, ou que só confere o fim de um fluxo que outro
  teste já percorre, **não ganha teste próprio**: vira asserção dentro desse outro teste, e o
  título dele cita o ID do cenário coberto. Caso repetido ou desnecessário é excluído. O motivo é
  que cada teste roda em todos os devices do CI e o tempo se multiplica.
  **Nenhum teste é juntado ou removido sem autorização explícita do Marcio para aquele spec e
  aquele número.** A redução pode ser proposta, mas não pode ser aplicada por
  conta própria.
- **Onboarding não tem retorno**: cenário de "Voltar" dentro do onboarding está fora
  do escopo (decisão do Marcio, 2026-10-01). Não planejar nem perguntar.
- O teste não pode depender de nome de produto fixo: o catálogo muda entre versões e
  ambientes.
- O teste não pode depender de coordenada de tela: resolução e layout variam por device.
  **Exceção obrigatória no iOS**, em dois pontos do onboarding onde o app não expõe elemento
  nenhum: o CTA "Toque para começar" e o alerta de localização do SpringBoard (drafts `01` e
  `02`). Onde não há saída, a coordenada é guardada como **fração** da janela — nunca como
  pixel absoluto — e multiplicada pelo `getWindowRect()` do device real. Cada um desses
  pontos é dívida a ser cobrada do time do app, na forma de um `accessibilityIdentifier`.
  No build 349 o CTA ganhou id (`welcome-start-button`), e a fração ficou só como reserva.
  **Exceção nova (Marcio, 2026-10-15), também só no iOS:** o sheet de tamanho e o de "produto
  adicionado" da PDP (tamanhos, "Add to cart", "Continue shopping") ficam fora da árvore, então
  são tocados por fração da janela, com o efeito validado pelo contador da Mochila
  (`ProdutoPage`, drafts iOS 13 e 14). O carrossel de indicação desse sheet fica **sem
  validação no iOS** até o app expor os filhos do sheet.
- Todo passo é precedido de uma tentativa de fechar o banner do Insider, que aparece em
  qualquer tela, a qualquer momento.
- A falha tem que ser explícita e no passo certo. Nada de seguir em silêncio e estourar
  três passos adiante.
- Cada device aparece separadamente no relatório Allure, com a conta usada visível.

## Regras invioláveis

Cada uma custou um incidente. Detalhes no `CLAUDE.md`.

- **Nunca declarar `appium` no `package.json`.** Quebra a resolução de driver no Device Farm
  nas duas plataformas e derruba o relatório do GitHub Pages sem deixar o workflow vermelho
  de forma óbvia. Foi o run-22, em 2026-09-01.
- **Toda mudança de dependência exige run real do Device Farm antes do merge.** Teste local
  contra o AVD não cobre o caminho do host.
- **Nunca `npm audit fix --force`.** Rebaixa o núcleo do projeto para versões incompatíveis
  com o `wdio.conf.ts`.
- **Toda correção de teste é validada numa execução avulsa da AWS antes de subir para o CI** (Marcio,
  2026-12-16). O CI completo leva mais de 3 horas; a correção só vai para ele depois de passar assim:
  1. `aws devicefarm schedule-run` direto do computador, sem GitHub: só o teste corrigido, em **um** aparelho
     que falhou, com o mesmo app do CI. É a máquina do CI; a sessão de Remote Access usa outra e não a substitui.
  2. O testspec dessa execução é uma cópia temporária com `--spec <arquivo do teste>`; o do projeto não leva
     filtro. Pacote pelo `git archive` (sem `.env`), com os arquivos corrigidos por cima.
  3. Avisar o Marcio antes (teste, aparelho e efeito) e acompanhar até o fim.
  4. Passou = o Marcio commita. Falhou = nada é commitado e a causa sai do log dessa execução.
  Correção que afeta as duas plataformas é validada em um Android e em um iPhone.
- **Não subir execução no AVD sem pedido explícito do Marcio.** O emulador é ambiente de
  trabalho dele; dois runs simultâneos invalidam os dois.
- **Ao terminar o uso do AVD, limpar o app e fechar a conexão** (Marcio, 2026-11-03). Vale
  para inspeção, reprodução de bug e suíte local. Nesta ordem — o `kill-server` derruba o
  adb, e o `pm clear` precisa dele ainda de pé:

  ```bash
  adb shell pm clear com.aramis.ecomm
  adb kill-server
  ```

  O `pm clear` apaga os dados do app (login, Mochila, onboarding). Na suíte WDIO local o
  `afterTest` de `wdio.conf.ts` já executa o `pm clear` a cada teste; ao acabar a suíte,
  falta fechar a conexão com `adb kill-server`. Não rodar `kill-server` no meio da suíte.
  Device Farm e iOS Remote Access não usam esses comandos.
- **Uma suíte só, para as duas plataformas.** Nunca criar spec, classe ou arquivo de page
  object separado por sistema operacional. Cada spec de `test/specs/` é o mesmo, os page
  objects são os mesmos e os nomes de método são os mesmos; quem precisar detecta a
  plataforma (`process.env.PLATFORM === 'ios'`) e escolhe o seletor **dentro do método** —
  o padrão que o `ativarApp()` de `test/pageobjects/HomePage.ts` inaugurou. Duplicar a suíte
  dobra o custo de cada mudança de fluxo e faz as duas versões divergirem em silêncio.
- **Mesmo fluxo e mesma regra de validação nas duas plataformas** (Marcio, reforçada em 2026-10-21).
  O `if` de plataforma serve só para **ler/tocar** o elemento (seletor, gesto); o que o teste valida, quando
  falha e quando só avisa é o mesmo nos dois sistemas, de preferência no mesmo bloco de código. Toda decisão
  tomada para uma plataforma vale para a outra, salvo ordem explícita. **Qualquer diferença de fluxo ou de
  validação entre Android e iOS só existe com decisão do Marcio sobre o porquê**, informada a ele e registrada
  na tabela abaixo (e no comentário do método). Diferença sem linha na tabela é defeito a corrigir.
  Caso que motivou: a regra da área de transferência do Pix (vazia = aviso) foi decidida para o iOS em
  2026-10-18 e ficou só no iOS; o Android falhou em 6/6 devices nos CI Runs #30 e #31 até ser igualado.

  | Diferença Android × iOS | Onde | Porquê | Decisão |
  |---|---|---|---|
  | Tamanho e "Add to cart" da PDP tocados por fração da janela no iOS | `ProdutoPage.comprarIOS` | conteúdo do sheet fora da árvore XCUITest (drafts iOS 13, 14, 49) | Marcio, 2026-10-15 |
  | Carrossel de indicação sem validação no iOS | `ProdutoPage.validarCarrosselDeIndicacao` | filhos do sheet fora da árvore | Marcio, 2026-10-15 |
  | Link compartilhado lido colando no campo de Busca no iOS | `CompartilharPage.lerLinkCopiado` | `getClipboard`/`setClipboard` não funcionam no aparelho iOS (captura 2026-11-06, build 377) | Marcio, 2026-11-06 |
  | Carteira: Google Pay no Android, Apple Pay no iOS; Android liga a flag no Painel logo depois do login, iOS só vai ao Painel se o Apple Pay faltar no Pagamento | `07-carteira-digital`, `PerfilPage.ligarGooglePayNoPainel`/`ligarApplePayNoPainel` | no iOS só existe Apple Pay e ele vem ligado; o Switch do Painel no iOS vem sempre `value="0"` (estado ilegível, draft ios/53). Profile production (sem Painel): mesmo comportamento nas duas. Carteira fora da lista: iOS (Apple Pay) só avisa e encerra o teste, Android (Google Pay) falha | Marcio, 2026-12-03; aviso do Apple Pay: Marcio, 2026-12-04 |
| Tamanhos do onboarding do Advisor tocados por posição ancorada no `personal-shopper-size-step` (+47 pt; +223/+335/+446 pt), efeito validado pelo label do `personal-shopper-size-continue` | `AdvisorPage.escolherTamanhosDoOnboardingIOS` | chips de tamanho fora da árvore XCUITest (`size-step` sem filhos; Remote Access, 1.24.1, 2026-12-04) | Marcio, 2026-12-04 |
| Teclado numérico fechado por toque a 20% da altura da janela (fração), só quando o `create-account-submit` está atrás dele | `CadastroPage.descobrirBotaoAtrasDoTecladoIOS` | teclado do telefone sem Return cobre o botão em iPhone de tela grande (440x956); Android usa `hideKeyboard` | Marcio, 2026-12-04 |
| CTA das Boas-vindas e alerta de localização por fração (só se faltar id) | `BasePage.iniciaAppIOS` | sem elemento na árvore; no build 349+ o CTA tem id | REQUIREMENTS (exceção obrigatória no iOS) |
| Site da troca de senha: Android pelo contexto web do Appium (`WEBVIEW_chrome`, DOM), iOS pela árvore do XCUITest no Safari | `SiteRecuperacaoPage.trocarSenha`/`validarTrocaAceita` | no Chrome a página fica fora da árvore do UiAutomator2; no Safari ela entra na árvore (2026-12-10: AVD 576, S25 Ultra e iPhone 17 Pro) | Marcio, 2026-12-10 |
| Safari fechado antes de abrir o link do e-mail (só iOS) | `SiteRecuperacaoPage.abrirLink` | no iOS 17 o Safari que já vinha aberto deixa a página fora da árvore (iPhone 15 Pro Max, Device Farm, 2026-12-16: 0 campos em 62 s; fechado e reaberto, 2 campos em 1 s); o Android lê a página pelo contexto web | Marcio, 2026-12-16 |
| Campo de e-mail do "Esqueci a senha" no iOS por toque no centro do `Other` "E-mail" + tecla W3C por caractere, efeito conferido pelo `forgot-password-submit` habilitado | `RecuperarSenhaPage.pedirLink` | campo sem testID no iOS (testID pedido ao time do app) | Marcio, 2026-12-10 |
- **Nenhum passo de teste no `wdio.conf.ts`, em hipótese alguma** (decisão do Marcio,
  2026-10-02). O `wdio.conf.ts` só configura o ambiente: conexão, device, app, reporters, timeouts.
  Todo comportamento do teste mora no page object: aceitar ou negar diálogo/alerta, conceder
  permissão, fechar banner, navegar. Capabilities que agem no lugar do teste são proibidas,
  como `autoAcceptAlerts`, `autoDismissAlerts` e `autoGrantPermissions`. Elas escondem o que o
  app faz e impedem o teste de ver e tratar o diálogo. Encontrado em 2026-10-02: o
  `autoAcceptAlerts: true` (iOS) e o `autoGrantPermissions: true` (AVD local), que entraram no
  `8536e92`, deixaram o onboarding sem teste no iOS. O Device Farm Android já seguia a regra.
  **Exceção temporária (Marcio, 2026-10-02):** as três linhas que já existem
  (`wdio.conf.ts:35`, `:70` e `:83`) **ficam como estão por enquanto**, porque retirá-las já
  afetou os testes antes. Validar no futuro se dá para removê-las (pendência no `STATE.md`).
  Nenhuma linha nova desse tipo entra.
  **2026-10-16 (Marcio):** o `autoGrantPermissions: true` do AVD (antiga linha 83) **saiu**; os diálogos
  de permissão do Android são tratados nos page objects pelo resource-id do `permissioncontroller`.
  No mesmo dia saíram também os dois `autoAcceptAlerts: true` do iOS (Device Farm e Remote Access):
  os alertas do sistema são aceitos ou negados nos page objects por `mobile: alert`. **Não sobrou
  nenhuma capability que aja no lugar do teste.**
- **Nunca alterar o `.claude/settings.json`** (decisão do Marcio, 2026-10-02). Isso inclui hooks,
  permissões e qualquer outra chave, mesmo quando houver algo aparentemente quebrado nele, como o
  `gsd-secret-read-guard.js` registrado sem o arquivo existir. Achado ali vira registro no
  `STATE.md` para o Marcio decidir, nunca correção.
- **Sem impacto conhecido, não se muda o que funciona hoje** (decisão do Marcio, 2026-10-02).
  Uma mudança em configuração, dependência, hook ou infraestrutura cujo efeito no projeto não
  esteja medido não é feita. O que existe e funciona fica como está, e a ideia vai para as
  pendências do `STATE.md` como "validar no futuro".
- **Documentação de elementos = UM build só, o último instalado** (Marcio, 2026-10-15, reforçada em
  2026-10-16). Vale para o `ELEMENTOS-SEM-TESTID.md` (Android), o `ELEMENTOS-SEM-TESTID-IOS.md` (iOS) e
  todos os drafts de `.planning/drafts/app-migrado/<plataforma>/`. A cada build novo que o Marcio instala
  e manda capturar:
  1. conferir todos os ids nos dumps desse build, inclusive os que o dev diz ter colocado (`TESTIDS-ALTERADOS.md`);
  2. **reescrever** os documentos no lugar: o que ganhou testID **sai** da lista de falta, o que mudou é
     corrigido no corpo, o build anterior é **descartado**;
  3. o que a captura não alcançou fica numa seção "Não conferido neste build", só com o nome.
  **Proibido:** seção ou coluna por build ("Build 352", "no 349 era", "acréscimo de…"), histórico de
  versões, e bug do app misturado (bug vai no `BUGS-APP.md`). No topo de cada
  documento, uma linha só: versão/build, data e pasta de capturas.

## Restrições conhecidas de ambiente

- O host Android do Device Farm é o Amazon Linux 2023 (`android_test_host`, 2026-12-16) e roda Node 24; o `testspec-ios.yml` seleciona Node 18 via nvm
  porque o host iOS vem com Node 14, que quebra o WDIO 9.
- A lista de produtos tem 150 itens e leva mais de 20s para montar; continua hidratando
  depois do primeiro card aparecer.
- O banner do Insider é uma WebView que só publica a árvore de acessibilidade alguns
  segundos após aparecer.
- O estado "favoritado" não é exposto na árvore de acessibilidade — só o pixel muda. A
  asserção tem que ser na tela de Favoritos.
