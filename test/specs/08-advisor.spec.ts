import { HomePage } from "../pageobjects/HomePage";
import { OnboardingPage } from "../pageobjects/OnboardingPage";
import { LoginPage } from "../pageobjects/LoginPage";
import { PerfilPage } from "../pageobjects/PerfilPage";
import { CheckoutPage } from "../pageobjects/CheckoutPage";
import { CompartilharPage } from "../pageobjects/CompartilharPage";
import { AdvisorPage } from "../pageobjects/AdvisorPage";
import { getCredentials } from "../utils/credentials";
import {
    anexarCrashDoAppSeFechou,
    configurarFechadorDeBanner,
    anexarPrint,
    limparLogDeCrash,
    rotularTeste,
    step,
} from "../utils/allure-helpers";
import allure from '@wdio/allure-reporter';

// Aramis Advisor (Marcio, 2026-12-03, Parte B do plano .planning/plans/2026-12-03-teste-advisor.md).
// Drafts android/45 (1.23.3/563) e ios/52 (1.23.3/409); o 1.24.1 não foi capturado nessas telas.
//   - Deslogado: FAB → aviso → Cancel (Home); aba → aviso → Sign in → Login (substitui o login direto).
//   - Logado: chat → sugestão → resposta → opção → looks → 1º look → tamanho da 1ª peça → Add → Mochila
//     com a peça no tamanho gravado → chat reaberto vazio → histórico com a conversa → fecha.
//   - Fora (plano): foto, Like/Dislike, Add all, flags desligadas como cenário. O onboarding do Advisor
//     não é validado aqui (só passa por ele se aparecer).
//   - Advisor ausente (sem aba e sem FAB): development → liga o `advisorEnabled` no Painel (no iOS 1.24.1/414
//     ele veio desligado, CI Run #70); production (sem Painel) → falha nomeada. Mesma regra nas duas.
//   - Mochila esvaziada logo depois do login e no fim.
//
// Rodar (AVD, quem roda é o Marcio):
//   npx wdio run ./wdio.conf.ts --spec test/specs/08-advisor.spec.ts

// Código do brinde "Wine Pack Aramis 2026" na Mochila.
const WINE_PACK = '604300';

describe('Advisor', () => {
    it('Advisor: aviso deslogado, conversa, look e peça na Mochila', async function (this: Mocha.Context) {
        const homePage = new HomePage();
        const onboardingPage = new OnboardingPage();
        const loginPage = new LoginPage();
        const perfilPage = new PerfilPage();
        const checkoutPage = new CheckoutPage();
        const compartilharPage = new CompartilharPage();
        const advisorPage = new AdvisorPage();

        const { user, password } = await getCredentials();

        configurarFechadorDeBanner(() => homePage.fechaBanner());
        await rotularTeste('advisor', 'Advisor: aviso deslogado, conversa, look e peça na Mochila');

        let tamanhoEscolhido = '';
        let mochilaLida = '';
        let flagLigada = false;

        await limparLogDeCrash();

        try {
            await step('onboardingPage.abrirApp() - primeiro acesso', async () => { await onboardingPage.abrirApp(); });
            await step('homePage.ativarApp() - onboarding e termos', () => homePage.ativarApp());
            await step('homePage.validarHome()', () => homePage.validarHome());

            // Advisor na Home (aba ou FAB). Sem ele: development liga a flag; production falha.
            let presente = false;
            await step('advisorPage.advisorNaTela()', async () => { presente = await advisorPage.advisorNaTela(); });
            if (!presente) {
                let development = false;
                await step('homePage.abrirPerfil() - Painel (Advisor ausente)', () => homePage.abrirPerfil());
                await step('perfilPage.abrirPainelDeControle() - profile', async () => {
                    development = await perfilPage.abrirPainelDeControle();
                });
                if (!development) {
                    throw new Error('Advisor ausente na Home (sem tab-advisor e sem personal-shopper-fab) e o build não tem Painel de controle (profile production): a flag não pôde ser ligada.');
                }
                await step('perfilPage.ligarFlagNoPainel("advisorEnabled")', () => perfilPage.ligarFlagNoPainel('advisorEnabled'));
                await step('perfilPage.fecharPainel()', () => perfilPage.fecharPainel());
                await step('homePage.irParaHome()', () => homePage.irParaHome());
                await step('advisorPage.advisorNaTela() - depois de ligar a flag', async () => {
                    if (!(await advisorPage.advisorNaTela(15000))) {
                        throw new Error('Advisor ausente na Home mesmo depois de ligar o advisorEnabled no Painel de controle.');
                    }
                });
                flagLigada = true;
            }

            // Deslogado: FAB → aviso → Cancel; aba → aviso → Sign in → Login.
            await step('advisorPage.abrirAvisoDeslogado("fab")', () => advisorPage.abrirAvisoDeslogado('fab'));
            await step('advisorPage.cancelarAviso()', () => advisorPage.cancelarAviso());
            await step('advisorPage.abrirAvisoDeslogado("aba")', () => advisorPage.abrirAvisoDeslogado('aba'));
            await step('advisorPage.entrarPeloAviso()', () => advisorPage.entrarPeloAviso());
            await step('loginPage.preencherEmail()', () => loginPage.preencherEmail(user));
            await step('loginPage.preencherSenha()', () => loginPage.preencherSenha(password));
            await step('loginPage.entrar()', () => loginPage.entrar(`conta "${user}"`));
            await step('homePage.validarHome() - depois do login', () => homePage.validarHome());

            // Mochila vazia antes da peça do look (sobra de execução anterior na conta).
            await step('checkoutPage.esvaziarMochila() - início', () => checkoutPage.esvaziarMochila());
            await step('homePage.irParaHome() - depois de esvaziar', () => homePage.irParaHome());

            // Conversa até os looks e peça na Mochila.
            await step('advisorPage.abrirChatPelaAba()', () => advisorPage.abrirChatPelaAba());
            await step('advisorPage.conversarAteOsLooks()', () => advisorPage.conversarAteOsLooks());
            await step('advisorPage.abrirPrimeiroLook()', () => advisorPage.abrirPrimeiroLook());
            await step('advisorPage.adicionarPrimeiraPeca()', async () => {
                tamanhoEscolhido = await advisorPage.adicionarPrimeiraPeca();
                allure.addArgument('Tamanho da peça', tamanhoEscolhido);
            });
            await step('advisorPage.abrirMochilaPeloLook()', () => advisorPage.abrirMochilaPeloLook());
            await step('Mochila: 1 peça, no tamanho gravado no look', async () => {
                const itens = await compartilharPage.lerMochila();
                mochilaLida = itens.map((i) => `${i.id} ${i.tamanho} x${i.quantidade}`).join(' ; ') || 'vazia';
                console.log(`🎒 Mochila: ${mochilaLida}`);
                // Só o brinde Wine Pack (604300, R$ 1,00; CI Run #76 e #79) não quebra o teste: gera aviso com
                // print. Qualquer outro item a mais é falha (Marcio, 2026-12-15). Vale nas duas plataformas.
                const brinde = itens.filter((i) => i.id === WINE_PACK);
                const pecas = itens.filter((i) => i.id !== WINE_PACK);
                if (brinde.length) {
                    const lista = brinde.map((i) => `${i.id} ${i.tamanho} x${i.quantidade}`).join(' ; ');
                    console.log(`⚠ Mochila: Wine Pack que o teste não adicionou (${lista}) — só aviso`);
                    await anexarPrint(`Aviso — Wine Pack na Mochila (${lista})`);
                    allure.addArgument('Wine Pack na Mochila', lista);
                }
                if (pecas.length !== 1) {
                    throw new Error(`Mochila depois do Add do look: esperado 1 produto, lidos ${pecas.length} (${mochilaLida}).`);
                }
                const numero = (s: string) => (s.match(/[0-9]+|[A-Z]{1,3}$/) ?? [''])[0];
                const naMochila = numero(pecas[0].tamanho.trim());
                const noLook = numero(tamanhoEscolhido.trim());
                if (!naMochila || naMochila !== noLook) {
                    throw new Error(`Mochila: tamanho "${pecas[0].tamanho}" diferente do gravado no look ("${tamanhoEscolhido}").`);
                }
                console.log(`✅ Mochila confere: 1 peça, tamanho ${noLook}`);
            });

            // Chat reaberto vazio e conversa no histórico.
            // A aba guarda a pilha (look aberto): fecha look → resultados → chat antes de reabrir (AVD 1.24.1/567).
            await step('advisorPage.fecharPilhaDoAdvisor() - depois da Mochila', () => advisorPage.fecharPilhaDoAdvisor());
            await step('advisorPage.abrirChatPelaAba() - de novo', () => advisorPage.abrirChatPelaAba());
            await step('advisorPage.validarChatVazio()', () => advisorPage.validarChatVazio());
            await step('advisorPage.reabrirConversaPeloHistorico()', () => advisorPage.reabrirConversaPeloHistorico());
            await step('advisorPage.fecharChat()', () => advisorPage.fecharChat());

            // Mochila vazia no fim.
            await step('checkoutPage.esvaziarMochila() - fim', () => checkoutPage.esvaziarMochila());
        } catch (erro) {
            await anexarCrashDoAppSeFechou();
            throw erro;
        } finally {
            allure.addAttachment(
                'Evidências do Advisor',
                `Conta: ${user}\n` +
                `advisorEnabled ligado pelo teste: ${flagLigada ? 'sim' : 'não (Advisor já na Home)'}\n` +
                `Tamanho gravado na peça: ${tamanhoEscolhido || 'não lido'}\n` +
                `Mochila depois do Add: ${mochilaLida || 'não lida'}\n`,
                'text/plain'
            );
        }
    }).timeout(20 * 60 * 1000);
});
