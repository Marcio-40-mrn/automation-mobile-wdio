import { BasePage, seletorTestId } from "./BasePage";
import { driver, $ } from '@wdio/globals'
import { anexarPrint } from "../utils/allure-helpers";

// "Esqueci a senha" no app: Login → `login-forgot-password` → e-mail → `forgot-password-submit` →
// "Check your e-mail" (`forgot-password-back-to-login`, `forgot-password-resend`).
// Validado em 2026-12-10 (spec descartável): Android 1.25.0/576 no AVD e Samsung Galaxy S25 Ultra
// (Remote Access); iOS no iPhone 17 Pro / iOS 26.3.1 (Remote Access, build não lido).
//
// iOS: o campo de e-mail NÃO tem testID — é um `Other` com `name="E-mail"` (como os campos do endereço,
// `EnderecoPage`). Toque no centro do rect, teclado aberto, e uma tecla W3C por caractere (o `driver.keys`
// com "." quebra no WDA; `hasKeyboardFocus` não achou nada). Testid pedido ao time do app (Marcio,
// 2026-12-10). O efeito é conferido pelo `forgot-password-submit` habilitado.
// iOS: o 1º toque no `forgot-password-submit` não levou ao "Check your e-mail" em 15 s (1 de 1); o 2º levou.

const ID_ESQUECI = 'login-forgot-password';
const ID_EMAIL = 'forgot-password-email-input';
const ID_ENVIAR = 'forgot-password-submit';
const ID_VOLTAR_LOGIN = 'forgot-password-back-to-login';
const ID_ENTRAR = 'login-submit-button';
const APP_ID = 'com.aramis.ecomm';

const CAMPO_EMAIL_IOS = `-ios predicate string:name == "${ID_EMAIL}" OR (type == "XCUIElementTypeOther" AND name == "E-mail")`;
const TECLADO_IOS = '-ios class chain:**/XCUIElementTypeKeyboard';
const PAUSA_TECLA_IOS = 120;

export class RecuperarSenhaPage extends BasePage {

    // Da tela de Login para a do "Esqueci a senha"; até 3 toques, conferido pelo botão de enviar.
    async abrirEsqueciASenha() {
        const enviar = $(seletorTestId(ID_ENVIAR));
        for (let toque = 1; toque <= 3; toque++) {
            await this.fechaBanner();
            await (await $(seletorTestId(ID_ESQUECI))).click();
            if (await enviar.waitForExist({ timeout: 10000 }).then(() => true).catch(() => false)) {
                console.log('🔑 Tela "Esqueci a senha" aberta');
                return;
            }
            console.log(`⚠ Toque ${toque}/3 em ${ID_ESQUECI} não abriu a tela do e-mail`);
        }
        await anexarPrint('Esqueci a senha — tela não abriu');
        throw new Error(`Esqueci a senha: 3 toques em ${ID_ESQUECI} e o ${ID_ENVIAR} não apareceu.`);
    }

    // Digita o e-mail da conta e confere: Android pelo texto do campo; iOS pelo enviar habilitado
    // (o campo do iOS não expõe o valor).
    async pedirLink(email: string) {
        if (process.env.PLATFORM === 'ios') {
            await this.digitarEmailIOS(email);
            const habilitado = await $(seletorTestId(ID_ENVIAR)).isEnabled().catch(() => false);
            if (!habilitado) {
                await anexarPrint('Esqueci a senha — enviar desabilitado');
                throw new Error(`Esqueci a senha (iOS): ${ID_ENVIAR} continuou desabilitado depois de digitar o e-mail.`);
            }
            return;
        }
        const campo = await $(seletorTestId(ID_EMAIL));
        await campo.waitForDisplayed({ timeout: 20000 });
        await campo.setValue(email);
        const lido = await campo.getText();
        if (lido !== email) {
            await anexarPrint('Esqueci a senha — e-mail digitado errado');
            throw new Error(`Esqueci a senha (Android): o campo ficou com "${lido}", esperado "${email}".`);
        }
    }

    private async digitarEmailIOS(email: string) {
        const campo = await $(CAMPO_EMAIL_IOS);
        await campo.waitForExist({ timeout: 20000 });
        const r = await driver.getElementRect(await campo.elementId);
        let teclado = false;
        for (let toque = 1; toque <= 3 && !teclado; toque++) {
            await this.tocarPonto(r.x + r.width / 2, r.y + r.height / 2);
            teclado = await $(TECLADO_IOS).waitForExist({ timeout: 5000 }).then(() => true).catch(() => false);
            if (!teclado) console.log(`⚠ Toque ${toque}/3 no campo de e-mail não abriu o teclado`);
        }
        if (!teclado) throw new Error('Esqueci a senha (iOS): 3 toques no campo de e-mail e o teclado não abriu.');
        for (const caractere of email) {
            await this.teclaW3C(caractere);
            await driver.pause(PAUSA_TECLA_IOS);
        }
        await driver.pause(1000);
    }

    // Envia o pedido; até 2 toques, conferido pela tela "Check your e-mail".
    async enviar() {
        for (let toque = 1; toque <= 2; toque++) {
            await (await $(seletorTestId(ID_ENVIAR))).click();
            if (await $(seletorTestId(ID_VOLTAR_LOGIN)).waitForExist({ timeout: 15000 }).then(() => true).catch(() => false)) {
                console.log('📨 Pedido de troca de senha enviado ("Check your e-mail")');
                return;
            }
            console.log(`⚠ Toque ${toque}/2 em ${ID_ENVIAR} não levou ao "Check your e-mail" em 15 s`);
        }
        await anexarPrint('Esqueci a senha — envio sem confirmação');
        throw new Error(`Esqueci a senha: 2 toques em ${ID_ENVIAR} e o ${ID_VOLTAR_LOGIN} não apareceu.`);
    }

    // Volta do navegador para o app e chega à tela de Login (o app ficou no "Check your e-mail").
    // No iOS o banner do Insider (raspadinha) apareceu por cima ao voltar (1 de 1).
    async voltarAoLogin() {
        if (process.env.PLATFORM === 'ios') {
            await driver.execute('mobile: activateApp', { bundleId: APP_ID });
        } else {
            await driver.execute('mobile: activateApp', { appId: APP_ID });
        }
        await driver.pause(3000);
        await this.fechaBanner();
        const voltar = await $(seletorTestId(ID_VOLTAR_LOGIN));
        if (await voltar.isDisplayed().catch(() => false)) {
            await voltar.click();
        }
        const naTela = await $(seletorTestId(ID_ENTRAR)).waitForExist({ timeout: 15000 }).then(() => true).catch(() => false);
        if (!naTela) {
            await anexarPrint('Volta ao app — Login não apareceu');
            throw new Error(`Volta ao app: a tela de Login (${ID_ENTRAR}) não apareceu em 15 s.`);
        }
        console.log('↩ De volta ao Login do app');
    }
}
