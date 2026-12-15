import { BasePage, seletorTestId, seletorIdsAndroid } from "./BasePage";
import { CARD_MOCHILA } from "./CheckoutPage";
import { driver, $, $$ } from '@wdio/globals'
import { anexarPrint } from "../utils/allure-helpers";
import allure from '@wdio/allure-reporter';

// Aramis Advisor (personal shopper com IA). Plano: .planning/plans/2026-12-03-teste-advisor.md (Parte B,
// aprovada pelo Marcio em 2026-12-03). Ids dos drafts android/45 (1.23.3/563) e ios/52 (1.23.3/409), os
// mesmos nas duas plataformas (`personal-shopper-*`, `tab-advisor`, `personal-shopper-fab`). O 1.24.1 não
// foi capturado nessas telas. O texto da IA, o nome do look e o da peça mudam a cada execução e nunca são
// validados; a asserção é sempre pelo id, pelo `enabled`/`selected` e pelo destino da tela.

const IOS = process.env.PLATFORM === 'ios';

// Elementos cujo id termina num número/uuid que muda (mensagem N, look L, peça M, conversa <uuid>).
const comPrefixo = (prefixo: string) => IOS
    ? `-ios predicate string:name BEGINSWITH "${prefixo}"`
    : seletorIdsAndroid(`${prefixo}.*`);

// Respostas da IA: a resposta chegou em até ~23 s na captura (limite superior, não medido); a geração dos
// looks não foi medida. Prazos largos de propósito, só nas esperas pela IA.
const ESPERA_RESPOSTA_IA = 90000;
const ESPERA_LOOKS = 120000;
const ESPERA_PECAS = 120000;

export class AdvisorPage extends BasePage {

    private async idDe(el: WebdriverIO.Element): Promise<string> {
        return (await el.getAttribute(IOS ? 'name' : 'resource-id').catch(() => '')) || '';
    }

    // content-desc (Android) / label (iOS): usado só para comparar ANTES × DEPOIS (tamanho escolhido) e
    // ler o número do contador da Mochila, nunca como texto esperado.
    private async rotuloDe(seletor: string): Promise<string> {
        return (await $(seletor).getAttribute(IOS ? 'label' : 'content-desc').catch(() => '')) || '';
    }

    private async primeiroVisivel(seletor: string): Promise<WebdriverIO.Element | null> {
        for (const el of await $$(seletor)) {
            if (await el.isDisplayed().catch(() => false)) return el;
        }
        return null;
    }

    private async ultimoVisivel(seletor: string): Promise<WebdriverIO.Element | null> {
        let achado: WebdriverIO.Element | null = null;
        for (const el of await $$(seletor)) {
            if (await el.isDisplayed().catch(() => false)) achado = el;
        }
        return achado;
    }

    private async visivel(seletor: string, timeout: number): Promise<boolean> {
        return $(seletor).waitForDisplayed({ timeout }).then(() => true).catch(() => false);
    }

    // Contador da aba da Mochila: "Backpack, 1" (Android) / "Backpack 1" (iOS); sem número = 0.
    async contadorDaMochila(): Promise<number> {
        const m = (await this.rotuloDe(seletorTestId('tab-bag'))).match(/(\d+)/);
        return m ? Number(m[1]) : 0;
    }

    // Aba OU FAB do Advisor na tela (flag `advisorEnabled` ligada).
    async advisorNaTela(timeout = 10000): Promise<boolean> {
        const aba = seletorTestId('tab-advisor');
        const fab = seletorTestId('personal-shopper-fab');
        return driver
            .waitUntil(async () =>
                (await $(aba).isDisplayed().catch(() => false)) || (await $(fab).isDisplayed().catch(() => false)),
                { timeout, interval: 500 })
            .then(() => true)
            .catch(() => false);
    }

    // ---------------------------------------------------------------- deslogado
    // Aba e FAB abrem o mesmo aviso (captura 08 × 10 Android; 06 × 07 iOS). O contêiner
    // `read-all-modal-container` existe nas duas plataformas (o `read-all-modal` só no Android).
    async abrirAvisoDeslogado(origem: 'aba' | 'fab') {
        const alvo = seletorTestId(origem === 'aba' ? 'tab-advisor' : 'personal-shopper-fab');
        const aviso = seletorTestId('read-all-modal-container');
        for (let tentativa = 1; tentativa <= 2; tentativa++) {
            await this.fechaBanner();
            await (await $(alvo)).click();
            if (await this.visivel(aviso, 10000)) {
                await anexarPrint(`Advisor deslogado — aviso (${origem})`);
                console.log(`🔒 Advisor deslogado (${origem}): aviso de login na tela`);
                return;
            }
            console.log(`⚠ Advisor (${origem}): toque ${tentativa}/2 sem o aviso de login aparecer`);
        }
        await anexarPrint(`Advisor deslogado — aviso não abriu (${origem})`);
        throw new Error(`Advisor deslogado: o toque em ${origem === 'aba' ? 'tab-advisor' : 'personal-shopper-fab'} não abriu o aviso de login (read-all-modal-container) em 10s, 2 toques.`);
    }

    // Cancel volta à Home (Android 09; iOS "Cancel volta à Home").
    async cancelarAviso() {
        await (await $(seletorTestId('button-cancel'))).click();
        const voltou = await driver
            .waitUntil(async () =>
                !(await $(seletorTestId('read-all-modal-container')).isDisplayed().catch(() => false)) &&
                (await $(seletorTestId('tab-home')).isDisplayed().catch(() => false)),
                { timeout: 10000, interval: 500 })
            .then(() => true)
            .catch(() => false);
        if (!voltou) {
            await anexarPrint('Advisor deslogado — Cancel não voltou à Home');
            throw new Error('Advisor deslogado: o Cancel (button-cancel) não fechou o aviso e voltou à Home em 10s.');
        }
        console.log('↩ Aviso cancelado: Home na tela');
    }

    // Sign in abre o Login (Android 11; iOS 08). Destino: botão de entrar (`login-submit-button`, as duas).
    async entrarPeloAviso() {
        await (await $(seletorTestId('button-confirm'))).click();
        if (!(await this.visivel(seletorTestId('login-submit-button'), 20000))) {
            await anexarPrint('Advisor deslogado — Sign in não abriu o Login');
            throw new Error('Advisor deslogado: o Sign in do aviso (button-confirm) não abriu o Login (login-submit-button) em 20s.');
        }
        console.log('🔐 Login aberto pelo aviso do Advisor');
    }

    // ---------------------------------------------------------------- chat
    // Abre o Advisor pela aba, logado. Se a conta nunca fez o onboarding do Advisor, ele aparece: aqui
    // NÃO é validado (é validado no 04-criar-conta, Parte A do plano); escolhe o 1º de cada e segue.
    async abrirChatPelaAba() {
        const composer = seletorTestId('personal-shopper-chat-composer-input');
        const onboarding = seletorTestId('personal-shopper-size-step');
        await this.fechaBanner();
        await (await $(seletorTestId('tab-advisor'))).click();
        const chegou = await driver
            .waitUntil(async () =>
                (await $(composer).isDisplayed().catch(() => false)) || (await $(onboarding).isDisplayed().catch(() => false)),
                { timeout: 20000, interval: 500 })
            .then(() => true)
            .catch(() => false);
        if (!chegou) {
            await anexarPrint('Advisor — chat não abriu');
            throw new Error('Advisor: o toque em tab-advisor não abriu o chat (personal-shopper-chat-composer-input) nem o onboarding em 20s.');
        }
        if (await $(onboarding).isDisplayed().catch(() => false)) await this.passarOnboardingSemValidar();
        if (!(await this.visivel(composer, 20000))) {
            await anexarPrint('Advisor — chat não abriu depois do onboarding');
            throw new Error('Advisor: o chat (personal-shopper-chat-composer-input) não apareceu em 20s.');
        }
        console.log('💬 Chat do Advisor aberto');
    }

    private async passarOnboardingSemValidar() {
        console.log('ℹ Onboarding do Advisor apareceu (conta que nunca o fez): escolhendo o 1º de cada, sem validar');
        if (IOS) await this.escolherTamanhosDoOnboardingIOS();
        else await this.escolherTamanhosDoOnboardingAndroid();
        await (await $(seletorTestId('personal-shopper-size-continue'))).click();
        if (!(await this.visivel(seletorTestId('personal-shopper-palette-step'), 10000))) {
            throw new Error('Onboarding do Advisor: a etapa da paleta (personal-shopper-palette-step) não abriu em 10s.');
        }
        const paleta = await this.primeiroVisivel(comPrefixo('personal-shopper-palette-item-'));
        if (!paleta) throw new Error('Onboarding do Advisor: nenhuma paleta visível.');
        await paleta.click();
        await driver.pause(500);
        await (await $(seletorTestId('personal-shopper-palette-continue'))).click();
    }

    // iOS: os tamanhos NÃO existem na árvore XCUITest. Provado no Remote Access em 2026-12-04 (1.24.1, conta nova):
    // `personal-shopper-size-step` sem filhos (class chain = 0) e nenhum nó por label ("PP", "M", "38") nem por
    // `name BEGINSWITH "personal-shopper-size-"` além do step e do Continue; o X (`onboarding-close`) só adia, o
    // onboarding volta na aba. Toque ancorado no rect do `size-step` (não na janela), no 1º tamanho de cada fileira:
    // +47 pt à direita e +223/+335/+446 pt abaixo do topo do step — iguais no iPhone 13 (CI Run #72, step y=153) e no
    // aparelho do Remote Access (440x956, step y=168). Efeito validado pelo Continue: label "Select the 3/2/1
    // remaining" → habilita. Exceção de coordenada (sem elemento na árvore): tabela do REQUIREMENTS.md.
    private async escolherTamanhosDoOnboardingIOS() {
        const step = await $(seletorTestId('personal-shopper-size-step'));
        const continuar = await $(seletorTestId('personal-shopper-size-continue'));
        await driver.pause(1500);
        const r = await step.getLocation();
        for (const [grupo, dy] of [['shirt', 223], ['pants', 335], ['shoes', 446]] as const) {
            const antes = await continuar.getAttribute('label').catch(() => '');
            await driver.action('pointer')
                .move({ x: Math.round(r.x + 47), y: Math.round(r.y + dy) })
                .down().pause(80).up().perform();
            const mudou = await driver
                .waitUntil(async () => (await continuar.getAttribute('label').catch(() => antes)) !== antes, { timeout: 5000, interval: 300 })
                .then(() => true).catch(() => false);
            if (!mudou) {
                await anexarPrint(`Advisor — onboarding: toque no tamanho de ${grupo} sem efeito`);
                allure.addAttachment(`Advisor — árvore do onboarding (${grupo})`, await driver.getPageSource(), 'text/xml');
                throw new Error(`Onboarding do Advisor (iOS): o toque no 1º tamanho de ${grupo} (size-step +47/+${dy} pt) não mudou o Continue em 5s.`);
            }
        }
        if (!(await continuar.isEnabled().catch(() => false))) {
            await anexarPrint('Advisor — onboarding: Continue desabilitado');
            throw new Error('Onboarding do Advisor (iOS): Continue (personal-shopper-size-continue) desabilitado depois dos 3 tamanhos.');
        }
        console.log('📏 Onboarding do Advisor: 3 tamanhos escolhidos (iOS, toque ancorado no size-step)');
    }

    private async escolherTamanhosDoOnboardingAndroid() {
        for (const grupo of ['shirt', 'pants', 'shoes']) {
            const prefixo = `personal-shopper-size-${grupo}-chip-`;
            let chip = await this.primeiroVisivel(comPrefixo(prefixo));
            for (const limite = Date.now() + 15000; !chip && Date.now() < limite;) {
                await driver.pause(1000);
                chip = await this.primeiroVisivel(comPrefixo(prefixo));
            }
            if (!chip) {
                await anexarPrint(`Advisor — onboarding sem tamanho de ${grupo}`);
                allure.addAttachment(`Advisor — árvore do onboarding (sem ${prefixo}*)`, await driver.getPageSource(), 'text/xml');
                throw new Error(`Onboarding do Advisor: nenhum tamanho de ${grupo} (${prefixo}*) visível em 15s.`);
            }
            await chip.click();
            await driver.pause(500);
        }
    }

    // Conversa até os looks: 1ª sugestão visível → "digitando"/composer bloqueado → resposta do Advisor →
    // opção de pergunta (quantas o Advisor fizer, até 6) → "Generate options" (`view-looks-*`).
    async conversarAteOsLooks() {
        const sugestao = await this.primeiroVisivel(comPrefixo('personal-shopper-chat-suggestion-'));
        if (!sugestao) {
            await anexarPrint('Advisor — sem sugestões no chat');
            throw new Error('Advisor: o chat não mostrou sugestões (personal-shopper-chat-suggestion-*): esperado o chat vazio.');
        }
        await sugestao.click();

        // Enquanto o Advisor responde: `chat-typing` e o composer desabilitado (Android 20; iOS 14).
        const composer = seletorTestId('personal-shopper-chat-composer-input');
        const respondendo = await driver
            .waitUntil(async () =>
                (await $(seletorTestId('personal-shopper-chat-typing')).isDisplayed().catch(() => false)) ||
                (await $(composer).isEnabled().catch(() => true)) === false,
                { timeout: 10000, interval: 300 })
            .then(() => true)
            .catch(() => false);
        if (!respondendo) {
            await anexarPrint('Advisor — sem "digitando" depois da sugestão');
            throw new Error('Advisor: depois da sugestão, nem o "digitando" (personal-shopper-chat-typing) nem o composer bloqueado apareceram em 10s.');
        }
        console.log('⌛ Advisor respondendo (digitando / composer bloqueado)');

        const resposta = comPrefixo('personal-shopper-chat-message-assistant-');
        if (!(await $(resposta).waitForExist({ timeout: ESPERA_RESPOSTA_IA }).then(() => true).catch(() => false))) {
            await anexarPrint('Advisor — sem resposta');
            throw new Error(`Advisor: nenhuma resposta (personal-shopper-chat-message-assistant-*) em ${ESPERA_RESPOSTA_IA / 1000}s.`);
        }
        console.log('💬 Resposta do Advisor recebida');

        const verLooks = comPrefixo('personal-shopper-chat-view-looks-');
        const opcao = seletorTestId('personal-shopper-chat-question-option-0');
        // Até 6 perguntas (era 3). CI Run #71, S23 Ultra (Android 1.24.1/567): depois da 3ª opção tocada o laço
        // acabou com a IA ainda digitando (print com "•••"), e o teste desistiu em ~9 s.
        const iaLivre = async () =>
            (await $(composer).isEnabled().catch(() => false)) &&
            !(await $(seletorTestId('personal-shopper-chat-typing')).isDisplayed().catch(() => false));
        for (let rodada = 1; rodada <= 6; rodada++) {
            const proximo = await driver
                .waitUntil(async () => {
                    if ((await this.ultimoVisivel(verLooks)) !== null || (await $(opcao).isDisplayed().catch(() => false))) return true;
                    // IA já respondeu (composer liberado, sem "digitando") e nada na tela: o botão pode estar abaixo.
                    if (await iaLivre()) await this.rolarPecas();
                    return false;
                }, { timeout: ESPERA_RESPOSTA_IA, interval: 1500 })
                .then(() => true)
                .catch(() => false);
            if (!proximo) {
                await this.rolarPecas();
                await driver.pause(1000);
                if ((await this.ultimoVisivel(verLooks)) !== null) break;
                if (!(await $(opcao).isDisplayed().catch(() => false))) break;
            }
            if ((await this.ultimoVisivel(verLooks)) !== null) break;
            await (await $(opcao)).click();
            console.log(`💬 Opção 0 da pergunta ${rodada} tocada`);
            await driver.pause(1000);
        }
        // Resposta longa empurra o botão dos looks para baixo da tela, fora da árvore (AVD 1.24.1/567, 2026-12-03:
        // apareceu com 1 rolagem do chat): rola até ele (até 4 arrastos). Antes, se a IA ainda está digitando,
        // espera ela terminar (até ESPERA_RESPOSTA_IA), para não rolar e desistir no meio da resposta.
        let botao = await this.ultimoVisivel(verLooks);
        if (!botao && !(await iaLivre())) {
            console.log('⌛ Advisor ainda respondendo depois das opções; esperando terminar antes de procurar os looks');
            await driver.waitUntil(iaLivre, { timeout: ESPERA_RESPOSTA_IA, interval: 1500 }).catch(() => undefined);
            botao = await this.ultimoVisivel(verLooks);
        }
        for (let i = 0; i < 4 && !botao; i++) {
            await this.rolarPecas();
            await driver.pause(1000);
            botao = await this.ultimoVisivel(verLooks);
        }
        if (!botao) {
            await anexarPrint('Advisor — sem botão dos looks');
            throw new Error('Advisor: o botão dos looks (personal-shopper-chat-view-looks-*) não apareceu depois das respostas.');
        }
        await this.tocarNosLooks();
        console.log('✨ Looks pedidos ao Advisor');
    }

    // Toque no botão dos looks com o efeito conferido. CI Run #80, S24+ (Android 1.25.0/582): o banner do Insider
    // "Só no APP: 20% OFF" estava na tela na hora do toque, o toque não teve efeito e o teste esperou 120 s em vão.
    // Fecha o banner antes; se em 10 s o chat continuar com o botão na tela, fecha o banner e toca mais uma vez
    // (2 toques no máximo). Nas duas plataformas.
    private async tocarNosLooks() {
        const verLooks = comPrefixo('personal-shopper-chat-view-looks-');
        for (let toque = 1; toque <= 2; toque++) {
            await this.fechaBanner();
            const botao = await this.ultimoVisivel(verLooks);
            if (!botao) return;
            await botao.click();
            const saiu = await driver
                .waitUntil(async () => (await this.ultimoVisivel(verLooks)) === null, { timeout: 10000, interval: 1000 })
                .then(() => true)
                .catch(() => false);
            if (saiu) return;
            if (toque === 1) {
                await anexarPrint('Advisor — 1º toque no botão dos looks sem efeito');
                console.log('⚠ Advisor: o botão dos looks continua na tela 10s depois do toque; fechando o banner e tocando de novo');
            }
        }
    }

    // ---------------------------------------------------------------- looks
    // Geração dos looks com erro (Marcio, 2026-12-03, AVD 1.24.1/567, 3º run do `08`): depois de ~20 s em
    // "Generating your options" o app voltou ao chat com o aviso "Couldn't send the message" + [Try again], e os
    // looks não vieram. Na 2ª tentativa (Appium na mão) os looks vieram em 21 s: erro intermitente do app/servidor.
    // Regra (Marcio): tocar UMA vez em "Try again" antes de falhar; sem o botão, toca de novo no botão dos looks.
    // O aviso não tem testID: achado pelo texto do botão (único ponto do Advisor por texto; o seletor por texto do
    // aviso NÃO foi capturado na árvore, o erro não se repetiu na observação).
    async abrirPrimeiroLook() {
        const card = seletorTestId('personal-shopper-look-card-look-1');
        const tenteDeNovo = IOS
            ? '-ios predicate string:label == "Try again" OR name == "Try again"'
            : '//*[@text="Try again" or @content-desc="Try again"]';
        const esperarLooks = async (): Promise<'looks' | 'erro' | 'nada'> => {
            let estado: 'looks' | 'erro' | 'nada' = 'nada';
            await driver
                .waitUntil(async () => {
                    if (await $(card).isDisplayed().catch(() => false)) { estado = 'looks'; return true; }
                    if (await $(tenteDeNovo).isDisplayed().catch(() => false)) { estado = 'erro'; return true; }
                    return false;
                }, { timeout: ESPERA_LOOKS, interval: 1000 })
                .catch(() => undefined);
            return estado;
        };
        let estado = await esperarLooks();
        if (estado === 'erro') {
            await anexarPrint('Advisor — erro na geração dos looks (1ª vez)');
            console.log('⚠ Advisor: a geração dos looks voltou com erro ("Try again"); tocando em "Try again" uma vez');
            await (await $(tenteDeNovo)).click();
            await driver.pause(1500);
            if (!(await $(card).isDisplayed().catch(() => false))) {
                const botao = await this.ultimoVisivel(comPrefixo('personal-shopper-chat-view-looks-'));
                if (botao) { await botao.click(); console.log('✨ Looks pedidos de novo pelo botão dos looks'); }
            }
            estado = await esperarLooks();
        }
        if (estado !== 'looks') {
            await anexarPrint('Advisor — looks não apareceram');
            throw new Error(estado === 'erro'
                ? 'Advisor: a geração dos looks falhou duas vezes (aviso "Couldn’t send the message" com "Try again"), mesmo depois de tocar em "Try again": erro do app/servidor da IA.'
                : `Advisor: o 1º look (personal-shopper-look-card-look-1) não apareceu em ${ESPERA_LOOKS / 1000}s.`);
        }
        await anexarPrint('Advisor — looks');
        await (await $(card)).click();
        const aberto = await driver
            .waitUntil(async () =>
                (await $(seletorTestId('personal-shopper-look-items-back')).isDisplayed().catch(() => false)) ||
                (await $(seletorTestId('personal-shopper-look-items-close')).isDisplayed().catch(() => false)),
                { timeout: 20000, interval: 500 })
            .then(() => true)
            .catch(() => false);
        if (!aberto) {
            await anexarPrint('Advisor — look não abriu');
            throw new Error('Advisor: o toque no 1º look não abriu as peças (personal-shopper-look-items-back/close) em 20s.');
        }
        console.log('👔 1º look aberto');
    }

    // Rola a lista das peças (Android: `size-*`/`add-*` só entram na árvore depois de rolar, captura 25/26).
    private async rolarPecas() {
        const { width, height } = await driver.getWindowRect();
        await this.arrastar(width * 0.5, height * 0.7, width * 0.5, height * 0.4);
    }

    // Escolhe o tamanho da 1ª peça pela roda e adiciona à Mochila. O tamanho gravado é lido do botão da peça
    // DEPOIS do Done (no iOS o toque na roda gravou outro tamanho, 48 → 46, draft ios/52). Valida: o botão
    // de tamanho mudou, o Add vira desabilitado com o `added-*` e o contador da Mochila sobe. Devolve o
    // tamanho gravado. O `view-bag` NÃO é conferido aqui (Marcio, 2026-12-03, AVD 1.24.1/567): ele fica no
    // fim da lista de peças, fora da tela com o look no topo, e o Android não o expõe; quem o confere é o
    // `abrirMochilaPeloLook`, que rola até ele.
    async adicionarPrimeiraPeca(): Promise<string> {
        const tamanhos = comPrefixo('personal-shopper-look-items-size-look-');
        const limite = Date.now() + ESPERA_PECAS;
        let botao: WebdriverIO.Element | null = null;
        while (Date.now() < limite) {
            for (const el of await $$(tamanhos)) {
                const id = await this.idDe(el);
                if (/-size-look-\d+-piece-\d+$/.test(id) && (await el.isDisplayed().catch(() => false))) { botao = el; break; }
            }
            if (botao) break;
            // Rola nas duas plataformas (até 2026-12-04 só no Android). CI Run #71, iPhone 14 (iOS 1.24.1/414): as
            // 50 buscas voltaram vazias com a foto do look ocupando a tela e as peças abaixo dela (print); no iOS
            // as peças provavelmente só entram na árvore depois de rolar, como no Android (não provado no iOS).
            await this.rolarPecas();
            await driver.pause(3000);
        }
        if (!botao) {
            await anexarPrint('Advisor — peças sem tamanho');
            throw new Error(`Advisor: nenhuma peça do look com botão de tamanho (personal-shopper-look-items-size-look-*) em ${ESPERA_PECAS / 1000}s (look sem produtos carregados).`);
        }
        const idTamanho = await this.idDe(botao);
        const base = idTamanho.replace('-size-', '-'); // personal-shopper-look-items-look-L-piece-M
        const sufixo = idTamanho.replace(/^.*-size-/, ''); // look-L-piece-M
        const sel = seletorTestId(idTamanho);
        const antes = await this.rotuloDe(sel);

        await this.fechaBanner();
        await botao.click();
        const done = seletorTestId(`${idTamanho}-done`);
        if (!(await this.visivel(done, 10000))) {
            await anexarPrint('Advisor — roda de tamanho não abriu');
            throw new Error(`Advisor: a roda de tamanho (${idTamanho}-done) não abriu em 10s.`);
        }
        const opcao = await this.primeiroVisivel(comPrefixo(`${idTamanho}-wheel-`));
        if (!opcao) throw new Error(`Advisor: a roda de tamanho (${idTamanho}-wheel-*) não tem opção visível.`);
        // A peça pode já vir com tamanho preenchido e a opção visível da roda ser esse mesmo tamanho (AVD 1.24.1/567,
        // 2026-12-03: botão "XGG"/"46" antes do toque, roda com só `-wheel-XGG` visível e `selected=true`). Por isso
        // o efeito conferido é: o botão mostra o tamanho da opção tocada (id `-wheel-<tamanho>`) e a roda fechou.
        const escolhido = (await this.idDe(opcao)).replace(`${idTamanho}-wheel-`, '');
        await opcao.click();
        await driver.pause(800);
        await (await $(done)).click();
        const gravou = await driver
            .waitUntil(async () => {
                const agora = (await this.rotuloDe(sel)).trim();
                return agora !== '' && agora === escolhido && !(await $(done).isDisplayed().catch(() => false));
            }, { timeout: 10000, interval: 500 })
            .then(() => true)
            .catch(() => false);
        if (!gravou) {
            await anexarPrint('Advisor — tamanho não gravado');
            throw new Error(`Advisor: depois do Done, o botão de tamanho (${idTamanho}) não mostrou o tamanho tocado ("${escolhido}"; antes "${antes}", agora "${await this.rotuloDe(sel)}") em 10s.`);
        }
        const tamanho = await this.rotuloDe(sel);
        console.log(`📏 Tamanho escolhido na peça (${sufixo}): ${tamanho}`);

        const contadorAntes = await this.contadorDaMochila();
        const add = seletorTestId(`personal-shopper-look-items-add-${sufixo}`);
        const adicionada = seletorTestId(`personal-shopper-look-items-added-${sufixo}`);
        // Depois do Done o Add pode ficar fora da tela (AVD 1.24.1/567, observação de 2026-12-03: apareceu com
        // 1 rolagem): rola até ele antes do toque (até 6 arrastos).
        let addNaTela = await $(add).isDisplayed().catch(() => false);
        for (let i = 0; i < 6 && !addNaTela; i++) {
            await this.rolarPecas();
            await driver.pause(800);
            addNaTela = await $(add).isDisplayed().catch(() => false);
        }
        if (!addNaTela) {
            await anexarPrint('Advisor — Add da peça não alcançado');
            throw new Error(`Advisor: o Add da peça (personal-shopper-look-items-add-${sufixo}) não apareceu depois de rolar a lista.`);
        }
        await this.fechaBanner();
        await (await $(add)).click();
        const ok = await driver
            .waitUntil(async () =>
                (await $(add).isEnabled().catch(() => true)) === false &&
                (await $(adicionada).isExisting().catch(() => false)),
                { timeout: 15000, interval: 500 })
            .then(() => true)
            .catch(() => false);
        await anexarPrint('Advisor — peça adicionada');
        if (!ok) {
            throw new Error(`Advisor: o Add da peça (${sufixo}) não ficou "adicionado" (Add desabilitado + added) em 15s.`);
        }
        const contadorDepois = await this.contadorDaMochila();
        if (!(contadorDepois > contadorAntes)) {
            throw new Error(`Advisor: o contador da Mochila (tab-bag) não subiu depois do Add: antes ${contadorAntes}, depois ${contadorDepois}.`);
        }
        console.log(`✅ Peça adicionada (base ${base}); Mochila ${contadorAntes} → ${contadorDepois}`);
        return tamanho;
    }

    // "View bag" → Mochila com produto (card `wake-product-card-bag-*`).
    // O `view-bag` fica no fim da lista de peças: rola até ele (até 8 arrastos) antes do toque.
    async abrirMochilaPeloLook() {
        const verMochila = seletorTestId('personal-shopper-look-items-view-bag');
        let achou = await $(verMochila).isDisplayed().catch(() => false);
        for (let i = 0; i < 8 && !achou; i++) {
            await this.rolarPecas();
            await driver.pause(800);
            achou = await $(verMochila).isDisplayed().catch(() => false);
        }
        if (!achou) {
            await anexarPrint('Advisor — View bag não alcançado');
            throw new Error('Advisor: o "View bag" (personal-shopper-look-items-view-bag) não apareceu depois de rolar a lista de peças.');
        }
        // CI Run #71 (Android 1.24.1/567): no S23+, S25 Ultra e S26 Ultra o toque caiu 0,2–0,3 s depois do Add e
        // não abriu a Mochila (print 20 s depois: look na tela, "View bag (1)"); no S24 Ultra e S24+, que passaram,
        // o toque foi 1,2 s depois. Causa provável, não provada: o botão ainda se redesenhando depois do Add.
        // Agora: espera 1,5 s antes do toque e, se a Mochila não abrir em 10 s com o "View bag" ainda na tela,
        // toca mais uma vez (2 toques no máximo).
        await driver.pause(1500);
        let abriu = false;
        for (let toque = 1; toque <= 2 && !abriu; toque++) {
            await this.fechaBanner();
            await (await $(verMochila)).click();
            abriu = await this.visivel(CARD_MOCHILA, toque === 1 ? 10000 : 15000);
            if (!abriu && toque === 1) {
                if (!(await $(verMochila).isDisplayed().catch(() => false))) break;
                await anexarPrint('Advisor — 1º toque no View bag sem efeito');
                console.log('⚠ Advisor: o 1º toque no "View bag" não abriu a Mochila em 10s; tocando mais uma vez');
            }
        }
        if (!abriu) {
            await anexarPrint('Advisor — View bag não abriu a Mochila');
            throw new Error('Advisor: o "View bag" (personal-shopper-look-items-view-bag) não abriu a Mochila com produto (até 2 toques: 10s + 15s).');
        }
        console.log('🎒 Mochila aberta pelo look');
    }

    // ---------------------------------------------------------------- histórico
    // Reabrir pela aba começa uma conversa nova (chat vazio, Android 76a); a anterior fica no histórico.
    async validarChatVazio() {
        if (!(await this.visivel(seletorTestId('personal-shopper-chat-empty-state'), 15000))) {
            await anexarPrint('Advisor — chat reaberto sem estado vazio');
            throw new Error('Advisor: reaberto pela aba, o chat não veio vazio (personal-shopper-chat-empty-state) em 15s.');
        }
        console.log('💬 Chat reaberto vazio (conversa nova)');
    }

    // Histórico → 1ª conversa → o botão dos looks volta (Android 49: "See options").
    async reabrirConversaPeloHistorico() {
        await (await $(seletorTestId('personal-shopper-chat-menu'))).click();
        if (!(await this.visivel(seletorTestId('personal-shopper-chat-history-new'), 10000))) {
            await anexarPrint('Advisor — histórico não abriu');
            throw new Error('Advisor: o histórico (personal-shopper-chat-history-new) não abriu em 10s.');
        }
        const item = await this.primeiroVisivel(comPrefixo('personal-shopper-chat-history-item-'));
        if (!item) {
            await anexarPrint('Advisor — histórico vazio');
            throw new Error('Advisor: o histórico não tem conversa (personal-shopper-chat-history-item-*) depois da conversa deste teste.');
        }
        await item.click();
        // Conversa longa reabre com o botão dos looks abaixo da tela (CI Run #80, iPhone 14, iOS 1.25.0/435: botão
        // na árvore com displayed=false, resposta cortada no print): rola o chat até ele. Nas duas plataformas.
        const voltou = await driver
            .waitUntil(async () => {
                if ((await this.ultimoVisivel(comPrefixo('personal-shopper-chat-view-looks-'))) !== null) return true;
                if (await $(comPrefixo('personal-shopper-chat-message-assistant-')).isExisting().catch(() => false)) await this.rolarPecas();
                return false;
            }, { timeout: 30000, interval: 1500 })
            .then(() => true)
            .catch(() => false);
        await anexarPrint('Advisor — conversa reaberta pelo histórico');
        if (!voltou) {
            throw new Error('Advisor: a conversa reaberta pelo histórico não mostrou o botão dos looks (personal-shopper-chat-view-looks-*) em 30s.');
        }
        console.log('🕘 Conversa reaberta pelo histórico, com os looks');
    }

    // X do chat → Home (Android 75).
    async fecharChat() {
        await (await $(seletorTestId('personal-shopper-chat-close'))).click();
        if (!(await this.visivel(seletorTestId('tab-home'), 15000))) {
            await anexarPrint('Advisor — X do chat não voltou à Home');
            throw new Error('Advisor: o X do chat (personal-shopper-chat-close) não voltou à Home em 15s.');
        }
        console.log('↩ Chat fechado: Home');
    }

    // A aba Advisor guarda a pilha (AVD 1.24.1/567, observação de 2026-12-03): depois do look, Home → aba volta
    // ao LOOK aberto. Fecha tela a tela pelo X (look → resultados → chat → Home) até a Home sem tela do Advisor.
    // No iOS o X do look volta direto à Home (draft ios/52): o laço para quando nenhum X estiver na tela.
    async fecharPilhaDoAdvisor() {
        await (await $(seletorTestId('tab-advisor'))).click();
        await driver.pause(2000);
        const fechar = [
            'personal-shopper-look-items-close',
            'personal-shopper-look-results-close',
            'personal-shopper-chat-close',
        ];
        for (let i = 0; i < 6; i++) {
            let tocou = false;
            for (const x of fechar) {
                if (await $(seletorTestId(x)).isDisplayed().catch(() => false)) {
                    await this.fechaBanner();
                    await (await $(seletorTestId(x))).click();
                    console.log(`↩ Advisor: ${x}`);
                    await driver.pause(2000);
                    tocou = true;
                    break;
                }
            }
            if (!tocou) break;
        }
        const naHome = await this.visivel(seletorTestId('tab-home'), 10000);
        const restou = (await Promise.all(fechar.map((x) => $(seletorTestId(x)).isDisplayed().catch(() => false)))).some(Boolean);
        if (!naHome || restou) {
            await anexarPrint('Advisor — pilha não fechou');
            throw new Error('Advisor: fechando look, resultados e chat pelo X, o app não voltou à Home sem tela do Advisor.');
        }
        console.log('↩ Pilha do Advisor fechada: Home');
    }
}
