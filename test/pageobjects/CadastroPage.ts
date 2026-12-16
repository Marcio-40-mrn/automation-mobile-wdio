import { BasePage, timewhait, seletorTestId } from "./BasePage";
import { driver, $, $$ } from '@wdio/globals'
import allure from '@wdio/allure-reporter';

// Criar Conta (cadastro), a partir da tela de Login. Seletores medidos no Android, build
// 1.21.6/506: .planning/drafts/app-migrado/android/captures-2026-10-16-criar-conta/ (drafts 34–37).
//
// iOS, build 1.21.7/352: .planning/drafts/app-migrado/ios/captures-2026-10-16-calcas-cadastro/
// (drafts 42–45). Diferenças que mudam o código:
//   - os campos NÃO têm testID nem TextField na árvore (pedido de id no ELEMENTOS-SEM-TESTID-IOS.md).
//     Âncora estrutural, sem tamanho nem posição na tela: os irmãos `Other` com accessible="true"
//     que vêm ANTES do botão da etapa (`create-account-submit` / `create-account-security-submit`),
//     na ordem e-mail, nome, sobrenome, CPF, nascimento, telefone (etapa 2: senha, confirmação).
//     Conferido nas caps. 19, 20b, 28, 30, 31, 33, 34, 38, 39: sempre 6 (etapa 1) e 2 (etapa 2),
//     com ou sem mensagem de erro (logo, instrução, moldura e erro são accessible="false");
//   - o valor digitado não aparece na árvore: a prova é a mensagem de erro e o `enabled` do botão;
//   - digitar: 1 caractere por ação (string inteira perde caracteres; 120–170 ms ainda perdeu no
//     cartão, 260 ms não); apagar: segurar a tecla `delete` (alfa) / `Delete` (numérico) do
//     teclado, achada por nome — `clearValue` e "\b" não funcionam. Toque, arrasto, segurar e
//     tecla são ações W3C (BasePage), porque o host iOS do Device Farm não tem `mobile: keys`,
//     `mobile: tap`, `dragFromToForDuration` nem `touchAndHold` (CI Run #24/#25);
//   - erro do campo: logo depois do campo vêm a moldura do próximo campo (ou o botão); com erro,
//     vêm um ícone `Other` accessible="false" e o StaticText da mensagem (caps. 20b, 28, 30, 34, 39);
//   - enviar e finalizar: o 1º toque com o teclado aberto só fecha o teclado; o 2º age.
//
// Duas etapas:
//   1. e-mail, nome, sobrenome, CPF, nascimento, telefone → `create-account-submit`;
//   2. senha e confirmação → `create-account-security-submit`, que cria a conta e cai na Home
//      LOGADO (cap. 29), sem tela de sucesso nem verificação de e-mail.
// Os dois botões ficam enabled=false até a etapa inteira estar válida: é o assert sem texto.
// Build 1.22.2/513 (Android): com a etapa VÁLIDA o botão continua enabled=false, mas o toque
// avança (BUGS-APP.md A39; captures-2026-10-22-cadastro-513-conta-criada/). Por ordem do
// Marcio (2026-10-22), nas duas plataformas: botão que não habilitou com a etapa válida é só AVISO
// (log + print no Allure) e o teste toca mesmo assim; quem decide é o destino da tela. Botão
// HABILITADO com dado inválido continua sendo falha.

export type CampoCadastro = 'email' | 'firstName' | 'lastName' | 'document' | 'birthDate' | 'phone';

const ID_CAMPO: Record<CampoCadastro, string> = {
    email: 'create-account-email',
    firstName: 'create-account-firstName',
    lastName: 'create-account-lastName',
    document: 'create-account-document',
    birthDate: 'create-account-birthDate',
    phone: 'create-account-phone',
};

const ID_SENHA = 'create-account-security-password';
const ID_CONFIRMACAO = 'create-account-security-password-confirmation';
const ID_ENVIAR_ETAPA1 = 'create-account-submit';
const ID_FINALIZAR = 'create-account-security-submit';

const isIOS = () => process.env.PLATFORM === 'ios';

// iOS: posição (1-based) de cada campo na etapa 1; na etapa 2, senha = 1 e confirmação = 2.
const POSICAO_IOS: Record<CampoCadastro, number> = {
    email: 1, firstName: 2, lastName: 3, document: 4, birthDate: 5, phone: 6,
};
const PAUSA_TECLA_IOS = 260;
// No vídeo do AVD (Android 1.24.2, 2026-12-05) o modal abriu ~4 s depois de o e-mail perder o foco.
const ESPERA_MODAL_EMAIL = 10000;

export class CadastroPage extends BasePage {

    // true depois de digitar no e-mail, até o e-mail perder o foco e o modal da verificação ser tratado.
    private verificacaoDoEmailPendente = false;

    // Modal "Erro ao verificar email" (Android 1.24.2/574 e iOS 1.24.2/422, CI Run #73; Android no AVD,
    // 2026-12-05): ao perder o foco, o e-mail é consultado no servidor e o app abre um modal com OK por
    // cima do formulário. COMPORTAMENTO ESPERADO do app (Marcio, 2026-12-05): o teste toca em OK e segue.
    // Mesma regra nas duas plataformas: chamado logo depois do toque que tira o foco do e-mail (Android:
    // `validarErroNoCampo`; iOS: o toque no campo seguinte, em `focarCampoIOS`, porque no iOS a mensagem
    // é lida sem tirar o foco). Seletor: o modal genérico do app, `alert-modal` + `alert-modal-confirm`.
    // CONFERIDO no Android 1.24.2/574 (AVD, Appium, 2026-12-05): o modal abriu 4,1 s ("abc") e 3,8 s
    // (e-mail válido) depois do toque no Nome; com ele aberto a mensagem do campo dá isDisplayed=false,
    // depois do OK dá true. iOS: mesmo id no login recusado e no estoque, NÃO conferido neste modal.
    // Sem modal em 10 s, anexa a árvore e segue.
    private async fecharModalDaVerificacaoDoEmail(): Promise<boolean> {
        if (!this.verificacaoDoEmailPendente) return false;
        this.verificacaoDoEmailPendente = false;
        const modal = seletorTestId('alert-modal');
        const abriu = await $(modal).waitForDisplayed({ timeout: ESPERA_MODAL_EMAIL }).then(() => true).catch(() => false);
        if (!abriu) {
            console.log(`ℹ E-mail fora de foco: o modal da verificação do e-mail não abriu em ${ESPERA_MODAL_EMAIL / 1000}s`);
            allure.addAttachment('Criar Conta — árvore depois de sair do e-mail (sem modal)', await driver.getPageSource(), 'text/xml');
            return false;
        }
        allure.addAttachment('Criar Conta — modal da verificação do e-mail',
            Buffer.from(await driver.takeScreenshot(), 'base64'), 'image/png');
        await (await $(seletorTestId('alert-modal-confirm'))).click();
        const fechou = await driver
            .waitUntil(async () => !(await $(modal).isDisplayed().catch(() => false)), { timeout: 10000, interval: 500 })
            .then(() => true)
            .catch(() => false);
        if (!fechou) {
            allure.addAttachment('Criar Conta — árvore com o modal do e-mail', await driver.getPageSource(), 'text/xml');
            throw new Error('Criar Conta: o modal da verificação do e-mail (alert-modal) não fechou depois do OK (alert-modal-confirm).');
        }
        console.log('✅ Modal da verificação do e-mail fechado pelo OK');
        await driver.pause(1000);
        return true;
    }

    // ---------- iOS ----------

    // Campo nº `posicao` da etapa aberta: só um dos dois botões existe na tela por vez.
    private seletorCampoIOS(posicao: number): string {
        return `(//*[@name="${ID_ENVIAR_ETAPA1}" or @name="${ID_FINALIZAR}"]` +
            `/preceding-sibling::XCUIElementTypeOther[@accessible="true"])[${posicao}]`;
    }

    // Moldura do campo: o irmão imediatamente anterior a ele.
    private seletorCaixaIOS(posicao: number): string {
        return `${this.seletorCampoIOS(posicao)}/preceding-sibling::*[1]`;
    }

    // Rect do elemento depois de a tela parar de rolar: a tela rola a cada tecla digitada
    // (captures-2026-10-18-cadastro-telefone, y do Phone 629/574/605 → 509), e um rect lido no
    // meio da rolagem manda o toque para o teclado. Duas leituras iguais seguidas = parou.
    private async rectEstavelIOS(seletor: string) {
        let anterior = await driver.getElementRect(await $(seletor).elementId);
        for (let i = 0; i < 15; i++) {
            await driver.pause(300);
            const atual = await driver.getElementRect(await $(seletor).elementId);
            if (atual.x === anterior.x && atual.y === anterior.y && atual.height === anterior.height) return atual;
            anterior = atual;
        }
        return anterior;
    }

    // Tecla "." do teclado numérico: existe no do Nascimento e não no do telefone (cap. 13 × 14d
    // de captures-2026-10-18-cadastro-telefone). Ainda presente depois do toque no Phone = o foco
    // ficou no Nascimento.
    private async teclaPontoNaTelaIOS(): Promise<boolean> {
        return (await $$('-ios predicate string:type == "XCUIElementTypeKey" AND name == "."').length) > 0;
    }

    // Toque na caixa do campo, perto da borda direita (o centro cai no placeholder, que some ao
    // focar); ponto calculado do rect do próprio elemento, lido com a tela parada. Se a caixa
    // estiver atrás do teclado, arrasta o formulário para cima antes (cap. 14d). Confere o teclado
    // aberto e, no telefone, a troca de teclado (sem a tecla ".").
    private async focarCampoIOS(posicao: number) {
        const teclado = '-ios class chain:**/XCUIElementTypeKeyboard';
        const seletor = this.seletorCaixaIOS(posicao);
        for (let tentativa = 1; tentativa <= 3; tentativa++) {
            const existe = await $(seletor).waitForExist({ timeout: 10000 }).then(() => true).catch(() => false);
            if (!existe) {
                throw new Error(`Criar Conta (iOS): o campo nº ${posicao} (irmão accessible antes do botão da etapa) não está na árvore.`);
            }
            let caixa = await this.rectEstavelIOS(seletor);
            const tecladoAberto = await $(teclado).isExisting();
            if (tecladoAberto) {
                const tec = await driver.getElementRect(await $(teclado).elementId);
                const sobra = caixa.y + caixa.height + 16 - tec.y;
                if (sobra > 0) {
                    // arrasta de logo acima do teclado para cima, a distância que a caixa precisa subir
                    const xMeio = Math.round(tec.x + tec.width / 2);
                    const yIni = Math.round(tec.y - 20);
                    const yFim = Math.max(Math.round(yIni - sobra - 40), 80);
                    console.log(`↕ Campo nº ${posicao} atrás do teclado (${Math.round(sobra)} pt): arrastando o formulário`);
                    await this.arrastar(xMeio, yIni, xMeio, yFim, 500);
                    caixa = await this.rectEstavelIOS(seletor);
                    if (caixa.y + caixa.height > tec.y) {
                        console.log(`⚠ Tentativa ${tentativa}/3: campo nº ${posicao} continua atrás do teclado`);
                        continue;
                    }
                }
            }
            const pontoAntes = tecladoAberto && await this.teclaPontoNaTelaIOS();
            await this.tocarPonto(caixa.x + caixa.width - 40, caixa.y + caixa.height / 2);
            if (posicao !== POSICAO_IOS.email && await this.fecharModalDaVerificacaoDoEmail()) {
                console.log(`↻ Campo nº ${posicao}: o modal do e-mail tirou o foco — tocando de novo`);
                continue;
            }
            if (!(await $(teclado).waitForExist({ timeout: 5000 }).then(() => true).catch(() => false))) {
                console.log(`⚠ Toque ${tentativa}/3 no campo nº ${posicao} não abriu o teclado`);
                continue;
            }
            if (posicao === POSICAO_IOS.phone && pontoAntes) {
                await driver.pause(500);
                if (await this.teclaPontoNaTelaIOS()) {
                    console.log(`⚠ Toque ${tentativa}/3 no telefone: o teclado com "." continua (foco no Nascimento)`);
                    continue;
                }
            }
            return;
        }
        throw new Error(`Criar Conta (iOS): não consegui focar o campo nº ${posicao} em 3 tentativas ` +
            '(teclado não abriu, campo atrás do teclado ou foco ficou no campo anterior).');
    }

    // Apaga o campo focado: segura a tecla de apagar (`delete` no teclado alfa, `Delete` no numérico).
    private async limparCampoIOS() {
        const seletor = '-ios predicate string:type == "XCUIElementTypeKey" AND (name == "delete" OR name == "Delete")';
        if (!(await $(seletor).waitForExist({ timeout: 5000 }).then(() => true).catch(() => false))) {
            throw new Error('Criar Conta (iOS): a tecla de apagar (delete/Delete) não está no teclado.');
        }
        await this.segurarElemento(seletor, 3500);
        await driver.pause(300);
    }

    private async digitarCampoIOS(posicao: number, valor: string) {
        await this.focarCampoIOS(posicao);
        await this.limparCampoIOS();
        for (const caractere of valor) {
            await this.teclaW3C(caractere);
            await driver.pause(PAUSA_TECLA_IOS);
        }
        await driver.pause(500);
    }

    private async botaoHabilitadoIOS(id: string): Promise<boolean> {
        const botao = await $(seletorTestId(id));
        if (!(await botao.waitForExist({ timeout: 10000 }).then(() => true).catch(() => false))) {
            throw new Error(`Criar Conta (iOS): ${id} não está na árvore.`);
        }
        await driver.pause(1000);
        return (await botao.getAttribute('enabled')) === 'true';
    }

    // Toca até 2 vezes (o 1º toque com teclado aberto só fecha o teclado) até `chegou()` ser verdade.
    // Nas duas plataformas: no Android 513 o 1º toque também só fechou o teclado (cap. 19 da captura
    // da conta criada). Com `maxToques` = 1, toca uma vez só e espera o `timeoutFinal` inteiro.
    private async tocarAteAvancar(id: string, chegou: () => Promise<boolean>, timeoutFinal: number, maxToques = 2): Promise<boolean> {
        for (let toque = 1; toque <= maxToques; toque++) {
            const botao = await $(seletorTestId(id));
            if (!(await botao.isExisting().catch(() => false))) break;
            await this.fechaBanner();
            // O botão pode sair da tela entre o `isExisting` e o clique, porque o toque anterior avançou
            // devagar (1.23.0/541, AVD, 2026-11-10: "element wasn't found" no 2º toque do Finalizar, com
            // a Home no print da falha). Nesse caso quem decide é o destino da tela, não o clique.
            const clicou = await botao.click().then(() => true).catch(() => false);
            if (!clicou) return chegou();
            console.log(`👆 ${id} (toque ${toque}/${maxToques})`);
            const ok = await driver
                .waitUntil(chegou, { timeout: toque < maxToques ? 5000 : timeoutFinal, interval: 500 })
                .then(() => true)
                .catch(() => false);
            if (ok) return true;
        }
        return chegou();
    }

    // iPhone de tela grande (Remote Access, 440x956, 1.24.1, 2026-12-04): depois do telefone o teclado
    // numérico (sem Return) começa em y 652 e o `create-account-submit` fica em y 669, atrás dele; os 2
    // toques do `tocarAteAvancar` caem no teclado e a etapa 2 não abre (scratchpad cap. 29). O formulário
    // não tem área livre com id: o toque vai a 50% da largura e 20% da altura da janela (logo/instrução
    // do topo), como FRAÇÃO, e só quando o botão está coberto. Validado na sessão: o teclado fechou e a
    // conta foi criada. Exceção de coordenada registrada na tabela do REQUIREMENTS.md (Marcio, 2026-12-04).
    // Android não muda: lá o `fecharTeclado` (hideKeyboard) já resolve.
    private async descobrirBotaoAtrasDoTecladoIOS(id: string) {
        const teclado = '-ios class chain:**/XCUIElementTypeKeyboard';
        if (!(await $(teclado).isExisting().catch(() => false))) return;
        const botao = await $(seletorTestId(id));
        if (!(await botao.isExisting().catch(() => false))) return;
        const b = await driver.getElementRect(await botao.elementId);
        const tec = await driver.getElementRect(await $(teclado).elementId);
        if (b.y + b.height <= tec.y) return;
        const janela = await driver.getWindowRect();
        console.log(`⌨ ${id} atrás do teclado (botão y ${Math.round(b.y)}, teclado y ${Math.round(tec.y)}): toque a 20% da altura para fechar o teclado`);
        await this.tocarPonto(janela.width * 0.5, janela.height * 0.2);
        const fechou = await driver.waitUntil(async () => !(await $(teclado).isExisting().catch(() => false)),
            { timeout: 5000, interval: 500 }).then(() => true).catch(() => false);
        if (!fechou) {
            allure.addAttachment(`Criar Conta — teclado não fechou (${id})`, Buffer.from(await driver.takeScreenshot(), 'base64'), 'image/png');
            allure.addAttachment(`Criar Conta — árvore (${id})`, await driver.getPageSource(), 'text/xml');
            throw new Error(`Criar Conta (iOS): ${id} atrás do teclado e o toque a 20% da altura da janela não fechou o teclado em 5s.`);
        }
        await driver.pause(1000);
    }

    // ---------- Android ----------

    // Mensagem de erro do campo, SEM id e sem texto (regra: o teste não valida texto): o TextView
    // logo depois do ícone (SvgView) que segue o contêiner do campo. Validado com lxml nos caps. 16,
    // 18 e 21 (draft 35): devolve a mensagem quando há erro e nada quando não há. `lastName` não foi
    // validado com ele (mesma estrutura, inferido). Pedido de id no ELEMENTOS-SEM-TESTID.md, seção 6.
    private seletorErro(campo: CampoCadastro): string {
        return `//*[@resource-id="${ID_CAMPO[campo]}"]/../following-sibling::*[1][@class="com.horcrux.svg.SvgView"]` +
            '/following-sibling::*[1][@class="android.widget.TextView"]';
    }

    private async fecharTeclado() {
        if (await driver.isKeyboardShown().catch(() => false)) {
            await driver.hideKeyboard().catch(() => undefined);
            await driver.pause(500);
        }
    }

    private async digitar(id: string, valor: string) {
        const campo = await $(seletorTestId(id));
        await this.waitForElement(campo);
        await campo.click();
        await campo.clearValue();
        await campo.addValue(valor);
        await driver.pause(500);
    }

    private async botaoHabilitado(id: string): Promise<boolean> {
        await this.fecharTeclado();
        const botao = await $(seletorTestId(id));
        await this.waitForElement(botao);
        await driver.pause(1000);
        return botao.isEnabled();
    }

    // Login → Criar Conta. O nó `login-create-account` é clickable=false, mas o toque no centro dele
    // abre a tela (cap. 13 → 14). Confere a etapa 1 aberta com o botão desabilitado (formulário vazio).
    async abrirCadastro() {
        const link = await $(seletorTestId('login-create-account'));
        await this.waitForElement(link);
        await this.fechaBanner();
        await link.click();
        await driver.pause(timewhait);

        if (isIOS()) {
            // iOS: os campos não têm id; a tela é provada pelo botão da etapa 1 (cap. 19).
            const abriuIOS = await $(seletorTestId(ID_ENVIAR_ETAPA1))
                .waitForExist({ timeout: 20000 })
                .then(() => true)
                .catch(() => false);
            if (!abriuIOS) {
                throw new Error('Criar Conta não abriu: create-account-submit não apareceu em 20s depois de tocar em login-create-account.');
            }
            if (await this.botaoHabilitadoIOS(ID_ENVIAR_ETAPA1)) {
                throw new Error('Criar Conta abriu com create-account-submit HABILITADO: o formulário não está vazio.');
            }
            console.log('📝 Tela de Criar Conta (etapa 1) aberta com o formulário vazio');
            return;
        }

        const abriu = await $(seletorTestId(ID_CAMPO.email))
            .waitForDisplayed({ timeout: 20000 })
            .then(() => true)
            .catch(() => false);
        if (!abriu) {
            throw new Error('Criar Conta não abriu: create-account-email não ficou visível em 20s depois de tocar em login-create-account.');
        }
        if (await this.botaoHabilitado(ID_ENVIAR_ETAPA1)) {
            throw new Error('Criar Conta abriu com create-account-submit HABILITADO: o formulário não está vazio.');
        }
        console.log('📝 Tela de Criar Conta (etapa 1) aberta com o formulário vazio');
    }

    // Etapa 1: preenche um campo (CPF, nascimento e telefone só com dígitos: a máscara é do app).
    async preencherCampo(campo: CampoCadastro, valor: string) {
        if (isIOS()) {
            await this.digitarCampoIOS(POSICAO_IOS[campo], valor);
        } else {
            await this.digitar(ID_CAMPO[campo], valor);
        }
        if (campo === 'email') this.verificacaoDoEmailPendente = true;
        console.log(`⌨ ${campo}: "${valor}"`);
    }

    // A validação aparece ao perder o foco (campo intocado não mostra erro; cap. 15). Por isso o
    // foco vai para outro campo antes de olhar a mensagem.
    async validarErroNoCampo(campo: CampoCadastro, comErro: boolean) {
        if (isIOS()) return this.validarErroNoCampoIOS(campo, comErro);
        // O campo que recebe o foco é o mais próximo ACIMA que está na tela. Com o teclado aberto o
        // formulário rola e o `create-account-email` sai da árvore: CI Run #29 (1.22.2/512), S23+ e
        // S26 Ultra, no telefone — o print da falha mostra o erro "Telefone inválido" na tela e o 1º
        // campo visível é o Nome. Para o e-mail, o Nome (abaixo).
        const ordem = Object.keys(ID_CAMPO) as CampoCadastro[];
        const candidatos: CampoCadastro[] = campo === 'email'
            ? ['firstName']
            : ordem.slice(0, ordem.indexOf(campo)).reverse();
        let outro: CampoCadastro | null = null;
        for (const c of candidatos) {
            if (await $(seletorTestId(ID_CAMPO[c])).isDisplayed().catch(() => false)) { outro = c; break; }
        }
        if (!outro) {
            throw new Error(`Campo "${campo}": nenhum outro campo na tela para tirar o foco (${candidatos.join(', ')}).`);
        }
        await (await $(seletorTestId(ID_CAMPO[outro]))).click();
        await driver.pause(1000);
        await this.fecharModalDaVerificacaoDoEmail();

        const apareceu = await $(this.seletorErro(campo))
            .waitForDisplayed({ timeout: comErro ? 5000 : 2000 })
            .then(() => true)
            .catch(() => false);
        if (apareceu !== comErro) {
            throw new Error(
                `Campo "${campo}": esperado ${comErro ? 'COM' : 'SEM'} mensagem de erro, ` +
                `mas a tela mostrou ${apareceu ? 'a mensagem' : 'nenhuma mensagem'}.`
            );
        }
        console.log(`✅ Campo "${campo}" ${comErro ? 'com' : 'sem'} mensagem de erro, como esperado`);
    }

    // iOS: a mensagem aparece com o foco ainda no campo (cap. 20b), então não há blur. Erro = o
    // campo seguido de um nó accessible="false" (ícone) e de um StaticText, sem ler o texto. Sem
    // erro, o 1º irmão seguinte é a moldura do próximo campo (e o 2º, o campo) ou o botão
    // (accessible="true"), o que exclui o "Already have an account?" depois do telefone.
    private async validarErroNoCampoIOS(campo: CampoCadastro, comErro: boolean) {
        const erro = `${this.seletorCampoIOS(POSICAO_IOS[campo])}` +
            '/following-sibling::*[1][@accessible="false"]/following-sibling::*[1][self::XCUIElementTypeStaticText]';

        const apareceu = await $(erro)
            .waitForExist({ timeout: comErro ? 5000 : 2000 })
            .then(() => true)
            .catch(() => false);
        if (apareceu !== comErro) {
            throw new Error(
                `Campo "${campo}": esperado ${comErro ? 'COM' : 'SEM'} mensagem de erro, ` +
                `mas a tela mostrou ${apareceu ? 'a mensagem' : 'nenhuma mensagem'} (StaticText logo depois do campo).`
            );
        }
        console.log(`✅ Campo "${campo}" ${comErro ? 'com' : 'sem'} mensagem de erro, como esperado`);
    }

    // Habilitado esperado e não veio = só aviso (ver o topo do arquivo); o contrário é falha.
    private async conferirBotao(id: string, nome: string, habilitado: boolean) {
        const real = isIOS() ? await this.botaoHabilitadoIOS(id) : await this.botaoHabilitado(id);
        if (real === habilitado) {
            console.log(`✅ ${nome} ${habilitado ? 'habilitado' : 'desabilitado'}, como esperado`);
            return;
        }
        if (!habilitado) {
            throw new Error(`${id}: esperado DESABILITADO, está habilitado.`);
        }
        console.log(`⚠ ${nome} (${id}) NÃO habilitou com a etapa válida — tocando mesmo assim (bug do app)`);
        allure.addAttachment(
            `Aviso — ${id} não habilitou com a etapa válida`,
            Buffer.from(await driver.takeScreenshot(), 'base64'),
            'image/png'
        );
    }

    async validarEnviarEtapa1(habilitado: boolean) {
        await this.conferirBotao(ID_ENVIAR_ETAPA1, 'Enviar da etapa 1', habilitado);
    }

    // Etapa 1 → etapa 2 (senha). Destino: iOS, o botão da etapa 2 na árvore (cap. 33); Android, o
    // campo de senha visível.
    async enviarEtapa1() {
        const chegou = isIOS()
            ? () => $(seletorTestId(ID_FINALIZAR)).isExisting().catch(() => false)
            : () => $(seletorTestId(ID_SENHA)).isDisplayed().catch(() => false);
        if (!isIOS()) await this.fecharTeclado();
        else await this.descobrirBotaoAtrasDoTecladoIOS(ID_ENVIAR_ETAPA1);
        if (!(await this.tocarAteAvancar(ID_ENVIAR_ETAPA1, chegou, 20000))) {
            throw new Error('Etapa 2 (senha) não abriu depois de 2 toques em create-account-submit.');
        }
        console.log('🔒 Etapa 2 (senha) aberta');
    }

    // A senha vai para o log e para o relatório de propósito: conta descartável, e o Marcio pediu
    // todos os dados preenchidos registrados (2026-10-16).
    async preencherSenha(senha: string, confirmacao: string) {
        if (isIOS()) {
            await this.digitarCampoIOS(1, senha);
            await this.digitarCampoIOS(2, confirmacao);
        } else {
            await this.digitar(ID_SENHA, senha);
            await this.digitar(ID_CONFIRMACAO, confirmacao);
        }
        console.log(`⌨ Senha: "${senha}" / confirmação: "${confirmacao}"`);
    }

    // Senha fora das regras = finalizar desabilitado. As mensagens da etapa 2 não são conferidas:
    // o XPath do draft 35 não foi verificado nesta etapa (draft 36).
    async validarFinalizar(habilitado: boolean) {
        await this.conferirBotao(ID_FINALIZAR, 'Finalizar', habilitado);
    }

    // Cria a conta. Destino: a etapa 2 sai da tela e a barra de abas aparece (Home logada; iOS cap.
    // 42, Android cap. 24 da conta criada no 513). Quem chama valida a Home e o Menu logado.
    //
    // Android: UM toque só. O teclado já está fechado e o 1º toque já envia o cadastro, mas a Home leva
    // até 26 s (CI Runs #55 a #80: 1 toque bastou em todos). O 2º toque, 5 s depois, reenviava o cadastro
    // e o app respondia "Email already registered" com a conta criada (AVD, 1.25.0/583, 2026-12-15).
    // iOS: continuam 2, porque o 1º toque só fecha o teclado (2 toques em todos os runs do CI, #55 a #81).
    async finalizar() {
        const toques = isIOS() ? 2 : 1;
        // iOS: fora da árvore (como passou no CI Run #36); Android: fora da tela.
        const chegou = async () =>
            !(await (isIOS()
                ? $(seletorTestId(ID_FINALIZAR)).isExisting()
                : $(seletorTestId(ID_FINALIZAR)).isDisplayed()).catch(() => false)) &&
            (await $(seletorTestId('tab-menu')).isDisplayed().catch(() => false));
        if (!isIOS()) await this.fecharTeclado();
        if (!(await this.tocarAteAvancar(ID_FINALIZAR, chegou, isIOS() ? 30000 : 60000, toques))) {
            throw new Error(`Cadastro não concluído: a Home não apareceu depois de ${toques} toque(s) em create-account-security-submit (conferir o vídeo: e-mail/CPF já cadastrado?).`);
        }
        console.log('🎉 Cadastro enviado: saiu da etapa 2');
    }
}
