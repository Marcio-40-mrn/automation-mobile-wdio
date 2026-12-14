import { BasePage, timewhait, seletorTestId } from "./BasePage";
import { driver, $ } from '@wdio/globals'
import { texto } from "../utils/textos";

// Busca de produtos a partir da tela de Categorias. Seletores medidos em
// Android: .planning/drafts/app-migrado/android/captures-2026-10-14-compra-pix(-rodada2)/;
// iOS (build 349): .planning/drafts/app-migrado/ios/captures-2026-10-15-compra-pix/ (drafts 09, 21, 34).

const IOS = process.env.PLATFORM === 'ios';

// Card de produto (listagem, resultado da busca, carrossel): `product-card-<id do produto>`, nas
// duas plataformas. iOS: o 1º do documento é o 1º card da grade (capturas 20 e 31).
export const SELETOR_CARD_PRODUTO = IOS
    ? '-ios predicate string:name BEGINSWITH "product-card-"'
    : '-android uiautomator:new UiSelector().resourceIdMatches("product-card-.*")';

export class BuscaPage extends BasePage {

    // Lupa do canto superior direito de Categorias, SEM id nas duas plataformas (pedido de id no
    // ELEMENTOS-SEM-TESTID.md, seção 00, e no ELEMENTOS-SEM-TESTID-IOS.md).
    // Android: o SVG logo depois do título da tela. Conferido: 1 nó em todas as capturas de
    // Categorias (04a, 04b, 06d, 07a, 07i). O clique do WebDriver toca o centro do nó — o mesmo
    // ponto que abriu a busca na captura.
    // iOS: o Other logo depois do título (StaticText), precedido de dois Other sem name (fundo e
    // barra do cabeçalho). Conferido com lxml: 1 nó nas 7 capturas de Categorias do build 349
    // (Pix 17, 29, 30, 36; cartão 04, 16, 25) e 0 na Home, Menu, listagem, busca, PDP e Mochila.
    // Substitui o XPath por x/y da captura, que dependia do tamanho da tela.
    private readonly lupaCategorias = IOS
        ? '//XCUIElementTypeOther[not(@name)][preceding-sibling::*[1][self::XCUIElementTypeStaticText]]' +
          '[preceding-sibling::*[2][self::XCUIElementTypeOther][not(@name)]]' +
          '[preceding-sibling::*[3][self::XCUIElementTypeOther][not(@name)]]'
        : '//com.horcrux.svg.SvgView[preceding-sibling::*[1][@class="android.widget.TextView"]][following-sibling::*]';

    // Campo de busca: SEM id, único na tela de busca, que já abre focado (Android 04c; iOS: o
    // único TextField, captura 18).
    private readonly campoBusca = IOS ? '-ios class chain:**/XCUIElementTypeTextField' : '//android.widget.EditText';

    async abrirPelaLupaDeCategorias() {
        const categorias = await $(seletorTestId('category-button'))
            .waitForDisplayed({ timeout: 20000 })
            .then(() => true)
            .catch(() => false);
        if (!categorias) {
            throw new Error('Busca: a tela de Categorias não está aberta (nenhum category-button em 20s).');
        }

        await this.fechaBanner();
        const lupa = await $(this.lupaCategorias);
        await this.waitForElement(lupa);
        await lupa.click();

        const abriu = await $(this.campoBusca).waitForDisplayed({ timeout: 15000 }).then(() => true).catch(() => false);
        if (!abriu) {
            throw new Error('Busca: o toque na lupa de Categorias não abriu o campo de busca em 15s.');
        }
        console.log('🔍 Tela de busca aberta pela lupa de Categorias');
    }

    // iOS: cola o que o app copiou e devolve o valor do campo. Único jeito de ler o link no aparelho
    // real, porque o `getClipboard` volta vazio (compartilhar carrinho, iOS 1.22.9/377, capturas 30 e 31).
    async colarNoCampoIOS(): Promise<string> {
        const campo = await $(this.campoBusca);
        await this.waitForElement(campo);
        await driver.execute('mobile: touchAndHold', { elementId: campo.elementId, duration: 1.0 });
        const colar = await $(`-ios predicate string:type == "XCUIElementTypeMenuItem" AND name == "${texto('compartilhar.colar')}"`);
        await this.waitForElement(colar);
        await colar.click();
        await driver.pause(timewhait);
        return (await campo.getAttribute('value')) ?? '';
    }

    // Digita o termo e confirma pelo Enter do teclado (o que abriu os resultados nas capturas).
    // Sucesso = pelo menos um card de produto na tela de resultados.
    // iOS: `addValue` mantém o acento ("óculos"; o `mobile: keys` o perde — draft 21, rodada do
    // cartão) e a busca é enviada pela tecla "search" do teclado do sistema (captura 20). A tecla
    // não tem id: o rótulo é do teclado do iOS, só localiza.
    // iOS, build 1.21.7/352: o addValue na velocidade padrão perde letras do meio — 11 de 11 errados
    // ("óos", "óulos", "ólos"), e a busca errada dá "0 products", sem nenhum product-card. Com
    // maxTypingFrequency 10 (setting de sessão, só durante a digitação) saiu "óculos" em 9 de 9 (N = 10,
    // 5 e 3) e a busca trouxe 4 product-card. O `mobile: keys` não serve: perde o "ó" ("Culos").
    // fonte: captures-2026-10-18-busca-oculos/ (NOTAS.md, caps. 02-14). Se o campo não ficar com o
    // termo exato, falha aqui com o que foi digitado (não segue buscando o termo errado).
    async buscar(termo: string) {
        if (IOS) {
            const campo = await $(this.campoBusca);
            await this.waitForElement(campo);
            await driver.updateSettings({ maxTypingFrequency: 10 });
            try {
                await campo.addValue(termo);
            } finally {
                await driver.updateSettings({ maxTypingFrequency: 60 });
            }
            const digitado = await $(this.campoBusca).getAttribute('value').catch(() => null);
            console.log(`⌨ Busca: campo com "${digitado ?? 'não lido'}" (esperado "${termo}")`);
            if (digitado !== termo) {
                throw new Error(`Busca: o campo ficou com "${digitado ?? 'não lido'}" depois de digitar "${termo}" (letra perdida na digitação).`);
            }
        } else {
            const campo = await $(this.campoBusca);
            await this.waitForElement(campo);
            await campo.addValue(termo);
        }
        if (IOS) {
            const tecla = await $('-ios predicate string:type == "XCUIElementTypeButton" AND label == "search"');
            await this.waitForElement(tecla);
            await tecla.click();
        } else {
            await driver.pressKeyCode(66); // KEYCODE_ENTER
        }

        // Android 1.23.0/541 (2026-11-10, captures-2026-11-10-build541-busca): depois do Enter a lista
        // de resultados pode ficar mais de 30 s no carregamento (skeleton, res-a) antes dos cards; com
        // 30 s o `06` quebrou aqui. Espera até 90 s, nas duas plataformas, e registra quanto levou.
        // Envio que não pegou (Android 1.24.2/574 em 2026-12-09 e 1.25.0/581 no run do `02` de
        // 2026-12-14: "camiseta" no campo, teclado aberto, tela vazia por 90 s; na prova logo depois,
        // Enter e `performEditorAction` enviaram 2 de 2 cada): se em 20 s não houver card e o campo
        // ainda estiver na tela com o termo, envia de novo UMA vez (Android pela ação "search" do
        // teclado; iOS pela mesma tecla "search"). Reenviar a mesma busca não muda o resultado.
        const ESPERA_RESULTADOS = 90000;
        const inicio = Date.now();
        let achou = await $(SELETOR_CARD_PRODUTO)
            .waitForDisplayed({ timeout: 20000 })
            .then(() => true)
            .catch(() => false);
        if (!achou) {
            const campoAinda = await $(this.campoBusca);
            const valor = await campoAinda
                .getAttribute(IOS ? 'value' : 'text')
                .catch(() => null);
            if (valor === termo) {
                console.log(`⚠ Busca por "${termo}": nenhum resultado em 20 s com o termo ainda no campo — enviando de novo`);
                if (IOS) {
                    await (await $('-ios predicate string:type == "XCUIElementTypeButton" AND label == "search"')).click().catch(() => undefined);
                } else {
                    await driver.execute('mobile: performEditorAction', { action: 'search' });
                }
            }
            achou = await $(SELETOR_CARD_PRODUTO)
                .waitForDisplayed({ timeout: ESPERA_RESULTADOS - (Date.now() - inicio) })
                .then(() => true)
                .catch(() => false);
        }
        const segundos = Math.round((Date.now() - inicio) / 1000);
        if (!achou) {
            throw new Error(`Busca por "${termo}": nenhum produto (product-card-*) apareceu nos resultados em ${ESPERA_RESULTADOS / 1000}s.`);
        }
        console.log(`✅ Busca por "${termo}" trouxe produtos em ${segundos}s`);
        await driver.pause(timewhait);
    }
}
