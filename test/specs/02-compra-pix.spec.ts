import { HomePage } from "../pageobjects/HomePage";
import { OnboardingPage } from "../pageobjects/OnboardingPage";
import { LoginPage } from "../pageobjects/LoginPage";
import { PerfilPage } from "../pageobjects/PerfilPage";
import { CategoriasPage } from "../pageobjects/CategoriasPage";
import { BuscaPage } from "../pageobjects/BuscaPage";
import { ProdutoPage } from "../pageobjects/ProdutoPage";
import { CheckoutPage, type ValoresResumo, type LinhaPix } from "../pageobjects/CheckoutPage";
import { getCredentials } from "../utils/credentials";
import { primeirosCards } from "../utils/device-index";
import { PRECO_MINIMO, validarPrecoMinimo } from "../utils/preco-minimo";
import {
    anexarCrashDoAppSeFechou,
    configurarFechadorDeBanner,
    limparLogDeCrash,
    rotularTeste,
    step,
} from "../utils/allure-helpers";
import allure from '@wdio/allure-reporter';

// Camiseta no lugar da bermuda (Marcio, 2026-11-10, Android 1.23.0/541: o teste seguia quebrando na
// bermuda). Antes, bermuda no lugar do óculos (Marcio, 2026-10-26): a busca por óculos trazia só 4 produtos, menos
// que um por device do CI.
const PRODUTO_BUSCA = 'camiseta';

// O teste para no Resumo, a última tela antes de finalizar, e NÃO cria pedido (M10, decisão do Marcio,
// 2026-11-04; último build levantado: Android 1.22.9/530). A Mochila não é limpa aqui: o `afterTest` limpa o app.

const fmtPix = (l: LinhaPix | null) => (l ? `${l.percentual}% · R$ ${l.valor}` : 'não lido');


describe('Compra', () => {
    it('Jornada completa de compra com Pix', async function (this: Mocha.Context) {
        // Limite só deste teste, nas duas plataformas: 25 min no lugar dos 15 min do `mochaOpts.timeout`.
        // Run local de 2026-11-16 (Android 1.23.0/547): "Timeout of 900000ms exceeded" aos 897 s, em
        // `finalizarCompraESelecionarEndereco()`, sem passo com falha antes. O limite vai no `.timeout()`
        // encadeado no fim do `it` (ver o `06-compartilhar-carrinho`: o `this.timeout()` aqui dentro não vale).
        const homePage = new HomePage();
        const onboardingPage = new OnboardingPage();
        const loginPage = new LoginPage();
        const perfilPage = new PerfilPage();
        const categoriasPage = new CategoriasPage();
        const buscaPage = new BuscaPage();
        const produtoPage = new ProdutoPage();
        const checkoutPage = new CheckoutPage();

        const { user, password } = await getCredentials();
        const inicioEmail = user.split('@')[0];

        configurarFechadorDeBanner(() => homePage.fechaBanner());
        await rotularTeste('compra-pix', 'Jornada completa de compra com Pix');

        let precoCamiseta = 0;
        let precoCamisa = 0;
        const descontoCupom = 0;
        let valoresResumo: ValoresResumo | null = null;
        let totalPagamento: number | null = null;
        // Linha do desconto do Pix no Pagamento: prévia antes de escolher e valor depois de escolher.
        // O percentual vem da Wake e muda ao escolher o Pix (10% → 15% no 511/512); o teste usa o lido.
        let previaPix: LinhaPix | null = null;
        let pixEscolhido: LinhaPix | null = null;
        let descontoPixEsperado: number | null = null;
        let totalComPixEsperado: number | null = null;

        // Começa com o buffer de crash do Android vazio: se o app travar, o log anexado é DESTA execução.
        await limparLogDeCrash();

        try {

            // Passo 1 — primeiro acesso (dados do app limpos) e aceite das permissões e dos termos.
            await step('onboardingPage.abrirApp() - primeiro acesso', async () => { await onboardingPage.abrirApp(); });
            await step('homePage.ativarApp() - onboarding e termos', () => homePage.ativarApp());
            // Passo 2 — o app abre na Home.
            await step('homePage.validarHome()', () => homePage.validarHome());

            // Passo 3 — Menu: print da versão e do build, no rodapé.
            await step('homePage.abrirPerfil()', () => homePage.abrirPerfil());
            await step('perfilPage.anexarRodapeDoMenu()', () => perfilPage.anexarRodapeDoMenu());

            // Passos 4 a 7 — login, passando pela mensagem de e-mail inválido.
            await step('loginPage.abrirLogin()', () => loginPage.abrirLogin());
            await step('loginPage.preencherEmail() - incompleto', () => loginPage.preencherEmail(inicioEmail));
            await step('loginPage.validarEmailInvalido(true)', () => loginPage.validarEmailInvalido(true));
            await step('loginPage.completarEmail()', () => loginPage.completarEmail(user));
            await step('loginPage.validarEmailInvalido(false)', () => loginPage.validarEmailInvalido(false));
            await step('loginPage.preencherSenha()', () => loginPage.preencherSenha(password));
            await step('loginPage.entrar()', () => loginPage.entrar(`conta "${user}"`));
            // O app cai na Home depois do login (capturas de 2026-10-14), não no Menu.
            await step('homePage.validarHome() - depois do login', () => homePage.validarHome());

            // Passo 8 — o Menu mostra a conta e não mostra mais o "fazer login".
            await step('homePage.abrirPerfil() - logado', () => homePage.abrirPerfil());
            await step('perfilPage.validarLogado()', () => perfilPage.validarLogado());

            // Passos 9 a 11 — Categorias, lupa e busca.
            await step('homePage.abrirCategorias()', () => homePage.abrirCategorias());
            await step('buscaPage.abrirPelaLupaDeCategorias()', () => buscaPage.abrirPelaLupaDeCategorias());
            await step(`buscaPage.buscar("${PRODUTO_BUSCA}")`, () => buscaPage.buscar(PRODUTO_BUSCA));

            // Passos 12 a 14 — compra o resultado da posição DESTE device e valida o carrossel de
            // indicação. Produto diferente por teste e por device (device-index.ts): blocos 0, 1 e 2 da
            // busca; o 2º e o 3º só se o anterior não tiver tamanho com estoque.
            const camiseta = primeirosCards();
            console.log(`👕 Camiseta das posições ${camiseta.posicoes.join(', ')} da busca (${camiseta.comoAchei})`);
            await step(`produtoPage.comprarNaPosicao(${camiseta.posicoes.join(', ')}) - camiseta`, async () => {
                precoCamiseta = await produtoPage.comprarNaPosicao(camiseta.posicoes, 'Camiseta');
            });
            await step(`validarPrecoMinimo() - camiseta (R$ ${PRECO_MINIMO})`, async () => validarPrecoMinimo(precoCamiseta, 'Camiseta'));
            await step('produtoPage.validarCarrosselDeIndicacao()', () => produtoPage.validarCarrosselDeIndicacao());

            // Passos 15 e 16 — continuar comprando e voltar até Categorias.
            await step('produtoPage.continuarComprando()', () => produtoPage.continuarComprando());
            await step('produtoPage.voltarAteCategorias()', () => produtoPage.voltarAteCategorias());

            // Passos 17 a 21 — Roupas > Camisas, compra uma camisa com tamanho, volta. Cada device
            // compra a camisa da SUA posição na listagem (device-index.ts): com os 11 aparelhos na
            // 1ª camisa o estoque acabava no meio do run (CI Run #30, app 1.22.2). Blocos 0, 2 e 3:
            // o bloco 1 da listagem de Camisas é do 01-fluxo-favoritar.
            const camisa = primeirosCards();
            console.log(`👕 Camisa das posições ${camisa.posicoes.join(', ')} da listagem (${camisa.comoAchei})`);
            await step('categoriasPage.clickRoupas()', () => categoriasPage.clickRoupas());
            await step('categoriasPage.abrirCamisas()', () => categoriasPage.abrirCamisas());
            await step(`produtoPage.comprarNaPosicao(${camisa.posicoes.join(', ')}) - camisa`, async () => {
                precoCamisa = await produtoPage.comprarNaPosicao(camisa.posicoes, 'Camisa');
            });
            await step(`validarPrecoMinimo() - camisa (R$ ${PRECO_MINIMO})`, async () => validarPrecoMinimo(precoCamisa, 'Camisa'));
            await step('produtoPage.continuarComprando() - camisa', () => produtoPage.continuarComprando());
            await step('produtoPage.voltarAteCategorias() - camisa', () => produtoPage.voltarAteCategorias());

            // Passo 22 — Mochila com os produtos adicionados.
            await step('checkoutPage.abrirMochila()', async () => { await checkoutPage.abrirMochila(2); });

            // Passos 23 a 26 — finalizar compra, endereço, entrega, continuar.
            await step('checkoutPage.finalizarCompraESelecionarEndereco()', () => checkoutPage.finalizarCompraESelecionarEndereco());
            await step('checkoutPage.selecionarEntregaEContinuar()', () => checkoutPage.selecionarEntregaEContinuar());

            // Passos 27 e 28 — Pix e resumo do pedido.
            // Desconto do Pix no Pagamento, lido ANTES e DEPOIS de escolher o Pix (build 1.22.2/512:
            // `payment-wake-pix-discount-preview` e `payment-wake-pix-discount`; no Android 1.25.0/581
            // `payment-wake-pix-static-discount` + total do botão, ver CheckoutPage.lerLinhaDescontoPix). Comparados no passo 29,
            // porque a entrega só aparece no Resumo.
            await step('checkoutPage.lerPreviaPix() - antes de escolher o Pix', async () => { previaPix = await checkoutPage.lerPreviaPix(); });
            await step('checkoutPage.selecionarPix()', async () => { totalPagamento = await checkoutPage.selecionarPix(); });
            await step('checkoutPage.lerDescontoPix() - depois de escolher o Pix', async () => { pixEscolhido = await checkoutPage.lerDescontoPix(); });
            await step('checkoutPage.prosseguirParaResumo()', () => checkoutPage.prosseguirParaResumo());

            // Passo 29 — validação dos valores no Resumo, último passo do teste (regra a partir
            // do build 1.21.7/507), com os valores guardados no teste:
            //   (1) Produtos do resumo  = precoCamiseta + precoCamisa (lidos na PDP);
            //   (2) Descontos do resumo = desconto de cupom + DESCONTO DO PIX (percentual lido no Pagamento
            //       DEPOIS de escolher o Pix, sobre produtos - cupom, SEM a entrega);
            //   (3) Total do resumo     = produtos - cupom + entrega - desconto do Pix;
            //   (4) valor do Pix escolhido no Pagamento e total do botão de pagamento = (3);
            //   (5) valor da prévia (antes de escolher) = produtos - cupom + entrega - (percentual da prévia).
            //       Com frete grátis em todas as capturas, não está provado se a prévia inclui a entrega.
            // A entrega vem do próprio resumo (o teste não escolhe frete com preço conhecido).
            await step('validar valores do resumo (com desconto do Pix)', async () => {
                const v = await checkoutPage.lerValoresDoResumo();
                valoresResumo = v;
                const somaProdutos = Math.round((precoCamiseta + precoCamisa) * 100) / 100;
                const baseDoPix = Math.round((somaProdutos - descontoCupom) * 100) / 100;
                const pix = pixEscolhido as LinhaPix | null;
                const previa = previaPix as LinhaPix | null;
                if (!pix || !previa) {
                    throw new Error('Pagamento: a prévia ou o desconto do Pix escolhido não foram lidos.');
                }
                const descontoPix = Math.round(baseDoPix * (pix.percentual / 100) * 100) / 100;
                const descontoPrevia = Math.round(baseDoPix * (previa.percentual / 100) * 100) / 100;
                const previaEsperada = Math.round((baseDoPix + v.entrega - descontoPrevia) * 100) / 100;
                const descontosEsperados = Math.round((descontoCupom + descontoPix) * 100) / 100;
                const totalEsperado = Math.round((baseDoPix + v.entrega - descontoPix) * 100) / 100;
                descontoPixEsperado = descontoPix;
                totalComPixEsperado = totalEsperado;

                // Os valores ficam salvos no relatório: parâmetros do teste + anexo com a conta.
                allure.addArgument('Preço camiseta', String(precoCamiseta));
                allure.addArgument('Preço camisa', String(precoCamisa));
                allure.addArgument('Soma dos produtos', String(somaProdutos));
                allure.addArgument('Prévia do Pix (antes de escolher)', `${previa.percentual}% · ${previa.valor ?? 'sem valor na tela'}`);
                allure.addArgument('Pix escolhido', `${pix.percentual}% · ${pix.valor}`);
                allure.addArgument(`Desconto do Pix (${pix.percentual}%)`, String(descontoPix));
                allure.addArgument('Total esperado com desconto do Pix', String(totalEsperado));
                allure.addAttachment(
                    'Valores da compra',
                    `Preço camiseta (PDP): ${precoCamiseta}\n` +
                    `Preço camisa (PDP): ${precoCamisa}\n` +
                    `Soma dos produtos: ${somaProdutos}\n` +
                    `Desconto de cupom: ${descontoCupom}\n` +
                    `Entrega (resumo): ${v.entrega}\n` +
                    `Base do desconto do Pix (sem entrega): ${somaProdutos} - ${descontoCupom} = ${baseDoPix}\n` +
                    `Prévia do Pix (antes de escolher): ${previa.percentual}% · ${previa.valor === null ? "sem valor na tela (app 1.25.0+)" : `R$ ${previa.valor}`} | esperado ${baseDoPix} + ${v.entrega} - ${descontoPrevia} = ${previaEsperada}\n` +
                    `Pix escolhido: ${pix.percentual}% · R$ ${pix.valor}\n` +
                    `Desconto do Pix (${pix.percentual}%): ${descontoPix}\n` +
                    `Total esperado com desconto do Pix: ${baseDoPix} + ${v.entrega} - ${descontoPix} = ${totalEsperado}\n\n` +
                    `Resumo — Produtos: ${v.produtos} | Entrega: ${v.entrega} | Descontos: ${v.descontos} | Total: ${v.total}\n` +
                    `Total no botão do pagamento: ${totalPagamento ?? 'não lido'}`,
                    'text/plain'
                );
                console.log(
                    `💲 Camiseta ${precoCamiseta} + camisa ${precoCamisa} = ${somaProdutos}; entrega ${v.entrega}; ` +
                    `prévia ${previa.percentual}% ${previa.valor ?? "sem valor"}; Pix escolhido ${pix.percentual}%, desconto ${descontoPix}; total esperado ${totalEsperado} | ` +
                    `resumo: produtos ${v.produtos}, descontos ${v.descontos}, total ${v.total}`
                );

                const erros: string[] = [];
                if (Math.abs(v.produtos - somaProdutos) > 0.009) {
                    erros.push(`Produtos do resumo = ${v.produtos}, soma dos preços = ${precoCamiseta} + ${precoCamisa} = ${somaProdutos}`);
                }
                if (Math.abs(v.descontos - descontosEsperados) > 0.009) {
                    erros.push(
                        `Descontos do resumo = ${v.descontos}, esperado = desconto do Pix (${pix.percentual}% de ${baseDoPix}, sem entrega) ${descontoPix}` +
                        (descontoCupom ? ` + cupom ${descontoCupom} = ${descontosEsperados}` : '')
                    );
                }
                if (Math.abs(v.total - totalEsperado) > 0.009) {
                    erros.push(`Total do resumo = ${v.total}, total esperado com desconto do Pix = ${baseDoPix} + ${v.entrega} - ${descontoPix} = ${totalEsperado}`);
                }
                if (pix.valor === null || Math.abs(pix.valor - totalEsperado) > 0.009) {
                    erros.push(`Valor do Pix escolhido na tela de Pagamento (${pix.percentual}%) = ${pix.valor}, total esperado = ${totalEsperado}`);
                }
                // Android 1.25.0/581: o Pagamento não mostra valor de prévia antes de escolher o Pix (só "10% off");
                // nesse caso não há o que conferir aqui. O valor com o Pix continua conferido pelo botão (pix.valor).
                if (previa.valor !== null && Math.abs(previa.valor - previaEsperada) > 0.009) {
                    erros.push(`Prévia do Pix antes de escolher (${previa.percentual}%) = ${previa.valor}, esperado = ${baseDoPix} + ${v.entrega} - ${descontoPrevia} = ${previaEsperada}`);
                }
                if (totalPagamento === null || Math.abs(totalPagamento - totalEsperado) > 0.009) {
                    erros.push(`Total no botão da tela de Pagamento = ${totalPagamento ?? 'não lido'}, total esperado com desconto do Pix = ${totalEsperado}`);
                }
                if (erros.length > 0) {
                    throw new Error(`Valores do resumo não conferem com o desconto do Pix:\n- ${erros.join('\n- ')}`);
                }
                console.log(`✅ Resumo confere: preços dos produtos e desconto do Pix (percentual do Pix escolhido, só dos produtos), igual ao Pagamento; ${previa.valor === null ? 'prévia sem valor na tela (não conferida)' : 'prévia confere'}`);
            });
        } catch (erro) {
            // Se a falha foi o app fechando (crash intermitente do app), anexa o logcat de crash.
            await anexarCrashDoAppSeFechou();
            throw erro;
        } finally {
            // Evidências no nível do TESTE (fora dos steps), para aparecerem direto no relatório,
            // passe ou falhe. Os prints de cada tela ficam nos steps correspondentes.
            const soma = Math.round((precoCamiseta + precoCamisa) * 100) / 100;
            const r = valoresResumo as ValoresResumo | null;
            allure.addAttachment(
                'Evidências da compra',
                `Preço camiseta (lido na PDP): ${precoCamiseta || 'não lido'}\n` +
                `Preço camisa (lido na PDP): ${precoCamisa || 'não lido'}\n` +
                `Soma dos produtos: ${soma}\n` +
                `Desconto de cupom: ${descontoCupom}\n` +
                `Prévia do Pix (antes de escolher): ${fmtPix(previaPix)}\n` +
                `Pix escolhido: ${fmtPix(pixEscolhido)}\n` +
                `Desconto do Pix esperado: ${descontoPixEsperado ?? 'não calculado'}\n` +
                `Total esperado com desconto do Pix: ${totalComPixEsperado ?? 'não calculado'}\n` +
                `Total no botão da tela de pagamento: ${totalPagamento ?? 'não lido'}\n` +
                (r
                    ? `Resumo — Produtos: ${r.produtos} | Entrega: ${r.entrega} | Descontos: ${r.descontos} | Total: ${r.total}\n`
                    : 'Resumo: não lido\n'),
                'text/plain'
            );
            if (r) allure.addArgument('Total do resumo', String(r.total));
            if (totalPagamento !== null) allure.addArgument('Total no pagamento', String(totalPagamento));
        }
    }).timeout(25 * 60 * 1000);
});
