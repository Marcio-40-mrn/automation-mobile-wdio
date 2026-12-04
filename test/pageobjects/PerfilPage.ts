import { BasePage, timewhait, scrollUntilVisible, seletorTestId } from "./BasePage";
import { driver, $ } from '@wdio/globals'
import allure from '@wdio/allure-reporter';
import { texto } from "../utils/textos";
import { anexarPrint } from "../utils/allure-helpers";

// Seletores deste arquivo NÃO VERIFICADOS em run: vêm das capturas do M5/06-01 e ficam "não
// verificados" até o run da fumaça (06-03 Tarefa 3). `menu-card` (4 cards) e `menu-list-button`
// (≥7 itens) repetem o testID, então só o content-desc/label distingue — seletor por texto,
// frágil (sem testID), centralizado em test/utils/textos.ts e usado só para LOCALIZAR, nunca
// para comparar o que a tela mostra.
const MAX_SWIPES_MENU = 14;

export class PerfilPage extends BasePage {

    async abrirFavoritos() {
        // Desde o build 500 (Android) e o 350 (iOS) o card tem testID próprio: o `menu-card`
        // genérico sumiu (captures-2026-10-09-build500/RESULTADO.md; ELEMENTOS-SEM-TESTID-IOS.md).
        const element = await $(seletorTestId('menu-card-favorites'));
        await this.waitForElement(element);
        if (process.env.PLATFORM === 'ios') await this.fechaBanner();
        await element.click();
        await driver.pause(timewhait);
    }

    // Menu → Coleção Especial (M9, ordem do Marcio, 2026-11-04). Mesmo id e mesmo código nas
    // duas plataformas; o item existe logado e deslogado. Android 1.22.9/530 (o 531 não foi
    // capturado): captures-2026-11-03-m9-colecao-especial-e-preco-100/18. iOS 1.22.9/372: draft ios/50.
    // Visível sem rolar no AVD e na janela 402x874; a rolagem cobre as telas menores do CI.
    async abrirColecaoEspecial() {
        const element = await $(seletorTestId('menu-item-richard-stad'));
        const achou = await scrollUntilVisible(element, MAX_SWIPES_MENU);
        if (!achou) {
            throw new Error(`Coleção Especial: o item do Menu (menu-item-richard-stad) não apareceu após ${MAX_SWIPES_MENU} swipes.`);
        }
        await this.fechaBanner();
        await element.click();
        await driver.pause(timewhait);
    }

    // Destino editorial, sem WebView: o título e o texto estão só na foto, então a prova é a
    // estrutura da tela. `editorial-tab-home` só existe aqui (a Home e o Menu usam `tab-*`).
    // `editorial-group-0` e `header-back-button` são checados por EXISTÊNCIA: no iOS o grupo vem
    // visible=false e no Android o voltar é NAF (isDisplayed não medido por Appium).
    // `editorial-home-root` não serve: no iOS também existe na Home. Não contar grupos: o número
    // varia no iOS (2 ou 7, draft ios/50). Conferido nos dumps: Android 18 × 20; iOS 09/20 × 10/21.
    async validarColecaoEspecial() {
        const abaEditorial = await $(seletorTestId('editorial-tab-home'))
            .waitForDisplayed({ timeout: 20000 })
            .then(() => true)
            .catch(() => false);
        // Android 1.23.3/563 (run local do Marcio, 2026-11-27): a aba e o voltar aparecem antes e o
        // conteúdo (`editorial-group-0`) chegou ~8 s depois (vídeo do Allure); o `isExisting()` sem
        // espera leu false com a tela carregando. Agora espera a existência por até 20 s, como a aba.
        // Nas duas plataformas (o método é o mesmo; no iOS o grupo vem visible=false, por isso existência).
        const conteudo = await $(seletorTestId('editorial-group-0'))
            .waitForExist({ timeout: 20000 })
            .then(() => true)
            .catch(() => false);
        const voltar = await $(seletorTestId('header-back-button')).isExisting().catch(() => false);
        const abaComum = await $(seletorTestId('tab-menu')).isDisplayed().catch(() => false);

        if (!abaEditorial || !conteudo || !voltar || abaComum) {
            allure.addAttachment('Coleção Especial — árvore da tela', await driver.getPageSource(), 'text/xml');
            throw new Error(
                `Coleção Especial não abriu: editorial-tab-home visível=${abaEditorial}, editorial-group-0=${conteudo}, ` +
                `header-back-button=${voltar}, tab-menu visível=${abaComum} (esperado: tudo true e tab-menu false).`
            );
        }

        const print = await driver.takeScreenshot();
        allure.addAttachment('Coleção Especial — tela de destino', Buffer.from(print, 'base64'), 'image/png');
        console.log('✅ Coleção Especial aberta (estrutura editorial na tela, tab bar comum fora)');
    }

    // Seletor do item "Sair" do Menu logado, compartilhado por logout() e validarLogado().
    // Android: o XPath estrutural do 06-03 (sem texto), VERBATIM do que logout() já usava e que
    // passou no AVD. iOS: menu-list-button + rótulo (texto só para LOCALIZAR, como o 06-03 fez).
    // O item só existe com a conta logada — no Menu deslogado não há "Sair" (draft android/28, 51).
    // Android: desde o build 500 o item tem testID próprio (`menu-item-logout`); o
    // `menu-list-button` genérico sumiu (captures-2026-10-09-build500/RESULTADO.md, capturas 20 e 72).
    // iOS: o mesmo `menu-item-logout` desde o build 350 (Button, label "Logout"; o predicate
    // `menu-list-button` + "Logout" do 335 devolveu 0 nós). Já está na árvore com visible=false no
    // topo do Menu; 2 swipes o trouxeram para a tela. fonte:
    // drafts/app-migrado/ios/captures-2026-10-15-build350-menu-logado/ (capturas 01 e 02).
    private seletorSair(): string {
        return seletorTestId('menu-item-logout');
    }

    async logout() {
        // "Sair"/"Logout" fica numa lista virtualizada e NÃO existe na árvore até ser montado
        // (Android: só aparece rolando — draft 24; iOS: o scrollto falha com "still not existing"
        // em vez de rolar). Por isso o laço de swipe + isDisplayed() nas duas plataformas.
        // fonte: Android captures-2026-09-29/48-menu-rolado.xml; iOS ACOES.md capturas 29 e 30.
        if (process.env.PLATFORM === 'ios') {
            const seletor = this.seletorSair();
            const achou = await this.rolaAteVisivelIOS(seletor, MAX_SWIPES_MENU);
            if (!achou) {
                throw new Error(`Logout: o item de sair do Menu (menu-item-logout) não apareceu após ${MAX_SWIPES_MENU} swipes.`);
            }

            const element = await $(seletor);
            await this.waitForElement(element);
            await this.fechaBanner();
            await element.click();
            await driver.pause(timewhait);
            return;
        }

        // Android SEM texto (o desc "Sair" muda com o idioma do aparelho). Na árvore do Menu logado
        // (48-menu-rolado.xml) os itens são irmãos separados por TextViews de seção:
        //   [seção] Troca, Ajuda, Central, Richard, Avalie | [seção] Configurações, Sair | [seção] Painel
        // "Sair" é o único menu-list-button cujo irmão anterior é outro menu-list-button que abre a
        // seção (precedido por não-botão) e cujo próximo irmão não é menu-list-button (fim da seção
        // ou fim da lista, se o Painel de controle não existir no build).
        const element = await $(this.seletorSair());
        const achou = await scrollUntilVisible(element, MAX_SWIPES_MENU);
        if (!achou) {
            throw new Error(`Logout: o item de sair do Menu (menu-list-button) não apareceu após ${MAX_SWIPES_MENU} swipes.`);
        }
        await element.click();
        await driver.pause(timewhait);
    }

    // No app migrado AS DUAS plataformas têm diálogo de confirmação (no app antigo o iOS não
    // tinha — por isso este método retornava cedo lá; não retorna mais):
    //   Android: AlertDialog nativo, botão positivo `android:id/button1` (id do sistema, sem
    //            texto). fonte: captures-2026-09-29/50-dialogo-logout.xml (draft android/28).
    //   iOS:     XCUIElementTypeAlert com Cancel/Logout (ACOES.md capturas 30 a 32, draft
    //            ios/28). O botão de confirmar é achado por class chain dentro do Alert pelo
    //            name — seletor por texto, frágil (sem testID); `~Logout` sozinho seria ambíguo
    //            com o menu-list-button. `mobile: alert accept` NÃO foi testado.
    // Depois de confirmar, o estado DESLOGADO é validado pelo destino (item de acesso ao Login
    // no Menu), com erro nomeado — nunca pelo retorno do clique.
    //
    // iOS, build 350 (captures-2026-10-15-build350-menu-logado, 03 e 04): o Alert "Logout" aparece
    // no getPageSource e no `mobile: alert getButtons` (["Cancel","Logout"]); confirmado por
    // `mobile: alert accept` com buttonLabel "Logout" e conferido na árvore (deslogou). O click no
    // Button do Alert não foi medido, por isso o iOS confirma pelo `mobile: alert`.
    async confirmarLogout() {
        const ios = process.env.PLATFORM === 'ios';
        const botao = ios ? '-ios class chain:**/XCUIElementTypeAlert' : "id:android:id/button1";

        const element = await $(botao);
        const apareceu = await element
            .waitForDisplayed({ timeout: 15000 })
            .then(() => true)
            .catch(() => false);
        // Sem diálogo NÃO é falha por si só: quem decide é o estado seguinte, validado abaixo.
        if (apareceu && ios) {
            await driver.execute('mobile: alert', { action: 'accept', buttonLabel: texto('logout.confirmar') });
            await driver.pause(timewhait);
        } else if (apareceu) {
            await element.click();
            await driver.pause(timewhait);
        } else {
            console.log('ℹ Diálogo de logout não apareceu em 15s — validando pelo estado do Menu');
        }

        // Deslogado = o Menu mostra de novo o acesso ao Login. iOS: o convite do topo OU o botão do
        // rodapé. Android: os `menu-card` ficam enabled=false SÓ com a conta deslogada (true logada),
        // no topo e com o Menu rolado — captures-2026-09-29/10-menu-deslogado.xml e 51-pos-logout.xml
        // (false) × 45-menu-logado.xml (true). O rodapé sozinho não bastou: no run local de
        // 2026-10-01 o logout foi confirmado no diálogo e o rodapé não apareceu em 20s (o Menu não
        // estava na posição rolada da captura 51). O topo por posição não serve (logado é o card da
        // conta, ver seletorAcessoLogin).
        const deslogou = await this.algumVisivel(
            process.env.PLATFORM === 'ios'
                ? [
                    // iOS, build 350: `menu-card-*` enabled=false só deslogado (captura 04 = false;
                    // 01 = true). O Menu fica rolado depois do logout, então o rodapé `login` também vale.
                    '-ios predicate string:name BEGINSWITH "menu-card-" AND enabled == 0',
                    this.seletorAcessoLogin('menu.acessoLogin'),
                    this.seletorAcessoLogin('menu.acessoLoginRodape'),
                ]
                : [
                    // Build 500+: `menu-card-*` no lugar do `menu-card` genérico, mesmo sinal enabled.
                    '-android uiautomator:new UiSelector().resourceIdMatches("menu-card-.*").enabled(false)',
                    this.seletorAcessoLogin('menu.acessoLoginRodape'),
                ],
            20000
        );
        if (!deslogou) {
            allure.addAttachment('Logout — árvore da tela', await driver.getPageSource(), 'text/xml');
            throw new Error(
                `Logout: a conta continua logada 20s depois (diálogo de confirmação ${apareceu ? 'confirmado' : 'não apareceu'}) — ` +
                'o Menu não voltou ao estado deslogado.'
            );
        }

        console.log('✅ Logout confirmado pelo estado da tela (acesso ao Login de volta no Menu)');
    }

    // Menu no estado LOGADO, por estrutura, nas duas plataformas (ver validarLogadoAndroid).
    async validarLogado() {
        // iOS desde o build 350 usa o mesmo sinal do Android: `menu-user-header` só logado e
        // `menu-login-button` só deslogado (captures-2026-10-15-build350-menu-logado, 01 × 04).
        return this.validarLogadoAndroid();
    }

    // Android, desde o build 500: logado = `menu-user-header` presente (o cabeçalho com o nome da
    // conta) e `menu-login-button` ausente (o "fazer login" do topo). Medido nos dois estados:
    // captures-2026-10-14-compra-pix-rodada2/03h-menu-logado.xml × 02a-menu-deslogado.xml.
    // O nome exibido não é comparado (regra: o teste não valida texto).
    private async validarLogadoAndroid() {
        const cabecalho = await $(seletorTestId('menu-user-header'))
            .waitForDisplayed({ timeout: 15000 })
            .then(() => true)
            .catch(() => false);
        if (!cabecalho) {
            throw new Error('Estado logado não confirmado: o cabeçalho da conta (menu-user-header) não apareceu no Menu em 15s.');
        }
        if (await $(seletorTestId('menu-login-button')).isDisplayed().catch(() => false)) {
            throw new Error('O Menu mostra o cabeçalho da conta E o botão de fazer login (menu-login-button): o login não refletiu no Menu.');
        }
        console.log('✅ Menu no estado logado (menu-user-header presente, menu-login-button ausente)');
    }

    // Rola o Menu até o fim e anexa o print ao Allure: a versão e o build ficam no rodapé, num
    // TextView sem id (captures-2026-10-14-compra-pix-rodada2/02b-menu-rodape.png). O print é a
    // evidência pedida; o texto da versão não é lido. Depois volta ao topo, onde ficam o acesso ao
    // Login e o cabeçalho da conta. `mobile: scrollGesture` devolve se ainda dá para rolar, então a
    // parada é o fim real da lista, não uma contagem fixa.
    //
    // iOS: `mobile: scrollGesture` é só do UiAutomator2. No build 349 um swipe para cima levou o
    // rodapé (versão e build) para a tela (captures-2026-10-15-compra-pix/10-menu-rodape); aqui
    // são 2, com `mobile: swipe`, e depois 2 para baixo para voltar ao topo.
    async anexarRodapeDoMenu() {
        if (process.env.PLATFORM === 'ios') {
            for (let i = 0; i < 2; i++) await driver.execute('mobile: swipe', { direction: 'up' });
            await driver.pause(1000);
            const printIOS = await driver.takeScreenshot();
            allure.addAttachment('Menu — rodapé com versão e build', Buffer.from(printIOS, 'base64'), 'image/png');
            console.log('📸 Print do rodapé do Menu (versão e build) anexado ao relatório');
            for (let i = 0; i < 2; i++) await driver.execute('mobile: swipe', { direction: 'down' });
            await driver.pause(1000);
            return;
        }

        const { width, height } = await driver.getWindowRect();
        const area = {
            left: Math.round(width * 0.1),
            top: Math.round(height * 0.2),
            width: Math.round(width * 0.8),
            height: Math.round(height * 0.6),
        };

        for (let i = 0; i < MAX_SWIPES_MENU; i++) {
            const podeMais = await driver.execute('mobile: scrollGesture', { ...area, direction: 'down', percent: 0.9 });
            if (!podeMais) break;
        }
        await driver.pause(1000);
        const print = await driver.takeScreenshot();
        allure.addAttachment('Menu — rodapé com versão e build', Buffer.from(print, 'base64'), 'image/png');
        console.log('📸 Print do rodapé do Menu (versão e build) anexado ao relatório');

        for (let i = 0; i < MAX_SWIPES_MENU; i++) {
            const podeMais = await driver.execute('mobile: scrollGesture', { ...area, direction: 'up', percent: 0.9 });
            if (!podeMais) break;
        }
        await driver.pause(1000);
    }

    // ---- Painel de controle (spec 07-carteira-digital, Marcio, 2026-12-03) ---------------------
    // O Painel (`menu-item-control-panel`, seção DEV no fim do Menu) só existe no profile
    // `development`; no `production` ele não está no app (Marcio, 2026-12-03). Por isso a presença do
    // item no fim do Menu é o que diz o profile. Android 1.23.3/563 e iOS 1.23.3/409:
    // captures-2026-11-30-build563-advisor-googlepay/03–06 e ios/captures-2026-11-30-advisor-googlepay/03–05.
    // Não capturado no 1.24.1.
    //
    // Rola o Menu até o fim, anexa o print (versão e build no rodapé) e, se o Painel existir, abre.
    // Devolve false no profile production (sem Painel). Destino validado: o item do Menu sai da tela
    // e o `header-back-button` do Painel aparece.
    async abrirPainelDeControle(): Promise<boolean> {
        const item = seletorTestId('menu-item-control-panel');
        let achou: boolean;
        if (process.env.PLATFORM === 'ios') {
            achou = await this.rolaAteVisivelIOS(item, 6);
        } else {
            const { width, height } = await driver.getWindowRect();
            const area = {
                left: Math.round(width * 0.1),
                top: Math.round(height * 0.2),
                width: Math.round(width * 0.8),
                height: Math.round(height * 0.6),
            };
            for (let i = 0; i < MAX_SWIPES_MENU; i++) {
                const podeMais = await driver.execute('mobile: scrollGesture', { ...area, direction: 'down', percent: 0.9 });
                if (!podeMais) break;
            }
            await driver.pause(1000);
            achou = await $(item).isDisplayed().catch(() => false);
        }
        await anexarPrint('Menu — fim (versão, build e Painel de controle)');
        if (!achou) {
            console.log('ℹ Profile production: o Menu não tem Painel de controle (menu-item-control-panel); nenhuma flag é ligada');
            allure.addArgument('Profile', 'production (sem Painel de controle)');
            return false;
        }
        allure.addArgument('Profile', 'development (Painel de controle presente)');
        await this.fechaBanner();
        await (await $(item)).click();
        const abriu = await driver
            .waitUntil(async () =>
                (await $(seletorTestId('header-back-button')).isDisplayed().catch(() => false)) &&
                !(await $(item).isDisplayed().catch(() => false)),
                { timeout: 15000, interval: 500 })
            .then(() => true)
            .catch(() => false);
        if (!abriu) {
            await anexarPrint('Painel de controle — não abriu');
            throw new Error('Painel de controle: o toque em menu-item-control-panel não abriu o Painel em 15s.');
        }
        console.log('🔧 Painel de controle aberto (profile development)');
        return true;
    }

    // Android: liga o `googlePayEnabled` (vem desligado e o `pm clear` desfaz o ajuste, draft 46). O
    // Switch não tem id: é o irmão seguinte do TextView com o nome da flag, que vira
    // "googlePayEnabled (override)" depois do toque (por isso o starts-with). Conferido com lxml nas
    // capturas 05 (checked=false) e 06 (checked=true) do 563. Estado lido pelo `checked`.
    async ligarGooglePayNoPainel() {
        const seletor = '//android.widget.TextView[starts-with(@text,"googlePayEnabled")]/following-sibling::android.widget.Switch[1]';
        const chave = await $(seletor);
        if (!(await scrollUntilVisible(chave, 8))) {
            await anexarPrint('Painel de controle — googlePayEnabled não encontrado');
            throw new Error('Painel de controle: a flag googlePayEnabled não apareceu no Painel.');
        }
        const ligada = async () => (await $(seletor).getAttribute('checked').catch(() => null)) === 'true';
        if (await ligada()) {
            console.log('🔧 googlePayEnabled já estava ligado no Painel');
            return;
        }
        await (await $(seletor)).click();
        const ligou = await driver.waitUntil(ligada, { timeout: 10000, interval: 500 }).then(() => true).catch(() => false);
        await anexarPrint('Painel de controle — googlePayEnabled');
        if (!ligou) {
            throw new Error('Painel de controle: o toque no switch do googlePayEnabled não o deixou ligado (checked=true) em 10s.');
        }
        console.log('🔧 googlePayEnabled ligado no Painel');
    }

    // iOS: liga o `applePayEnabled`. Só é chamado quando o Apple Pay NÃO está na lista de Pagamento,
    // ou seja, quando a flag está desligada; então um toque liga. O Switch do iOS vem sempre
    // `value="0"` (ligado ou não, captura 04 do 409), por isso o estado não é lido aqui: o efeito do
    // toque é conferido pelo nome da flag, que ganha "(override)", e a carteira é conferida de novo no
    // Pagamento. Switch = irmão anterior do StaticText da chave (conferido com lxml nas capturas 04 e 05).
    async ligarApplePayNoPainel() {
        const seletor = '//XCUIElementTypeStaticText[starts-with(@name,"applePayEnabled")]/preceding-sibling::XCUIElementTypeSwitch[1]';
        const sobreposta = '-ios predicate string:type == "XCUIElementTypeStaticText" AND name == "applePayEnabled (override)"';
        if (!(await this.rolaAteVisivelIOS(seletor, 8))) {
            await anexarPrint('Painel de controle — applePayEnabled não encontrado');
            throw new Error('Painel de controle: a flag applePayEnabled não apareceu no Painel.');
        }
        const jaSobreposta = await $(sobreposta).isExisting().catch(() => false);
        await (await $(seletor)).click();
        if (!jaSobreposta) {
            const tocou = await $(sobreposta).waitForExist({ timeout: 10000 }).then(() => true).catch(() => false);
            if (!tocou) {
                await anexarPrint('Painel de controle — applePayEnabled sem efeito');
                throw new Error('Painel de controle: o toque no switch do applePayEnabled não teve efeito (a flag não ficou "(override)") em 10s.');
            }
        } else {
            console.log('⚠ applePayEnabled já estava sobreposto antes do toque: o efeito é conferido no Pagamento');
        }
        await anexarPrint('Painel de controle — applePayEnabled');
        console.log('🔧 applePayEnabled alterado no Painel');
    }

    // Liga uma flag do Painel pelo nome (ex.: `advisorEnabled`). Só é chamado quando a função da flag NÃO
    // está na tela (Advisor sem aba nem FAB), ou seja, quando a flag está desligada. Android: estado pelo
    // `checked` do Switch irmão do TextView (draft android/45); se já estiver ligada, não toca. iOS: o Switch
    // vem sempre `value="0"` (draft ios/52), então toca e confere o efeito pelo nome "(override)"; o efeito
    // real é conferido pelo chamador (aba/FAB na tela). Mesmo XPath por irmão do googlePay/applePay.
    // No iOS 1.24.1/414 o `advisorEnabled` veio desligado (print do Painel do CI Run #70, iPhone 13).
    async ligarFlagNoPainel(flag: string) {
        const ios = process.env.PLATFORM === 'ios';
        const seletor = ios
            ? `//XCUIElementTypeStaticText[starts-with(@name,"${flag}")]/preceding-sibling::XCUIElementTypeSwitch[1]`
            : `//android.widget.TextView[@text="${flag}" or @text="${flag} (override)"]/following-sibling::android.widget.Switch[1]`;
        const achou = ios ? await this.rolaAteVisivelIOS(seletor, 8) : await scrollUntilVisible(await $(seletor), 8);
        if (!achou) {
            await anexarPrint(`Painel de controle — ${flag} não encontrado`);
            throw new Error(`Painel de controle: a flag ${flag} não apareceu no Painel.`);
        }
        if (!ios) {
            const ligada = async () => (await $(seletor).getAttribute('checked').catch(() => null)) === 'true';
            if (await ligada()) {
                console.log(`🔧 ${flag} já estava ligado no Painel`);
                return;
            }
            await (await $(seletor)).click();
            const ligou = await driver.waitUntil(ligada, { timeout: 10000, interval: 500 }).then(() => true).catch(() => false);
            await anexarPrint(`Painel de controle — ${flag}`);
            if (!ligou) throw new Error(`Painel de controle: o toque no switch do ${flag} não o deixou ligado (checked=true) em 10s.`);
            console.log(`🔧 ${flag} ligado no Painel`);
            return;
        }
        const sobreposta = `-ios predicate string:type == "XCUIElementTypeStaticText" AND name == "${flag} (override)"`;
        const jaSobreposta = await $(sobreposta).isExisting().catch(() => false);
        await (await $(seletor)).click();
        if (!jaSobreposta) {
            const tocou = await $(sobreposta).waitForExist({ timeout: 10000 }).then(() => true).catch(() => false);
            if (!tocou) {
                await anexarPrint(`Painel de controle — ${flag} sem efeito`);
                throw new Error(`Painel de controle: o toque no switch do ${flag} não teve efeito (a flag não ficou "(override)") em 10s.`);
            }
        }
        await anexarPrint(`Painel de controle — ${flag}`);
        console.log(`🔧 ${flag} alterado no Painel`);
    }

    // Sai do Painel pelo `header-back-button` (existe nas duas plataformas, capturas 05 Android e 04
    // iOS) e confere a volta ao Menu pelo `menu-item-control-panel` na tela. Saída NÃO capturada.
    async fecharPainel() {
        await (await $(seletorTestId('header-back-button'))).click();
        const voltou = await $(seletorTestId('menu-item-control-panel'))
            .waitForDisplayed({ timeout: 15000 })
            .then(() => true)
            .catch(() => false);
        if (!voltou) {
            await anexarPrint('Painel de controle — não voltou ao Menu');
            throw new Error('Painel de controle: o voltar (header-back-button) não levou de volta ao Menu em 15s.');
        }
        console.log('↩ Painel de controle fechado');
    }

}
