import { HomePage } from "../pageobjects/HomePage";
import { OnboardingPage } from "../pageobjects/OnboardingPage";
import { LoginPage } from "../pageobjects/LoginPage";
import { PerfilPage } from "../pageobjects/PerfilPage";
import { CategoriasPage } from "../pageobjects/CategoriasPage";
import { ProdutoPage } from "../pageobjects/ProdutoPage";
import { CheckoutPage, type ValoresResumo } from "../pageobjects/CheckoutPage";
import { getCredentials } from "../utils/credentials";
import { primeirosCards } from "../utils/device-index";
import { PRECO_MINIMO, validarPrecoMinimo } from "../utils/preco-minimo";
import {
    anexarCrashDoAppSeFechou,
    configurarFechadorDeBanner,
    limparLogDeCrash,
    registrarAvisoNoRelatorio,
    rotularTeste,
    step,
} from "../utils/allure-helpers";
import allure from '@wdio/allure-reporter';

// Compra com CARTEIRA DIGITAL até o Resumo (Marcio, 2026-12-01 e 2026-12-03). Plano:
// .planning/plans/2026-12-03-teste-pagamento-carteira.md.
//   - Android: Google Pay (draft android/46, 1.23.3/563). iOS: Apple Pay (draft ios/53, 1.23.3/409); no iOS não
//     existe Google Pay. Não capturado no 1.24.1.
//   - Para no Resumo, sem tocar no finalizar, e NÃO cria pedido (como o 02 e o 03). Parcela: o 1x que vem marcado.
//   - Flag da carteira no "Painel de controle", que só existe no profile development (Marcio, 2026-12-03):
//       Android development: liga o googlePayEnabled (vem desligado e o pm clear desfaz);
//       iOS development: o Apple Pay vem ligado; se não estiver na lista de Pagamento, o teste vai ao Painel,
//         liga o applePayEnabled e volta ao checkout (o Switch do iOS não mostra o estado: sempre value="0");
//       production (sem Painel): nada a ligar.
//       Sem a carteira na lista: no iOS (Apple Pay) só AVISA e encerra o teste (Marcio, 2026-12-04); no
//         Android (Google Pay) falha com erro nomeado.
//   - Preço mínimo de R$ 29,90 no produto (Marcio, 2026-12-03).
//   - Onboarding aceitando as permissões (o caminho mais curto, como o 02), sem o teste de e-mail inválido e
//     sem o print separado do rodapé do Menu: o print do fim do Menu sai no passo do Painel.
//
// Rodar (AVD, quem roda é o Marcio):
//   npx wdio run ./wdio.conf.ts --spec test/specs/07-carteira-digital.spec.ts

const IOS = process.env.PLATFORM === 'ios';

describe('Compra', () => {
    it('Fluxo de compra com carteira digital', async function (this: Mocha.Context) {
        const homePage = new HomePage();
        const onboardingPage = new OnboardingPage();
        const loginPage = new LoginPage();
        const perfilPage = new PerfilPage();
        const categoriasPage = new CategoriasPage();
        const produtoPage = new ProdutoPage();
        const checkoutPage = new CheckoutPage();

        const { user, password } = await getCredentials();

        configurarFechadorDeBanner(() => homePage.fechaBanner());
        await rotularTeste('carteira-digital', 'Fluxo de compra com carteira digital');

        let precoCalca = 0;
        let itensNaMochila: number | null = null;
        let profileDevelopment: boolean | null = null;
        let totalPagamento: number | null = null;
        let parcelaPagamento: number | null = null;
        let parcelaResumo: number | null = null;
        let valoresResumo: ValoresResumo | null = null;

        await limparLogDeCrash();

        try {
            // Onboarding aceitando as permissões e os termos.
            await step('onboardingPage.abrirApp() - primeiro acesso', async () => { await onboardingPage.abrirApp(); });
            await step('homePage.ativarApp() - onboarding e termos', () => homePage.ativarApp());
            await step('homePage.validarHome()', () => homePage.validarHome());

            // Login direto.
            await step('homePage.abrirPerfil()', () => homePage.abrirPerfil());
            await step('loginPage.abrirLogin()', () => loginPage.abrirLogin());
            await step('loginPage.preencherEmail()', () => loginPage.preencherEmail(user));
            await step('loginPage.preencherSenha()', () => loginPage.preencherSenha(password));
            await step('loginPage.entrar()', () => loginPage.entrar(`conta "${user}"`));
            await step('homePage.validarHome() - depois do login', () => homePage.validarHome());
            await step('homePage.abrirPerfil() - logado', () => homePage.abrirPerfil());
            await step('perfilPage.validarLogado()', () => perfilPage.validarLogado());

            // Android: Painel de controle (só no profile development) e Google Pay ligado. No iOS o Apple Pay
            // vem ligado e o Painel só é aberto se a carteira faltar no Pagamento (abaixo).
            if (!IOS) {
                await step('perfilPage.abrirPainelDeControle() - profile', async () => {
                    profileDevelopment = await perfilPage.abrirPainelDeControle();
                });
                if (profileDevelopment) {
                    await step('perfilPage.ligarGooglePayNoPainel()', () => perfilPage.ligarGooglePayNoPainel());
                    await step('perfilPage.fecharPainel()', () => perfilPage.fecharPainel());
                }
            }

            // Categorias → Roupas → Calças: uma calça com tamanho, e volta até Categorias.
            const calca = primeirosCards();
            console.log(`👖 Calça das posições ${calca.posicoes.join(', ')} da listagem (${calca.comoAchei})`);
            await step('homePage.abrirCategorias()', () => homePage.abrirCategorias());
            await step('categoriasPage.clickRoupas()', () => categoriasPage.clickRoupas());
            await step('categoriasPage.abrirCalcas()', () => categoriasPage.abrirCalcas());
            await step(`produtoPage.comprarNaPosicao(${calca.posicoes.join(', ')}) - calça`, async () => {
                precoCalca = await produtoPage.comprarNaPosicao(calca.posicoes, 'Calça');
            });
            await step(`validarPrecoMinimo() - calça (R$ ${PRECO_MINIMO})`, async () => validarPrecoMinimo(precoCalca, 'Calça'));
            await step('produtoPage.continuarComprando()', () => produtoPage.continuarComprando());
            await step('produtoPage.voltarAteCategorias()', () => produtoPage.voltarAteCategorias());

            // Mochila com UM item, endereço e entrega.
            const irAtePagamento = async (rotulo: string) => {
                await step(`checkoutPage.abrirMochila()${rotulo}`, async () => {
                    itensNaMochila = await checkoutPage.abrirMochila(1);
                    if (itensNaMochila !== 1) {
                        throw new Error(
                            `Mochila com ${itensNaMochila} produtos; o cenário compra 1 item só (produto de execução anterior na conta ${user}?).`
                        );
                    }
                });
                await step(`checkoutPage.finalizarCompraESelecionarEndereco()${rotulo}`, () => checkoutPage.finalizarCompraESelecionarEndereco());
                await step(`checkoutPage.selecionarEntregaEContinuar()${rotulo}`, () => checkoutPage.selecionarEntregaEContinuar());
            };
            await irAtePagamento('');

            // Carteira na lista de Pagamento.
            let naLista = false;
            await step('checkoutPage.carteiraNaLista()', async () => { naLista = await checkoutPage.carteiraNaLista(); });
            if (!naLista && IOS) {
                // iOS: Apple Pay desligado. Vai ao Painel (se houver), liga e volta ao checkout.
                await step('checkoutPage.voltarParaAsAbas() - ligar Apple Pay', () => checkoutPage.voltarParaAsAbas());
                await step('homePage.abrirPerfil() - Painel', () => homePage.abrirPerfil());
                await step('perfilPage.abrirPainelDeControle() - profile', async () => {
                    profileDevelopment = await perfilPage.abrirPainelDeControle();
                });
                if (profileDevelopment) {
                    await step('perfilPage.ligarApplePayNoPainel()', () => perfilPage.ligarApplePayNoPainel());
                    await step('perfilPage.fecharPainel()', () => perfilPage.fecharPainel());
                    await irAtePagamento(' - depois de ligar o Apple Pay');
                    await step('checkoutPage.carteiraNaLista() - depois de ligar o Apple Pay', async () => {
                        naLista = await checkoutPage.carteiraNaLista();
                    });
                }
            }
            if (!naLista) {
                const carteira = IOS ? 'Apple Pay (select-wake-method-apple-pay)' : 'Google Pay (select-wake-method-google-pay)';
                const motivo = profileDevelopment === false
                    ? 'o build não tem Painel de controle (profile production), então a flag não pôde ser ligada'
                    : 'mesmo com a flag ligada no Painel de controle';
                const mensagem = `Pagamento: o ${carteira} não está na lista de métodos: ${motivo}.`;
                if (IOS) {
                    // iOS: Apple Pay ausente só NOTIFICA (Marcio, 2026-12-04, depois do CI Run #71, em que
                    // faltou nos 5 iPhones). O print da lista já foi anexado pelo carteiraNaLista(); o
                    // teste termina aqui, sem seleção nem Resumo. No Android o Google Pay ausente continua
                    // falha (a ordem foi só para o Apple Pay).
                    registrarAvisoNoRelatorio('Aviso — Apple Pay fora da lista de Pagamento', `⚠ ${mensagem} Teste encerrado sem chegar ao Resumo.`);
                    return;
                }
                throw new Error(mensagem);
            }

            await step('checkoutPage.selecionarCarteira()', async () => {
                const r = await checkoutPage.selecionarCarteira();
                totalPagamento = r.total;
                parcelaPagamento = r.parcela;
            });
            await step('checkoutPage.prosseguirParaResumo()', () => checkoutPage.prosseguirParaResumo());

            // Resumo, último passo: carteira, parcela, finalizar na tela (sem tocar) e Produtos = preço da PDP.
            await step('checkoutPage.validarCarteiraNoResumo()', async () => { parcelaResumo = await checkoutPage.validarCarteiraNoResumo(); });
            await step('validar valor dos produtos no resumo', async () => {
                const v = await checkoutPage.lerValoresDoResumo();
                valoresResumo = v;
                allure.addArgument('Total do resumo', String(v.total));
                console.log(
                    `💲 Calça ${precoCalca} | resumo: produtos ${v.produtos}, entrega ${v.entrega}, descontos ${v.descontos}, total ${v.total} | ` +
                    `botão do pagamento ${totalPagamento ?? 'não lido'} | parcela ${parcelaPagamento ?? 'não lida'} (resumo ${parcelaResumo ?? 'não lida'})`
                );
                if (Math.abs(v.produtos - precoCalca) > 0.009) {
                    throw new Error(`Produtos do resumo = ${v.produtos}, preço da calça lido na PDP = ${precoCalca}.`);
                }
                console.log('✅ Resumo confere: valor dos produtos = preço da calça lido na PDP');
            });
        } catch (erro) {
            await anexarCrashDoAppSeFechou();
            throw erro;
        } finally {
            const r = valoresResumo as ValoresResumo | null;
            allure.addAttachment(
                'Evidências da compra',
                `Carteira: ${IOS ? 'Apple Pay' : 'Google Pay'}\n` +
                `Profile: ${profileDevelopment === null ? 'não conferido' : profileDevelopment ? 'development (Painel presente)' : 'production (sem Painel)'}\n` +
                `Preço calça (lido na PDP): ${precoCalca || 'não lido'} (mínimo ${PRECO_MINIMO})\n` +
                `Itens na Mochila: ${itensNaMochila ?? 'não lido'}\n` +
                `Total no botão da tela de pagamento: ${totalPagamento ?? 'não lido'}\n` +
                `Parcela marcada (1x) no Pagamento: ${parcelaPagamento ?? 'não lida'} | no Resumo: ${parcelaResumo ?? 'não lida'}\n` +
                (r
                    ? `Resumo — Produtos: ${r.produtos} | Entrega: ${r.entrega} | Descontos: ${r.descontos} | Total: ${r.total}\n`
                    : 'Resumo: não lido\n'),
                'text/plain'
            );
            if (totalPagamento !== null) allure.addArgument('Total no pagamento', String(totalPagamento));
        }
    });
});
