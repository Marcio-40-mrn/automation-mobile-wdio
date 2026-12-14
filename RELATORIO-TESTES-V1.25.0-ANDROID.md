# Relatório de testes — atualizações da v1.25.0 (Android)

- **App:** Aramis 1.25.0, build 581 (development: o Menu tem o Painel de controle), instalado no AVD em 2026-12-14.
- **Aparelho:** AVD-S24 (emulador), Android.
- **Data:** 2026-12-14.
- **Como:** teste manual assistido por Appium, no app instalado, ligando e desligando as flags pelo Painel de controle.
- **Base:** roteiro "Como o QA testa" do PR #1196 (`bf930599-918b-4ce0-a8fb-edd586315002.htm`).
- **Conta:** a conta de teste do `.env` (TESTE SQUAD APP).
- **Nenhum pedido criado.** O Resumo foi aberto e o finalizar não foi tocado. A Mochila da conta ficou vazia no fim.
- **Prints:** pasta `relatorio-v1.25.0-android/`.

## Resumo

| Resultado | Itens |
|---|---|
| Passou | 1 (com 1 envio só), 5, 6, 8 (é a correção "forma de pagamento ao voltar"); Painel de manutenção |
| Falhou (a reconferir) | correção "linha do Pix com o bloco de totais fechado": com a Econômica marcada e o bloco fechado, a linha não aparece |
| Não testável com a massa atual | 2 (produto que fica sem estoque), 3 e 4 (conta sem Giftback nem saldo), 7 (os 86 pedidos da conta estão cancelados) |
| Só iOS | atualização obrigatória (o rótulo do Painel diz "iOS") |

Observação para o time (não é conclusão de bug): com "Store pickup" o desconto do Resumo é maior que o do Pix (seção do item 1).

## Itens testados

### Flags novas no Painel de controle
As duas flags novas existem e vêm desligadas, como diz a release:

| Flag | Nome no Painel | Padrão |
|---|---|---|
| `shippingCardsEnabled` | Cards da tela Entrega | desligada |
| `giftWrapHidden` | Ocultar embalagem para presente | desligada |

Prints: `05-painel.png` e `06-painel-flags-novas.png`.

### Painel liga manutenção e atualização: PASSOU (manutenção)

| Passo | Resultado |
|---|---|
| Ligar "Tela de manutenção" (`flag_emergencyMaintenanceEnabled`) | abriu a tela "App temporarily unavailable", com os contatos, "Try again" e "Ignorar (desenvolvedor)" |
| Tocar em "Ignorar (desenvolvedor)" | voltou ao Painel; a flag ficou desligada |
| Ligar "Atualização obrigatória (iOS)" (`update_forceEnabled`) | no Android nenhuma tela abriu (o rótulo diz iOS) |

Prints: `08-manutencao-ligada.png`, `09-depois-ignorar.png` e `11-painel-manut-atualizacao-off.png`.

### 1 — Entrega em cards: PASSOU (com 1 envio)
Mochila com 1 calça (tamanho 42), endereço da conta (CEP 01310100).

| Passo | Resultado |
|---|---|
| Flag desligada | Entrega antiga, igual à da v1.24.2 (`delivery-option-slas`, sem "quem vai retirar") |
| Flag ligada | Entrega em card: as opções viraram `RadioButton` com id `delivery-option-card-<uuid>`, com o produto (nome, tamanho e quantidade) no card; Econômica veio marcada |
| Escolher "Store pickup" | aparecem a loja (Oscar Freire, Rua Oscar Freire, 672) e "Who will pick up?", com `pickup-contact-self` (Myself, marcado) e `pickup-contact-other` |
| "Someone else" | aparecem `pickup-contact-name-input` e `pickup-contact-document-input` (CPF); o Continue fica desabilitado até preencher e habilita depois de preencher (nome e um CPF fictício) |
| Continue → Pagamento → Resumo | o Resumo mostra "Entrega · Pacote 1 (1 item)" e a loja Oscar Freire; quem vai retirar não aparece no Resumo |

Não testado: sacola com produtos de envios diferentes (mais de 1 card). Todos os produtos vistos eram "Vendido e entregue por: Aramis".

**Observação (valores com retirada):** com Econômica, o Resumo mostra Produtos R$ 699,90, Entrega R$ 16,90, Descontos −R$ 69,99 e total R$ 646,81 (desconto = 10% do Pix sobre o produto). Com "Store pickup", mostra Entrega R$ 0,00, Descontos −R$ 132,98 e total R$ 566,92. A diferença (R$ 62,99) é 10% de R$ 629,91, como se houvesse um 2º desconto de 10%. O mesmo total aparece com a flag desligada (tela antiga), então não vem dos cards. Não sei se a retirada tem desconto próprio; precisa da confirmação do time.

Prints: `29-entrega-antiga.png`, `37-entrega-cards.png`, `38-retirada.png`, `39-retirada-outra-pessoa.png`, `40-retirada-outra-preenchida.png`, `41-pagamento-retirada.png`, `42-resumo-retirada.png`, `42b-resumo-retirada-rolado.png`, `43-entrega-antiga-retirada.png`.

### 5 — Embalagem para presente: PASSOU

| Passo | Resultado |
|---|---|
| Mochila com 1 calça; marcar "Add gift wrap" (`wake-gift-wrap`) | marcada |
| Quantidade 1 → 2 | continuou marcada |
| Quantidade 2 → 1 | continuou marcada |
| Ligar `giftWrapHidden` | a opção sumiu da Mochila |
| Desligar `giftWrapHidden` | a opção voltou, ainda marcada |
| Login com a Mochila deslogada | a calça e a embalagem marcada continuaram |

Prints: `19-embalagem-marcada.png`, `20-qtd2-embalagem.png`, `21-qtd1-embalagem.png`, `23-mochila-sem-embalagem.png`, `24-mochila-embalagem-de-volta.png`, `27-mochila-logado.png`.

### 6 — Topo da Home: PASSOU (no que foi visto)
A Home rolada em 7 telas, com fundos cinza-claro, madeira escura e azul-escuro: coração, sino, logo e busca ficaram legíveis em todas. O topo tem ids novos: `header-gradient` e `animated-blur`. Não apareceu banner branco puro na Home desse dia.

Prints: `02-home-inicial.png`, `25-home-0.png` a `25-home-6.png` e a montagem `25-home-topo-montagem.png`.

### 8 — Voltar ao Pagamento: PASSOU

| Passo | Resultado |
|---|---|
| Entrega (Econômica) → Pagamento → escolher PIX | total R$ 646,81, botão "Prosseguir com a compra • R$ 646,81" |
| Voltar à Entrega e continuar de novo | o PIX continuou escolhido e o total continuou R$ 646,81 |
| Prosseguir → Resumo (finalizar não tocado) | "1x de R$ 646,81 no Pix" e Valor total R$ 646,81, o mesmo da Entrega e do Pagamento |

Prints: `32-pagamento.png`, `33-pagamento-pix-escolhido.png`, `34-voltou-entrega.png`, `35-pagamento-de-novo.png`, `36-resumo.png`.

### Correção — linha do Pix com o bloco de totais fechado: FALHOU em 1 de 2 vistas (a reconferir)

| Momento (Entrega, tela antiga) | Bloco de totais | Linha "Cash on Pix with 10% OFF" |
|---|---|---|
| Chegando à Entrega, nenhuma entrega marcada (ainda carregando) | fechado | aparece |
| Econômica marcada, PIX ainda não escolhido no Pagamento | fechado | **não aparece** (só Subtotal R$ 699,90 e Total R$ 716,80) |
| Store pickup, PIX já escolhido antes | aberto | aparece |

O caso "fechado + PIX já escolhido" não foi visto. Prints: `31-entrega-economica.png` (fechado, sem a linha) e `44-entrega-totais-fechado.png` (aberto, com a linha).

## Não testáveis com a massa atual

| Item | Por quê |
|---|---|
| 2 — Produto sem estoque na Entrega | precisa de um produto que fique sem estoque com a sacola montada |
| 3 — Giftback com código do vendedor | a conta não tem Giftback para usar (a Mochila só mostra o Giftback a ganhar); e o roteiro pede fechar o pedido, o que não foi feito |
| 4 — Saldo e Giftback no Pagamento | o Pagamento não mostra "Saldos disponíveis": a conta não tem saldo nem Giftback |
| 7 — Trocas e devoluções | os 86 pedidos da conta estão "Pedido Cancelado"; no detalhe de um cancelado o botão não aparece (esperado) |

## Outros achados da sessão
- A listagem de Calças levou mais de 40 s para abrir, e a PDP também (mesma lentidão já registrada).
- Depois do `pm clear`, a 1ª abertura do app ficou mais de 60 s sem a árvore das Boas-vindas para o UiAutomator2; a tela apareceu em seguida (mesma falha intermitente de 2026-12-10).
