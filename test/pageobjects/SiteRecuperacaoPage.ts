import { BasePage } from "./BasePage";
import { driver, $, $$ } from '@wdio/globals'
import { anexarPrint } from "../utils/allure-helpers";

// Página de troca de senha do site (`https://www.aramis.com.br/login/password/recovery?key=<uuid>`),
// aberta no navegador do celular pelo link do e-mail. O link não abre no app (no Android o
// `assetlinks.json` do `www` não casa com o certificado do APK — STATE 2026-11-18).
//
// Mesmo fluxo e mesma validação nas duas plataformas; muda só COMO a página é lida (decisão do Marcio,
// 2026-12-10, tabela Android × iOS do REQUIREMENTS):
// - Android: o conteúdo da página NÃO está na árvore do UiAutomator2 (só a barra de endereço). O teste
//   entra no contexto web do Chrome (`WEBVIEW_chrome`) e preenche pelo DOM. Provado no AVD (576) e no
//   Samsung Galaxy S25 Ultra (Remote Access), sem configuração nova: o Appium baixa o ChromeDriver sozinho
//   (`--relaxed-security`). O `setValue` + clique do WebDriver NÃO trocou a senha no S25 Ultra (1 de 1, causa
//   não provada); o setter nativo do `value` + eventos `input`/`change` + `click()` pelo JS trocou (AVD e S25U).
// - iOS: no Safari a página ENTRA na árvore do XCUITest: 2 `XCUIElementTypeSecureTextField` e o botão
//   "TROCAR SENHA" por label (iPhone 17 Pro, 1 de 1).
// Validação: a página sai do formulário de recuperação (Android pela URL; iOS pela ausência dos 2 campos
// de senha). A prova final é o login no app com a senha nova (no spec).
// reCAPTCHA (selo visível): não bloqueou em nenhuma das 3 trocas de 2026-12-10.

const CHROME = 'com.android.chrome';
const SAFARI = 'com.apple.mobilesafari';
const CONTEXTO_WEB = 'WEBVIEW_chrome';
const TRECHO_URL = '/login/password/recovery';
const CAMPOS_SENHA_IOS = '-ios class chain:**/XCUIElementTypeSecureTextField';
const BOTAO_TROCAR_IOS = '-ios predicate string:type == "XCUIElementTypeButton" AND label CONTAINS[c] "TROCAR"';

export class SiteRecuperacaoPage extends BasePage {
    private abaDoLink = '';
    private navegadorAberto = false;

    // Abre o link no navegador do sistema e confere que ele ficou em primeiro plano.
    // iOS: fecha o Safari antes. No iPhone 15 Pro Max (iOS 17.3.1) o Safari já vem aberto em segundo plano e,
    // nele, a página fica fora da árvore do XCUITest. Provado no Device Farm em 2026-12-16 (app 1.25.0), na
    // mesma execução: Safari já aberto = 0 campos em 62 s; fechado e reaberto com o mesmo link = 2 campos em 1 s.
    async abrirLink(link: string) {
        const ios = process.env.PLATFORM === 'ios';
        this.navegadorAberto = true;
        if (ios) {
            await driver.execute('mobile: terminateApp', { bundleId: SAFARI });
            await driver.pause(2000);
            const estado = await driver.execute('mobile: queryAppState', { bundleId: SAFARI });
            console.log(Number(estado) === 1
                ? '🌐 Safari fechado antes de abrir o link'
                : `⚠ Safari não fechou antes de abrir o link (estado ${estado})`);
        }
        await driver.execute('mobile: deepLink', ios ? { url: link, bundleId: SAFARI } : { url: link, package: CHROME });
        const inicio = Date.now();
        let ativo = '';
        while (Date.now() - inicio < 20000) {
            ativo = ios
                ? String(((await driver.execute('mobile: activeAppInfo').catch(() => ({}))) as { bundleId?: string }).bundleId ?? '')
                : await driver.getCurrentPackage().catch(() => '');
            if (ativo === (ios ? SAFARI : CHROME)) {
                console.log(`🌐 Link aberto no ${ios ? 'Safari' : 'Chrome'}`);
                return;
            }
            await driver.pause(1000);
        }
        await anexarPrint('Site — navegador não abriu');
        throw new Error(`Site: o navegador não ficou em primeiro plano em 20 s depois do link (app ativo: "${ativo}").`);
    }

    // Grava a senha nova nos 2 campos e toca em "Trocar senha".
    async trocarSenha(nova: string) {
        if (process.env.PLATFORM === 'ios') return this.trocarSenhaIOS(nova);
        await this.entrarNaAbaDoLink();
        try {
            const pronto = await driver.waitUntil(
                () => driver.execute(() =>
                    !!document.querySelector('input[name="newPassword"]') &&
                    !!document.querySelector('input[name="newPasswordConfirmation"]')),
                { timeout: 30000, interval: 1000 },
            ).then(() => true).catch(() => false);
            if (!pronto) throw new Error('Site (Android): os campos newPassword/newPasswordConfirmation não apareceram em 30 s.');

            const r = await driver.execute((valor: string) => {
                const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
                const campos = ['newPassword', 'newPasswordConfirmation']
                    .map((n) => document.querySelector(`input[name="${n}"]`) as HTMLInputElement);
                for (const c of campos) {
                    c.focus();
                    set.call(c, valor);
                    c.dispatchEvent(new Event('input', { bubbles: true }));
                    c.dispatchEvent(new Event('change', { bubbles: true }));
                    c.blur();
                }
                const preenchidos = campos.every((c) => c.value === valor);
                const botao = Array.from(document.querySelectorAll('button'))
                    .find((b) => /trocar/i.test(b.textContent || '')) as HTMLButtonElement | undefined;
                if (preenchidos && botao) botao.click();
                return { preenchidos, botao: !!botao };
            }, nova);
            if (!r.preenchidos) throw new Error('Site (Android): os 2 campos de senha não ficaram com o valor gravado.');
            if (!r.botao) throw new Error('Site (Android): botão "Trocar senha" não achado na página.');
            console.log('🌐 Senha gravada nos 2 campos e "Trocar senha" tocado (contexto web)');
        } finally {
            await driver.switchContext('NATIVE_APP').catch(() => {});
        }
    }

    // Confere que a página saiu do formulário de recuperação (até 30 s).
    // iOS: o formulário tem 2 campos de senha; aceita a troca quando sobram menos de 2. A página seguinte
    // (login do site) tem 1 campo "Senha" (CI Run #79, iPhone 13, iOS 1.25.0/431: senha trocada e o teste
    // falhava esperando 0 campos).
    async validarTrocaAceita() {
        if (process.env.PLATFORM === 'ios') {
            const saiu = await driver.waitUntil(
                async () => (await $$(CAMPOS_SENHA_IOS).length) < 2,
                { timeout: 30000, interval: 1000 },
            ).then(() => true).catch(() => false);
            if (!saiu) {
                await anexarPrint('Site — continuou no formulário');
                throw new Error('Site (iOS): os campos de senha continuaram na tela 30 s depois de "Trocar senha".');
            }
            console.log('✅ Senha trocada no site (formulário de 2 campos saiu da tela)');
            return;
        }
        await driver.switchContext(CONTEXTO_WEB);
        let url = '';
        try {
            await driver.switchToWindow(this.abaDoLink);
            const inicio = Date.now();
            while (Date.now() - inicio < 30000) {
                url = await driver.getUrl();
                if (!url.includes(TRECHO_URL)) break;
                await driver.pause(1000);
            }
        } finally {
            await driver.switchContext('NATIVE_APP').catch(() => {});
        }
        if (url.includes(TRECHO_URL)) {
            await anexarPrint('Site — continuou no formulário');
            throw new Error('Site (Android): a página continuou no formulário de recuperação 30 s depois de "Trocar senha".');
        }
        console.log(`✅ Senha trocada no site (foi para ${new URL(url).pathname})`);
    }

    // Fecha o navegador aberto pelo `abrirLink` (Marcio, 2026-12-15, app 1.25.0): sem isto ele ficava na tela
    // depois do teste. Android: fecha a aba do link e encerra o Chrome. iOS: encerra o Safari (a aba pode
    // continuar guardada nele). Só avisa se não fechar: não é falha do app. Sem navegador aberto, não faz nada.
    async fecharNavegador() {
        if (!this.navegadorAberto) return;
        const ios = process.env.PLATFORM === 'ios';
        const nome = ios ? 'Safari' : 'Chrome';
        if (!ios && this.abaDoLink) {
            try {
                await driver.switchContext(CONTEXTO_WEB);
                await driver.switchToWindow(this.abaDoLink);
                await driver.closeWindow();
                this.abaDoLink = '';
                console.log('🌐 Aba do link fechada');
            } catch (e) {
                console.warn(`⚠ Site: a aba do link não fechou (${e instanceof Error ? e.message.slice(0, 200) : e})`);
            } finally {
                await driver.switchContext('NATIVE_APP').catch(() => {});
            }
        }
        try {
            await driver.execute('mobile: terminateApp', ios ? { bundleId: SAFARI } : { appId: CHROME });
            // queryAppState: 1 = não está rodando.
            const estado = await driver.execute('mobile: queryAppState', ios ? { bundleId: SAFARI } : { appId: CHROME });
            if (Number(estado) === 1) {
                this.navegadorAberto = false;
                console.log(`🌐 ${nome} fechado`);
            } else {
                console.warn(`⚠ Site: o ${nome} continua aberto depois do terminateApp (queryAppState=${estado})`);
            }
        } catch (e) {
            console.warn(`⚠ Site: o ${nome} não fechou (${e instanceof Error ? e.message.slice(0, 200) : e})`);
        }
    }

    // Android: entra no contexto web do Chrome e acha a aba do link pela URL (a chave do link não vai para log).
    private async entrarNaAbaDoLink() {
        const inicio = Date.now();
        const temContexto = await driver.waitUntil(
            async () => ((await driver.getContexts()) as unknown[]).map(String).includes(CONTEXTO_WEB),
            { timeout: 30000, interval: 1000 },
        ).then(() => true).catch(() => false);
        if (!temContexto) {
            await anexarPrint('Site — sem contexto web');
            throw new Error(`Site (Android): o contexto ${CONTEXTO_WEB} não apareceu em 30 s.`);
        }
        try {
            await driver.switchContext(CONTEXTO_WEB);
        } catch (e) {
            throw new Error(`Site (Android): não entrou no contexto ${CONTEXTO_WEB} (${e instanceof Error ? e.message.slice(0, 200) : e}).`);
        }
        console.log(`🌐 Contexto web em ${Date.now() - inicio} ms`);

        const ateAqui = Date.now();
        while (Date.now() - ateAqui < 30000) {
            for (const aba of await driver.getWindowHandles()) {
                await driver.switchToWindow(aba);
                if ((await driver.getUrl()).includes(TRECHO_URL)) {
                    this.abaDoLink = aba;
                    return;
                }
            }
            await driver.pause(1000);
        }
        await driver.switchContext('NATIVE_APP').catch(() => {});
        throw new Error('Site (Android): nenhuma aba do Chrome com o link de recuperação em 30 s.');
    }

    private async trocarSenhaIOS(nova: string) {
        const apareceu = await driver.waitUntil(
            async () => (await $$(CAMPOS_SENHA_IOS).length) >= 2,
            { timeout: 120000, interval: 3000 },
        ).then(() => true).catch(() => false);
        if (!apareceu) {
            await anexarPrint('Site — formulário não apareceu');
            throw new Error('Site (iOS): os 2 campos de senha não apareceram no Safari em 120 s.');
        }
        // Confere o tamanho digitado em cada campo (o Safari expõe 1 "•" por caractere) antes de enviar.
        // Device Farm, 2026-12-16, iPhone 15 Pro Max: a digitação da confirmação começou com o cursor ainda no
        // 1º campo (18 e 8 caracteres em vez de 13 e 13) e o site não trocou a senha.
        let tamanhos: number[] = [];
        for (let tentativa = 1; tentativa <= 3; tentativa++) {
            for (let i = 0; i < 2; i++) {
                const campo = (await $$(CAMPOS_SENHA_IOS))[i];
                await campo.click();
                await driver.pause(1000);
                await campo.setValue(nova);
            }
            await driver.pause(500);
            tamanhos = [];
            for (let i = 0; i < 2; i++) {
                const valor = String((await (await $$(CAMPOS_SENHA_IOS))[i].getAttribute('value')) ?? '');
                tamanhos.push((valor.match(/•/g) ?? []).length);
            }
            if (tamanhos.every((t) => t === nova.length)) break;
            console.log(`⚠ Site (iOS): campos com ${tamanhos.join(' e ')} caracteres, esperado ${nova.length} em cada (tentativa ${tentativa}/3)`);
        }
        if (!tamanhos.every((t) => t === nova.length)) {
            await anexarPrint('Site — senha digitada incompleta');
            throw new Error(`Site (iOS): os campos ficaram com ${tamanhos.join(' e ')} caracteres, esperado ${nova.length} em cada, depois de 3 tentativas.`);
        }
        console.log(`⌨ Senha conferida nos 2 campos (${nova.length} caracteres em cada)`);
        const botao = await $(BOTAO_TROCAR_IOS);
        if (!(await botao.isDisplayed().catch(() => false))) {
            await driver.execute('mobile: hideKeyboard').catch(() => {});
        }
        await botao.click();
        console.log('🌐 Senha gravada nos 2 campos e "Trocar senha" tocado (Safari)');
    }
}
