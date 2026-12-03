# 2026-12-03 — Teste de pagamento com carteira digital (Google Pay / Apple Pay)

Ordem do Marcio (2026-12-03): criar os testes de pagamento com carteira digital. **Implementado em 2026-12-03 (só `tsc`, não rodado).**

Decisões do Marcio na aprovação: preço mínimo só no `02`, `03` e `07`; em production o teste segue e falha nomeado se a
carteira faltar; no iOS, se o Apple Pay vier desligado (development), o teste liga no Painel em vez de quebrar;
onboarding pelo caminho mais rápido (aceitando, como o `02`); spec "Carteira Digital" (`07-carteira-digital.spec.ts`).
Onde o texto abaixo diverge disso (nome `07-compra-carteira`, onboarding negando, iOS sem tocar no Painel), vale esta nota.

## Requisito e decisões já tomadas

- `STATE.md` 2026-12-01 (Marcio):
  - o teste **para no Resumo** (`summary-finalize-purchase` na tela, sem tocar) e não cria pedido, como o `02` e o `03`;
  - a parcela fica no **1x que vem marcado**, nas duas plataformas;
  - é um **spec novo**; o próximo número livre é o `07`.
  - Fica em aberto se o teste liga a flag também no iOS.
- `REQUIREMENTS.md`:
  - uma suíte só, com o `if` de plataforma dentro do método;
  - mesmo fluxo e mesma validação nas duas plataformas, e qualquer diferença vai para a tabela;
  - nenhum passo de teste no `wdio.conf.ts`, sem validar texto, sem produto fixo, sem coordenada.
- **Builds:** as telas foram capturadas no Android 1.23.3/563 (draft Android `46`) e no iOS 1.23.3/409 (draft iOS `53`). O CI roda hoje no 1.24.1 (Android 567, iOS 414), que não foi capturado. A premissa do `ROADMAP` é que o build novo segue os mesmos ids.

## Especificações novas do Marcio (2026-12-03)

- **O "Painel de controle" só existe no profile `development`.** No `production` ele não aparece no app.
- **Preço mínimo nos testes de compra:** nenhum produto pode custar menos de R$ 29,90; se custar, o teste falha. Motivo: já houve problema com preço alterado errado.

## Como funciona hoje

Nenhum teste cobre carteira. O `03-compra-cartao` faz este caminho:
1. onboarding negando as permissões;
2. login;
3. uma calça de Categorias → Roupas → Calças;
4. Mochila com 1 item;
5. endereço e Entrega;
6. `selecionarCartao`, formulário do cartão, 1x;
7. Resumo, com os produtos conferidos contra o preço lido na PDP.

O `CheckoutPage.prosseguirParaResumo()`, que o Pix usa, toca o `payment-submit-button` e espera o `summary-finalize-purchase`. O `lerValoresDoResumo()` lê os 4 valores do Resumo e já ignora a linha "1x de R$ …" da carteira, porque ela tem outras palavras.

## Como vai funcionar

Spec **novo** `test/specs/07-compra-carteira.spec.ts`, título "Fluxo de compra com carteira digital". Usa o mesmo caminho do `03` até a Entrega e depois:

1. **NOVO — ligar o Google Pay no Painel (Android)**, logo depois de `perfilPage.validarLogado()`, com o Menu já aberto. Método `PerfilPage.ligarGooglePayNoPainel()`:
   - **Profile:** o teste descobre se o build é `development` ou `production` pela presença do Painel no Menu.
     - Rola o Menu até `menu-item-control-panel`, no máximo até o fim da lista.
     - Se o Painel não existir, o build é `production`: o teste não liga nada, registra "profile production: sem Painel de controle" no log e no Allure, e segue. A garantia passa a ser o passo 2: o Google Pay precisa estar na lista de Pagamento.
     - Não uso o `buildProfile` do `.build-info.json` porque ele não chega ao host iOS do Device Farm sem mudar o workflow e o `testspec`.
   - **Android (development):**
     - toca no `menu-item-control-panel`;
     - acha o Switch pelo XPath do draft `46`: `//android.widget.TextView[starts-with(@text,"googlePayEnabled")]/following-sibling::android.widget.Switch[1]`;
     - se ele estiver `checked=false`, toca e confere `checked=true` (até 10 s; se falhar, erro nomeado com print);
     - sai do Painel com o voltar do sistema e confere a volta ao Menu (`tab-menu` ou `menu-item-control-panel` na tela).
   - **iOS:** não toca no Painel e só registra no log. No 409 o `applePayEnabled` já vem ligado, segundo o print da captura `04`. O Switch do iOS vem sempre `value="0"`, então o teste não sabe o estado, e tocar nele poderia **desligar** o Apple Pay. A garantia no iOS é o passo 2: se a opção não aparecer, o teste falha.
   - **Precisa de decisão sua (diferença Android × iOS).** Se aprovar, entra uma linha na tabela do `REQUIREMENTS.md`.
2. **NOVO — `CheckoutPage.selecionarCarteira()`**, no lugar do `selecionarCartao`:
   - a opção é `select-wake-method-google-pay` no Android e `select-wake-method-apple-pay` no iOS;
   - espera a opção aparecer (15 s); se não aparecer, erro nomeado ("carteira não está na lista: flag desligada?") com print;
   - toca e confere a marcação: `selection-filled` dentro da opção (o mesmo jeito do Pix e do cartão) e `wallet-installments-input` na tela;
   - espera o `payment-submit-button` habilitar (10 s);
   - lê o total do rótulo do botão e a parcela do `wallet-installments-input` (o número, não o texto). Não toca nas parcelas: fica o 1x;
   - devolve `{ total, parcela }` e anexa um print.
3. **REUSO — `checkoutPage.prosseguirParaResumo()`**, sem mudança.
4. **NOVO — `CheckoutPage.validarCarteiraNoResumo()`:**
   - confere `wallet-mark-image-google-pay` (Android) ou `wallet-mark-image-apple-pay` (iOS);
   - confere o `summary-wallet-installment` presente;
   - confere o `summary-finalize-purchase` na tela, **sem tocar**;
   - anexa um print.
5. **REUSO — `lerValoresDoResumo()`:** os produtos têm que bater com o preço da calça lido na PDP, como no `03`.
6. **NOVO — preço mínimo de R$ 29,90** em todos os testes de compra (`02`, `03` e `07`):
   - helper novo `validarPrecoMinimo(preco, produto)` em `test/utils/preco-minimo.ts`, com a constante `PRECO_MINIMO = 29.90`;
   - é chamado no spec logo depois de cada `comprarNaPosicao`, com o preço que esse método já devolve (lido na PDP; o promocional quando há promoção, ou seja, o que o cliente paga);
   - se o preço for menor que R$ 29,90, o passo falha com "Preço abaixo do mínimo: <produto> R$ X (mínimo R$ 29,90)", em vermelho no Allure (`step()`);
   - pontos de chamada: `02` na camiseta e na camisa, `03` na calça e `07` na calça.
7. Anexo "Evidências da compra" no `finally`, com preço, itens, total do botão, parcela e os valores do Resumo, como no `03`.

## Arquivos e alterações

| Arquivo | Mudança |
|---|---|
| `test/specs/07-compra-carteira.spec.ts` | **novo**: cópia do fluxo do `03` até a Entrega, mais os passos 1, 2, 4 e 5 acima; sem cartão fake |
| `test/pageobjects/PerfilPage.ts` | **novo** método `ligarGooglePayNoPainel()` (Android; no iOS só log) |
| `test/pageobjects/CheckoutPage.ts` | **novos** métodos `selecionarCarteira()` e `validarCarteiraNoResumo()` |
| `test/utils/preco-minimo.ts` | **novo**: `PRECO_MINIMO` e `validarPrecoMinimo()` |
| `test/specs/02-compra-pix.spec.ts`, `03-compra-cartao.spec.ts` | **alterados**: chamada do `validarPrecoMinimo` depois de cada `comprarNaPosicao` |
| `COMO-RODAR-TESTES.md` | linha do `07` |
| `.planning/REQUIREMENTS.md` | linha do `07` em "O fluxo coberto hoje"; linha da diferença da flag na tabela, se aprovada |
| `.planning/STATE.md`, `.planning/ROADMAP.md` (M9) | registro |

## O que NÃO muda

- `wdio.conf.ts`, `testspec*.yml`, workflow e `package.json`.
- Os specs `01` a `06` e os métodos que eles usam. O `prosseguirParaResumo` e o `lerValoresDoResumo` são só reusados.
- Seletores existentes e o `fechaBanner`.

## Riscos

- **1.24.1 não capturado:** os ids do Painel e da carteira vêm do 563/409.
- **Sair do Painel no Android:** não foi capturado. O voltar do sistema é suposição, e a volta é validada pelo destino.
- **Tempo no CI:** o spec novo roda em todos os 11 aparelhos. O caminho é o do `03` sem o formulário do cartão, então deve levar menos tempo.
- **Conta:** a mesma do device (`getCredentials`), como no `02` e no `03`. Se sobrar item na Mochila, o teste falha nomeado, como o `03`.

## Verificação

- `npx tsc --noEmit` (ignorar o `test/Draft.ts`), mais `git diff` só nos arquivos acima.
- Run no AVD (você roda): `npx wdio run ./wdio.conf.ts --spec test/specs/07-compra-carteira.spec.ts`. Logs esperados:
  - `🔧 googlePayEnabled ligado no Painel`;
  - `👛 Carteira selecionada; total … parcela …`;
  - `🧾 Resumo do pedido aberto`;
  - `✅ Resumo confere`.
- iOS e CI: no próximo run.
