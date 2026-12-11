// Conta fixa de cada aparelho no teste de troca de senha (`09-troca-senha`).
//
// Decisão do Marcio (2026-12-10, `plans/2026-12-10-teste-troca-senha.md`): 12 contas, uma por aparelho
// do CI + 1 local (AVD e iOS Remote Access; local roda 1 teste por vez). As 12 foram criadas no AVD
// (Android 1.25.0/576) e estão no `MASSA-DE-DADOS.md`. Os 11 aparelhos trocam a senha AO MESMO TEMPO,
// então cada um precisa do SEU e-mail: o script que lê o e-mail só devolve o link do endereço exato.
// A senha não é guardada: o "Esqueci a senha" não pede a antiga, e cada run grava uma nova.
//
// Android: pelo PREFIXO do modelo (como `device-index.ts`). iOS: pelo `DEVICE_LABEL` que o CI injeta
// (nome do aparelho no Device Farm, ex. "Apple iPhone 14 Pro Max"); "Pro Max" antes do modelo base.

const PREFIXO = 'mrn.quality.assurance+senha-';
const DOMINIO = '@gmail.com';

const ANDROID: Record<string, string> = {
    'SM-S918': 's23u', // Galaxy S23 Ultra
    'SM-S916': 's23p', // Galaxy S23+
    'SM-S928': 's24u', // Galaxy S24 Ultra
    'SM-S926': 's24p', // Galaxy S24+
    'SM-S938': 's25u', // Galaxy S25 Ultra
    'SM-S948': 's26u', // Galaxy S26 Ultra
};

const IOS: Array<[RegExp, string]> = [
    [/iphone\s*15\s*pro\s*max/i, 'ip15pm'],
    [/iphone\s*15\b/i, 'ip15'],
    [/iphone\s*14\s*pro\s*max/i, 'ip14pm'],
    [/iphone\s*14\b/i, 'ip14'],
    [/iphone\s*13\b/i, 'ip13'],
];

export async function emailDaTrocaDeSenha(): Promise<string> {
    const noDeviceFarm = !!process.env.DEVICEFARM_DEVICE_UDID;
    if (!noDeviceFarm) return `${PREFIXO}local${DOMINIO}`;

    if (process.env.PLATFORM === 'ios') {
        const nome = process.env.DEVICE_LABEL || process.env.DEVICEFARM_DEVICE_NAME || '';
        const achou = IOS.find(([re]) => re.test(nome));
        if (!achou) {
            throw new Error(`Troca de senha: o iPhone "${nome}" não está na tabela de contas (test/utils/contas-troca-senha.ts).`);
        }
        return `${PREFIXO}${achou[1]}${DOMINIO}`;
    }

    const modelo = String((driver.capabilities as Record<string, unknown>).deviceModel ?? '');
    const achou = Object.entries(ANDROID).find(([prefixo]) => modelo.startsWith(prefixo));
    if (!achou) {
        throw new Error(`Troca de senha: o modelo "${modelo}" não está na tabela de contas (test/utils/contas-troca-senha.ts).`);
    }
    return `${PREFIXO}${achou[1]}${DOMINIO}`;
}
