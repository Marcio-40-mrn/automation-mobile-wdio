# 2026-12-03 — Testes do Advisor (onboarding no `04-criar-conta` e fluxo no `08-advisor`)

Pedido do Marcio (2026-12-03): plano para testar o Advisor. **Parte B aprovada (Marcio, 2026-12-03) e implementada (só `tsc`, não rodada). Parte A aguarda aprovação.**

Decisões do Marcio até aqui:
- 2026-12-01: "o onboarding do Advisor não será testado (aparece só uma vez por conta)". **Revista em 2026-12-03:** o onboarding
  passa a ser validado, **dentro do `04-criar-conta`**, porque é o único spec com conta nova a cada execução.
- 2026-12-03: os 5 itens do onboarding a validar (lista do Marcio):
  1. Sheet abre em tela cheia com progresso (1 de 2 / 2 de 2)
  2. Continuar só libera com os 3 tamanhos preenchidos
  3. Começar só libera com uma paleta selecionada
  4. Voltar da paleta para tamanho preserva as escolhas
  5. Ao concluir, não pede onboarding de novo na próxima entrada

Base: drafts Android `45-advisor.md` (1.23.3/563) e iOS `52-advisor.md` (1.23.3/409), capturas de 2026-11-30. O 1.24.1
(Android 567, iOS 414) não foi capturado nessas telas; premissa do `ROADMAP`: mesmos ids.

## Requisitos que valem (`REQUIREMENTS.md`)

- Uma suíte só, `if` de plataforma dentro do método; mesma validação nas duas plataformas; diferença só com linha na tabela.
- Sem validar texto, sem produto fixo, sem coordenada para tocar; nenhum passo no `wdio.conf.ts`.
- Um teste por decisão; nenhum teste juntado ou removido sem ordem.
- Profile production sem Painel/sem Advisor: o teste falha nomeado (mesma regra do `07`).

---

## Parte A — Onboarding do Advisor no `04-criar-conta`

### Como funciona hoje

`04-criar-conta.spec.ts`: onboarding do app → cadastro com os inválidos → `homePage.validarHome()` → `abrirPerfil()` →
`perfilPage.validarLogado()` (linha 133) → Categorias, busca, camiseta, endereço (linha 136 em diante). Nada do Advisor.
Não existe page object do Advisor.

### Como vai funcionar

Logo depois de `perfilPage.validarLogado()` e antes de `homePage.abrirCategorias()`, com a conta recém-criada (que nunca
viu o onboarding do Advisor):

| # | Passo | O que valida (sem texto) | Item do Marcio |
|---|---|---|---|
| A1 | **NOVO** `advisorPage.abrirPelaAba()`: toca `tab-advisor` | se a aba não existir: erro nomeado "Advisor ausente (profile production ou flag desligada)" | — |
| A2 | **NOVO** `validarOnboardingEtapa1()` | `personal-shopper-size-step` na tela, `palette-step` fora; `onboarding-bar-0` e `-bar-1` presentes; **tela cheia**: topo do `onboarding-header` até 10% da altura da janela e base do `size-step` até 2% da base (rect × `getWindowRect()`, só leitura, nenhum toque por coordenada); print anexado "Onboarding 1 de 2" | 1 |
| A3 | **NOVO** `escolherTamanhosValidandoContinuar()` | continue `enabled=false` com 0 tamanhos; camisa → `false`; calça → `false`; sapato → `true`. Cada chip tocado confere `selected=true`. Chip = o 1º de cada carrossel (sem tamanho fixo) | 2 |
| A4 | **NOVO** toque em `size-continue` + `validarOnboardingEtapa2()` | `palette-step` na tela, `size-step` fora, as duas barras presentes; print "Onboarding 2 de 2" | 1 |
| A5 | **NOVO** `escolherPaletaValidandoComecar()` | `palette-continue` `enabled=false` sem paleta; 1ª paleta tocada → `selected=true` e `palette-continue` `enabled=true` | 3 |
| A6 | **NOVO** `voltarParaTamanhosEConferir()` | toque em `personal-shopper-onboarding-back` → `size-step` na tela; os 3 chips escolhidos em A3 continuam `selected=true` e o continue `enabled=true`; avança de novo e a paleta de A5 continua `selected=true` | 4 |
| A7 | **NOVO** `concluirOnboarding()` | toque em `palette-continue` → chat (`personal-shopper-chat-composer-input` na tela, `size-step`/`palette-step` fora) | — |
| A8 | **NOVO** `fecharChat()` + `abrirPelaAba()` + `validarSemOnboarding()` | `chat-close` → Home (`tab-home`); aba de novo → chat direto, `size-step` **ausente** por 5 s; fecha o chat e volta à Home | 5 |

Depois de A8 o `04` segue igual (Categorias, busca, endereço).

### Arquivos

| Arquivo | Mudança |
|---|---|
| `test/pageobjects/AdvisorPage.ts` | **novo**: os métodos acima, Android e iOS no mesmo método (Android `resourceId`, iOS `~id`) |
| `test/specs/04-criar-conta.spec.ts` | **alterado**: passos A1–A8 depois da linha 133; título do `it` sem mudança |
| `.planning/REQUIREMENTS.md` | linha do `04` cita o onboarding do Advisor |
| `README.md` ("Testes da suíte"), `STATE.md`, `ROADMAP.md` | registro |

### Riscos da Parte A

- **Tempo do `04` no iOS:** levou 20–21 min no Remote Access, com limite de 25. O onboarding soma uns 6–8 toques com
  espera. Pode estourar. Não mexo no limite sem ordem.
- **iOS do onboarding NÃO capturado** (draft 52: "onboarding do Advisor no iOS não conferido"). Os ids do resto do Advisor
  são iguais no iOS; o estado do chip no iOS (`selected` ou `value="1"`, como o Like) e o `enabled` dos botões **não estão
  verificados**. O 1º run iOS do `04` é a verificação; se falhar, captura e ajuste.
- **Item 1 (progresso):** a árvore mostra as duas barras, mas **não mostra qual está preenchida** (só o print). O teste
  prova a etapa pelo contêiner (`size-step` × `palette-step`); o preenchimento das barras fica só como evidência no print.
- **Item 4:** o voltar (`onboarding-back`) **não foi tocado** na captura; o comportamento esperado vem do seu item, não
  de evidência.
- **"Tela cheia":** no Android o sheet vai de y 84 a 2340 (janela 2340): topo a 3,6%. Limite de 10% é proposta minha.

---

## Parte B — Fluxo do Advisor no `08-advisor` (spec "Advisor"), sem onboarding

Conta do device (`getCredentials`), que já passou pelo onboarding (no `08` ele não é validado; se aparecer, o teste
escolhe 1 de cada e segue).

1. Onboarding do app, Home **deslogada**.
2. **Deslogado — Cancelar:** `personal-shopper-fab` → `read-all-modal` → `button-cancel` → Home.
3. **Deslogado — Entrar:** `tab-advisor` → `read-all-modal` → `button-confirm` → Login (substitui o login direto) → Home.
4. Profile: Advisor vem ligado no development; sem aba nem FAB = erro nomeado.
5. Chat: sugestão (1ª da lista) → `chat-typing` e composer `enabled=false` → `message-assistant-*` → `question-option-0`
   → `view-looks-*` (texto da IA não é validado).
6. Looks: `look-card-look-1` na tela → abre.
7. Look aberto: rola até a peça 1 → `size-look-<L>-piece-1` → roda → `done` → `add-…-piece-1` vira desabilitado com
   `added-…`; `view-bag` aparece; `tab-bag` com contador.
8. Mochila (`view-bag`): card da peça e `wake-item-size` igual ao tamanho do botão da peça.
9. Histórico: fechar o chat, reabrir pela aba (chat vazio, `chat-empty-state`); `chat-menu` → `history-item-*` →
   `view-looks-*` de novo.
10. Esvaziar a Mochila no fim.

Fora: foto (câmera/galeria), Like/Dislike (sem id e desabilitados enquanto a imagem não carrega), Add all, flags desligadas.

Riscos: tempo da IA (resposta em até ~23 s; looks não medidos; imagens de looks novos às vezes não carregaram em 2 min);
no iOS o X do look volta à Home e o toque na roda gravou outro tamanho (48 → 46), por isso a conferência é Mochila =
botão da peça.

**Aprovada como está (Marcio, 2026-12-03):** com histórico e Cancelar; Like/Dislike fora. Implementação:
`test/pageobjects/AdvisorPage.ts` (novo), `test/specs/08-advisor.spec.ts` (novo), `PerfilPage.ligarFlagNoPainel` (novo).
Acréscimo na implementação: no CI Run #70 (iOS 1.24.1/414) o print do Painel mostrou o `advisorEnabled` **desligado**;
por isso, sem aba e sem FAB na Home, o teste liga a flag no Painel (development) ou falha nomeado (production), nas
duas plataformas (a regra do `07`). Não verificado: o Painel no Menu **deslogado**. O fluxo usado não passa pelas
diferenças de navegação do iOS (X do look, foto da peça), então nenhuma linha nova na tabela do `REQUIREMENTS.md`.
Limite do teste: 20 min (esperas da IA de até 90–120 s). Verificação: logs `🔒 Advisor deslogado`, `💬 Resposta do
Advisor recebida`, `👔 1º look aberto`, `📏 Tamanho escolhido na peça`, `✅ Peça adicionada`, `✅ Mochila confere`,
`💬 Chat reaberto vazio`, `🕘 Conversa reaberta pelo histórico`.

---

## O que NÃO muda

`wdio.conf.ts`, `testspec*.yml`, workflow, `package.json`; specs `01`–`03`, `05`–`07`; os passos atuais do `04` (cadastro
e endereço) e os page objects que eles usam.

## Verificação

- `npx tsc --noEmit` (ignorar `test/Draft.ts`).
- AVD (com ordem): `npx wdio run ./wdio.conf.ts --spec test/specs/04-criar-conta.spec.ts`. Logs esperados:
  `🧭 Onboarding Advisor 1 de 2`, `✅ Continuar liberou só com os 3 tamanhos`, `✅ Começar liberou com 1 paleta`,
  `✅ Voltar preservou tamanhos e paleta`, `✅ Advisor reaberto sem onboarding`. Prints "Onboarding 1 de 2" e "2 de 2".
- iOS (Remote Access) e CI: no próximo run; conferir o tempo do `04` no iOS.
