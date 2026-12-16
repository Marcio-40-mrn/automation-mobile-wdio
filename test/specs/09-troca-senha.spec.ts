import { HomePage } from "../pageobjects/HomePage";
import { OnboardingPage } from "../pageobjects/OnboardingPage";
import { LoginPage } from "../pageobjects/LoginPage";
import { PerfilPage } from "../pageobjects/PerfilPage";
import { RecuperarSenhaPage } from "../pageobjects/RecuperarSenhaPage";
import { SiteRecuperacaoPage } from "../pageobjects/SiteRecuperacaoPage";
import { emailDaTrocaDeSenha } from "../utils/contas-troca-senha";
import { lerLinkDeTrocaDeSenha } from "../utils/email-qa";
import { gerarDadosCadastro } from "../utils/massa";
import {
    anexarCrashDoAppSeFechou,
    configurarFechadorDeBanner,
    limparLogDeCrash,
    rotularTeste,
    step,
} from "../utils/allure-helpers";
import allure from '@wdio/allure-reporter';

// Troca de senha pelo link do e-mail (Marcio, 2026-12-10; plano `plans/2026-12-10-teste-troca-senha.md`).
// Spec separado do `04` e conta FIXA por aparelho (12 contas, `test/utils/contas-troca-senha.ts`), já criadas.
// Fluxo: Login → "Esqueci a senha" → e-mail do aparelho → link lido na caixa do QA → site no navegador do
// celular → senha nova sorteada → "Trocar senha" → volta ao app → login com a senha nova.
// Validado de ponta a ponta em 2026-12-10, com specs descartáveis: Android 1.25.0/576 (AVD), Samsung Galaxy
// S25 Ultra (Remote Access) e iPhone 17 Pro / iOS 26.3.1 (Remote Access).
// A senha nova não vai para o Allure nem para o log (só o tamanho, pelo `LoginPage.preencherSenha`).
const TITULO = 'Troca de senha pelo link do e-mail';

describe('Alteração de senha', () => {
    it(TITULO, async function (this: Mocha.Context) {
        this.timeout(15 * 60 * 1000);
        const homePage = new HomePage();
        const onboardingPage = new OnboardingPage();
        const loginPage = new LoginPage();
        const perfilPage = new PerfilPage();
        const recuperarSenhaPage = new RecuperarSenhaPage();
        const sitePage = new SiteRecuperacaoPage();

        configurarFechadorDeBanner(() => homePage.fechaBanner());
        await rotularTeste('troca-senha', TITULO);
        await limparLogDeCrash();

        const email = await emailDaTrocaDeSenha();
        allure.addArgument('Conta da troca de senha', email);
        console.log(`🔑 Conta da troca de senha: ${email}`);
        const senhaNova = gerarDadosCadastro('troca-senha').senha;

        try {
            await step('onboardingPage.abrirApp() - primeiro acesso', async () => { await onboardingPage.abrirApp(); });
            await step('homePage.ativarApp() - onboarding e termos', () => homePage.ativarApp());
            await step('homePage.validarHome()', () => homePage.validarHome());
            await step('homePage.abrirPerfil()', () => homePage.abrirPerfil());
            await step('loginPage.abrirLogin()', () => loginPage.abrirLogin());

            await step('recuperarSenhaPage.abrirEsqueciASenha()', () => recuperarSenhaPage.abrirEsqueciASenha());
            await step(`recuperarSenhaPage.pedirLink(${email})`, () => recuperarSenhaPage.pedirLink(email));
            // 60 s antes do envio: cobre diferença de relógio entre o host e o Gmail.
            const desde = Date.now() - 60_000;
            await step('recuperarSenhaPage.enviar()', () => recuperarSenhaPage.enviar());

            let link = '';
            await step('lerLinkDeTrocaDeSenha() - caixa do QA', async () => {
                const lido = await lerLinkDeTrocaDeSenha(email, desde);
                link = lido.link;
                console.log(`📧 Link recebido em ${lido.segundos} s`);
                allure.addArgument('Link recebido em (s)', String(lido.segundos));
            });

            await step('sitePage.abrirLink()', () => sitePage.abrirLink(link));
            await step('sitePage.trocarSenha()', () => sitePage.trocarSenha(senhaNova));
            await step('sitePage.validarTrocaAceita()', () => sitePage.validarTrocaAceita());
            await step('sitePage.fecharNavegador()', () => sitePage.fecharNavegador());

            await step('recuperarSenhaPage.voltarAoLogin()', () => recuperarSenhaPage.voltarAoLogin());
            await step('loginPage.preencherEmail()', () => loginPage.preencherEmail(email));
            await step('loginPage.preencherSenha() - senha nova', () => loginPage.preencherSenha(senhaNova));
            await step('loginPage.entrar() - senha nova', () => loginPage.entrar(`conta "${email}" com a senha nova`));
            await step('homePage.validarHome() - logado', () => homePage.validarHome());
            await step('homePage.abrirPerfil() - logado', () => homePage.abrirPerfil());
            await step('perfilPage.validarLogado()', () => perfilPage.validarLogado());
            console.log('✅ Login com a senha nova');
        } catch (erro) {
            await anexarCrashDoAppSeFechou();
            throw erro;
        } finally {
            // Falha no meio do site: o navegador também é fechado (não faz nada se já fechou).
            await sitePage.fecharNavegador();
        }
    });
});
