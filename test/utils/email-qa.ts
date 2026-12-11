// Leitura do link de troca de senha na caixa do QA (`mrn.quality.assurance@gmail.com`).
//
// Quem lê o Gmail é o Apps Script `link-troca-senha`, publicado na conta do QA (decisão do Marcio,
// 2026-12-10; o OAuth do Google Cloud foi abandonado). Ele devolve `{"link": ...}` só de e-mail cujo
// destinatário é o endereço `+` EXATO pedido e recebido depois de `since` (ms); `{"link": null}` se ainda
// não chegou; `{"erro": ...}` sem chave ou com endereço fora do padrão. Assim os 11 aparelhos do CI, que
// pedem o link ao mesmo tempo, nunca recebem o link de outro.
//
// URL e chave vêm do `.env` (local) ou dos secrets do CI (`QA_EMAIL_SCRIPT_URL`, `QA_EMAIL_SCRIPT_KEY`) e
// NUNCA vão para log nem para o Allure. O link também não: ele troca a senha da conta.

const ESPERA_TOTAL_MS = 180_000;
const INTERVALO_MS = 5_000;

export async function lerLinkDeTrocaDeSenha(email: string, desde: number): Promise<{ link: string; segundos: number }> {
    const url = (process.env.QA_EMAIL_SCRIPT_URL || '').trim();
    const chave = (process.env.QA_EMAIL_SCRIPT_KEY || '').trim();
    if (!url || !chave) {
        throw new Error('Troca de senha: QA_EMAIL_SCRIPT_URL ou QA_EMAIL_SCRIPT_KEY ausente (.env local ou secrets do CI).');
    }

    const consulta = new URLSearchParams({ key: chave, to: email, since: String(desde) });
    const inicio = Date.now();
    let ultimoErroDeRede = '';
    while (Date.now() - inicio < ESPERA_TOTAL_MS) {
        let resposta: { link?: string | null; erro?: string } | null = null;
        try {
            const r = await fetch(`${url}?${consulta}`);
            resposta = (await r.json()) as { link?: string | null; erro?: string };
        } catch (e) {
            // Falha de rede ou resposta não-JSON: tenta de novo até o prazo, sem expor a URL.
            ultimoErroDeRede = e instanceof Error ? e.name : String(e);
        }
        if (resposta?.erro) {
            throw new Error(`Troca de senha: o script do e-mail respondeu "${resposta.erro}".`);
        }
        if (resposta?.link) {
            return { link: resposta.link, segundos: Math.round((Date.now() - inicio) / 1000) };
        }
        await new Promise((ok) => setTimeout(ok, INTERVALO_MS));
    }
    throw new Error(
        `Troca de senha: o e-mail com o link não chegou em ${ESPERA_TOTAL_MS / 1000} s para ${email}` +
        (ultimoErroDeRede ? ` (último erro de rede: ${ultimoErroDeRede})` : '') + '.'
    );
}
