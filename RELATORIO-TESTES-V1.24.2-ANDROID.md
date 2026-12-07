# Relatório de testes — atualizações da v1.24.2 (Android)

- **App:** Aramis 1.24.2, build 574 (production), instalado no AVD em 2026-12-05.
- **Aparelho:** AVD-S24 (emulador), Android.
- **Data:** 2026-12-05.
- **Como:** teste manual assistido por Appium, no app do jeito que o cliente recebe, sem acesso ao Firebase, Meta, GA4 ou Insider.
- **Base:** roteiro "Como o QA testa" do PR #1182 (`7d35b934-5261-4762-aaa5-17bf1c288ede.htm`).
- **Conta:** a conta de teste do `.env` (TESTE SQUAD APP).
- **Nenhum pedido criado.** A Mochila e os Favoritos ficaram vazios no fim.
- **Prints:** pasta `relatorio-v1.24.2-android/`.

## Resumo

| Resultado | Itens |
|---|---|
| Passou | 1, 21, 22, 23 |
| Não testável neste build | 17, 18, 19, 20 (o Advisor não aparece no build de produção) |
| Não testável sem acesso | 2–16 (precisam de Remote Config, push, GA4 DebugView, Events Manager da Meta ou painel da Insider) |
| Só iOS | 8 |

Achado fora do roteiro: o modal **"Erro ao verificar email"** do Criar Conta (seção final).

## Itens testados

### 1 — Manutenção desligada: PASSOU
1. App aberto do zero (primeiro acesso).
2. As Boas-vindas abriram na tela toda.
3. O onboarding passou: localização, notificações, Tópicos, Política e Termos.
4. A Home abriu com as 4 abas, e todos os toques funcionaram.

Prints: `01-abertura-b.png` e `07-home.png`.

### 21 — Folha de tamanhos: PASSOU
Produtos testados:
- Camisa Manga Longa Regular Tech Flex Falso Liso Azul (1 cor);
- Camisa 2xflex (2 cores: Branco e Preto).

| Passo | Resultado |
|---|---|
| Fechar pelo X (`bottom-sheet-close`) | fechou no 1º toque e voltou à PDP |
| Fechar arrastando para baixo | fechou no 1º gesto |
| Fechar tocando fora (na foto) | fechou no 1º toque |
| Fechar pelo voltar do Android | fechou no 1º toque e continuou na PDP |
| Marcar XGG, fechar pelo X e reabrir | o XGG continuou marcado |
| Trocar a cor (Preto → Branco) | a folha continuou aberta e a cor mudou |
| Arrastar a fileira de cores na horizontal | a folha não fechou |
| Branco + G, fechar pelo voltar e reabrir | Branco e G continuaram marcados |

Prints: `27-1a-aberta.png` (folha aberta), `27-1b-depois.png`, `27-2b-depois.png`, `27-3b-depois.png`, `27-4b-depois.png` (depois de cada forma de fechar), `28b-reaberta.png`, `36c-arrasto-cores.png` e `37c-reaberta.png`.

Observações:
- Ids novos na folha: `bottom-sheet-close` (o X) e `size-sheet-backdrop` (o fundo).
- O tamanho marcado não aparece na árvore de elementos: `selected` e `checked` ficam `false`. Ele só se vê no print.
- Ao trocar a cor, o tamanho marcado da cor anterior continuou marcado.

### 22 — Lixeira do aviso de produto adicionado: PASSOU

| Passo | Resultado |
|---|---|
| Adicionar pela PDP (XGG); no aviso, com quantidade 1, tocar na lixeira (`remove-button`) | o aviso fechou e a sacola do cabeçalho foi de 1 para vazia (2 de 2 vezes) |
| No aviso, "+" (`add-button`) | quantidade 1 → 2 e sacola 1 → 2 (Camisa 2xflex Branco G) |
| No aviso, "−" com quantidade 2 | quantidade 2 → 1, o aviso continuou aberto e o item ficou na sacola: o "−" para em 1 |
| Lixeira com quantidade 1 | o aviso fechou e a sacola ficou vazia |
| Pelos Favoritos: adicionar (`add-to-bag-<id>`), escolher G, Add to cart; no aviso, lixeira | o aviso fechou, voltou aos Favoritos e a Mochila ficou com 0 itens |

Prints: `29b.png` (aviso com a lixeira), `30-apos-lixeira.png`, `38b-menos.png`, `41-fav-add.png`, `42a-aviso-favoritos.png`, `42b-lixeira-favoritos.png` e `43b-mochila.png`.

Observações:
- No XGG da camisa Tech Flex, o "+" abriu o modal "Insufficient stock": não havia 2 unidades em estoque (`32a-mais.png`). É estoque, não defeito.
- Depois do Add to cart, o aviso levou mais de 10 s para abrir na 1ª camisa e mais de 40 s na Camisa 2xflex. Pelos Favoritos levou 6 s.

### 23 — Card do pedido: PASSOU
Meus pedidos da conta: 4 pedidos, todos cancelados.

| Toque no 1º card (Pedido Nº 419415) | Abriu |
|---|---|
| no número | Pedido Nº 419415 |
| no status | Pedido Nº 419415 |
| na foto | Pedido Nº 419415 |
| no valor | Pedido Nº 419415 |
| em "Ver detalhes do pedido" | Pedido Nº 419415 |

| Outro passo | Resultado |
|---|---|
| Toque no valor do 2º card | abriu o Pedido Nº 419268 |
| Arrastar a lista começando em cima de um card | continuou na lista, sem abrir pedido |

Prints: `19-meus-pedidos.png`, `20-pedido-numero.png`, `20-pedido-status.png`, `20-pedido-foto.png`, `20-pedido-valor.png`, `21b-pedido-2-valor.png` e `21c-apos-arrasto.png`.

Observação: o card inteiro é um único botão com o rótulo "Pedido Nº <número>, ver detalhes".

## Itens não testados

| Item | Por quê |
|---|---|
| 17 Vitrine no chat, 18 "Gerar look", 19 Chat vazio | o Advisor não aparece no build de produção: sem aba, sem botão na Home e sem item no Menu, deslogado e logado (`07-home.png`, `16-menu-logado.png`, `17-menu-rolado.png`). O build também não tem Painel de controle para ligar o Advisor |
| 20 Botão do Advisor na Home | o botão não aparece na Home (deslogado e logado), o que bate com `flag_advisorFabEnabled` desligada. A outra metade do item ("o item do menu abre o Advisor") não deu para conferir: não há item do Advisor no Menu |
| 2–7 Manutenção | precisam de acesso ao Remote Config |
| 8 Atualização obrigatória | só iOS |
| 9 Volta da loja | precisa de acesso ao Remote Config |
| 10, 14 GA4 | precisam do DebugView |
| 11–13, 15 Meta | precisam do Events Manager da Meta |
| 16 Visita à categoria | precisa do painel da Insider |

## Fora do roteiro: modal "Erro ao verificar email" no Criar Conta
Este modal não está no roteiro do PR. É o que derrubou o teste `04-criar-conta`.

| Passo | Resultado |
|---|---|
| Criar Conta: e-mail `abc` e toque no Nome | 4,1 s depois abriu o modal "Erro ao verificar email — Ocorreu um erro ao verificar disponibilidade do email" [OK], por cima do formulário |
| Mesmo passo com um e-mail válido | o modal abriu 3,8 s depois |
| Com o modal aberto | a mensagem "E-mail inválido" fica atrás dele e não aparece como visível |
| Toque no OK | o modal fechou e a mensagem "E-mail inválido" ficou visível |

Elementos: o modal é o `alert-modal`, a mensagem é o `alert-modal-message` e o OK é o `alert-modal-confirm`. São os mesmos do modal de login recusado e do aviso de estoque.

Prints: `11-email-abc-t0.png`, `12-apos-ok.png` e `13-email-valido.png`.

## Fim
- Mochila vazia.
- A camisa favoritada durante o teste foi desfavoritada; os Favoritos ficaram vazios (`44-favoritos-reaberto.png`).
- Sessão fechada, `pm clear` feito, Appium encerrado, `adb kill-server` feito e porta 4723 livre.
