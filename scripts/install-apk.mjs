#!/usr/bin/env node
import { execSync } from 'child_process';
import { createWriteStream, existsSync, mkdirSync, renameSync, rmSync, unlinkSync, writeFileSync } from 'fs';
import https from 'https';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
try {
    const { config } = await import('dotenv');
    config({ path: path.join(projectRoot, '.env') });
} catch {
    // dotenv não disponível; usa process.env diretamente
}

const EXPO_TOKEN = process.env.EXPO_TOKEN;
if (!EXPO_TOKEN) {
    console.error('EXPO_TOKEN não encontrado no .env');
    process.exit(1);
}

const EXPO_PROJECT_ID = process.env.EXPO_PROJECT_ID;
if (!EXPO_PROJECT_ID) {
    console.error('EXPO_PROJECT_ID não encontrado no .env');
    console.error('Encontre em: expo.dev → projeto ecomm → Project Settings → Project ID');
    process.exit(1);
}

const TARGET_BUNDLE_ID = 'com.aramis.ecomm';

// Espera o emulador ficar pronto antes do `adb install`. Se o adb estava parado (ex.: `adb
// kill-server` ao fim de uma captura), o 1º comando sobe o daemon e o emulador aparece como
// `offline` por alguns segundos — o install imediato falhava com "adb.exe: device offline"
// (2026-10-22, 2x). Critério: `adb get-state` = device e `sys.boot_completed` = 1.
function esperarEmuladorPronto(timeoutMs = 90000) {
    const inicio = Date.now();
    while (Date.now() - inicio < timeoutMs) {
        try {
            const estado = execSync('adb get-state', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
            const boot = execSync('adb shell getprop sys.boot_completed', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
            if (estado === 'device' && boot === '1') {
                console.log(`Emulador pronto (${Math.round((Date.now() - inicio) / 1000)}s)`);
                return;
            }
        } catch {
            // offline, sem device ou daemon subindo: tenta de novo
        }
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000);
    }
    console.error(`Emulador não ficou pronto em ${timeoutMs / 1000}s (adb get-state ≠ device ou boot incompleto). Confira 'adb devices'.`);
    process.exit(1);
}
const noInstall = process.argv.includes('--no-install');
const platformUpper = (() => {
    const idx = process.argv.indexOf('--platform');
    return idx !== -1 ? process.argv[idx + 1].toUpperCase() : 'ANDROID';
})();

// ── Seleção do build: profile e data vêm do ambiente (.env local / Repo Secrets na esteira) ──
// Ausentes => comportamento histórico: profile 'development' + build mais recente.
// Vazio conta como ausente: `${{ secrets.X }}` de um secret não cadastrado vira string vazia,
// e foi exatamente isso que fez a esteira baixar 'development' quando os valores estavam
// cadastrados como Secrets mas o workflow lia do namespace `vars.` (namespaces distintos).
const envValue = (name) => {
    const value = process.env[name]?.trim();
    return value ? value : undefined;
};
// 'YYYY-MM-DD' é o placeholder do .env — vale como não preenchido
const envDate = (name) => {
    const value = envValue(name);
    return (!value || /^y{4}-m{2}-d{2}$/i.test(value)) ? undefined : value;
};

// Android e iOS às vezes são publicados em profiles diferentes, daí uma variável por plataforma
// (BUILD_PROFILE serve de fallback comum às duas).
const BUILD_PROFILE = (platformUpper === 'IOS'
    ? envValue('BUILD_PROFILE_IOS')
    : envValue('BUILD_PROFILE_ANDROID'))
    ?? envValue('BUILD_PROFILE')
    ?? 'development';

// latest  -> build FINISHED mais recente do profile/bundle
// date    -> mais recente dentro do intervalo BUILD_FROM..BUILD_TO (inclusivo nas duas pontas)
// version -> build com a versão e/ou o número de build pedidos (BUILD_VERSION_*/BUILD_NUMBER_*)
const BUILD_SELECTION = (envValue('BUILD_SELECTION') ?? 'latest').toLowerCase();
const BUILD_FROM = envDate('BUILD_FROM');
const BUILD_TO   = envDate('BUILD_TO');

if (!['latest', 'date', 'version'].includes(BUILD_SELECTION)) {
    console.error(`BUILD_SELECTION inválido: '${BUILD_SELECTION}'. Use 'latest', 'date' ou 'version'.`);
    process.exit(1);
}

// Android e iOS têm versão e número de build próprios (ex.: Android 1.22.2/513, iOS 1.21.7/352),
// daí uma variável por plataforma, com BUILD_VERSION/BUILD_NUMBER de fallback comum.
// Com as duas preenchidas, as duas têm que bater; só a versão -> o build mais recente dela.
const BUILD_VERSION = (platformUpper === 'IOS'
    ? envValue('BUILD_VERSION_IOS')
    : envValue('BUILD_VERSION_ANDROID'))
    ?? envValue('BUILD_VERSION');
const BUILD_NUMBER = (platformUpper === 'IOS'
    ? envValue('BUILD_NUMBER_IOS')
    : envValue('BUILD_NUMBER_ANDROID'))
    ?? envValue('BUILD_NUMBER');

// Sem versão nem número para a plataforma, falha aqui: cair em outro build em silêncio
// faria o teste rodar num app diferente do pedido.
if (BUILD_SELECTION === 'version' && !BUILD_VERSION && !BUILD_NUMBER) {
    const sufixo = platformUpper === 'IOS' ? 'IOS' : 'ANDROID';
    console.error(`BUILD_SELECTION=version exige BUILD_VERSION_${sufixo} e/ou BUILD_NUMBER_${sufixo} preenchidos (ou BUILD_VERSION/BUILD_NUMBER).`);
    process.exit(1);
}

const matchesVersion = (b) =>
    BUILD_SELECTION !== 'version' || (
        (!BUILD_VERSION || String(b.appVersion ?? '').trim() === BUILD_VERSION) &&
        (!BUILD_NUMBER  || String(b.appBuildVersion ?? '').trim() === BUILD_NUMBER)
    );

// Converte 'YYYY-MM-DD' para timestamp local. endOfDay=true -> 23:59:59.999 do mesmo dia.
function parseLocalDate(value, label, endOfDay) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        console.error(`${label} inválido: '${value}'. Use o formato 'YYYY-MM-DD'.`);
        process.exit(1);
    }
    const [year, month, day] = value.split('-').map(Number);
    const date = endOfDay
        ? new Date(year, month - 1, day, 23, 59, 59, 999)
        : new Date(year, month - 1, day, 0, 0, 0, 0);
    // Rejeita datas que "transbordam" (ex.: 2026-02-31 vira 03/03)
    if (Number.isNaN(date.getTime()) || date.getMonth() !== month - 1 || date.getDate() !== day) {
        console.error(`${label} não é uma data válida: '${value}'.`);
        process.exit(1);
    }
    return date.getTime();
}

let rangeStart = -Infinity;
let rangeEnd = Infinity;

if (BUILD_SELECTION === 'date') {
    if (!BUILD_FROM && !BUILD_TO) {
        console.error("BUILD_SELECTION=date exige BUILD_FROM e/ou BUILD_TO preenchidos ('YYYY-MM-DD').");
        process.exit(1);
    }
    if (BUILD_FROM) rangeStart = parseLocalDate(BUILD_FROM, 'BUILD_FROM', false);
    if (BUILD_TO)   rangeEnd   = parseLocalDate(BUILD_TO,   'BUILD_TO',   true);
    if (rangeStart > rangeEnd) {
        console.error(`Intervalo inválido: BUILD_TO (${BUILD_TO}) é anterior a BUILD_FROM (${BUILD_FROM}).`);
        process.exit(1);
    }
}

const isInRange = (createdAt) => {
    const ts = new Date(createdAt).getTime();
    return ts >= rangeStart && ts <= rangeEnd;
};

// Descreve o intervalo configurado, para logs e mensagens de erro
const rangeLabel = BUILD_SELECTION === 'date'
    ? (BUILD_FROM && BUILD_TO
        ? `entre ${BUILD_FROM} e ${BUILD_TO}`
        : BUILD_FROM
            ? `a partir de ${BUILD_FROM}`
            : `até ${BUILD_TO}`)
    : BUILD_SELECTION === 'version'
        ? [BUILD_VERSION && `versão ${BUILD_VERSION}`, BUILD_NUMBER && `build ${BUILD_NUMBER}`]
            .filter(Boolean).join(', ')
        : 'mais recente';

function graphqlRequest(query, variables = {}) {
    return new Promise((resolve, reject) => {
        const body = JSON.stringify({ query, variables });
        const req = https.request({
            hostname: 'api.expo.dev',
            path: '/graphql',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${EXPO_TOKEN}`,
                'Accept': 'application/json',
            },
        }, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                let json;
                try { json = JSON.parse(data); } catch {
                    reject(new Error(`Resposta não-JSON (HTTP ${res.statusCode}): ${data.slice(0, 300)}`));
                    return;
                }
                if (json.errors && !json.data) {
                    reject(new Error(`GraphQL errors:\n${JSON.stringify(json.errors, null, 2)}`));
                    return;
                }
                resolve(json.data);
            });
        });
        req.on('error', reject);
        req.write(body);
        req.end();
    });
}

// Discover the current API structure for listing builds
console.log('Descobrindo schema da API EAS...');
const schemaData = await graphqlRequest(`{
    appQuery: __type(name: "AppQuery") {
        fields { name args { name } }
    }
    appType: __type(name: "App") {
        fields { name args { name } }
    }
}`);

const appQueryFields = schemaData?.appQuery?.fields ?? [];
const appTypeFields  = schemaData?.appType?.fields  ?? [];

// Find how to get an App by its project ID (byId, byProjectId, etc.)
const appByIdField = appQueryFields.find(f =>
    f.args?.some(a => ['appId', 'id', 'projectId'].includes(a.name))
);
// Find how builds are listed on the App type
const buildsField = appTypeFields.find(f => f.name === 'builds');

if (!appByIdField || !buildsField) {
    console.error('Não foi possível mapear o caminho até builds na API EAS.');
    console.error('AppQuery fields:', appQueryFields.map(f => `${f.name}(${f.args?.map(a => a.name).join(', ')})`).join('; ') || '(nenhum)');
    console.error('App fields com "build":', appTypeFields.filter(f => f.name.toLowerCase().includes('build')).map(f => f.name).join(', ') || '(nenhum)');
    process.exit(1);
}

const appIdArgName = appByIdField.args.find(a => ['appId', 'id', 'projectId'].includes(a.name)).name;
const hasLimit    = buildsField.args?.some(a => a.name === 'limit');
const hasPlatform = buildsField.args?.some(a => a.name === 'platform');
const hasStatus   = buildsField.args?.some(a => a.name === 'status');
const hasOffset   = buildsField.args?.some(a => a.name === 'offset');

const profileLabel = BUILD_SELECTION === 'version' ? 'qualquer profile' : BUILD_PROFILE;

console.log(`Caminho: app.${appByIdField.name}(${appIdArgName}: ...).${buildsField.name}(...) — buscando build '${profileLabel}' (${rangeLabel}, .apk ou .aab) para ${TARGET_BUNDLE_ID}...`);

const buildsArgs = [
    hasLimit    ? 'limit: $limit'       : null,
    hasPlatform ? 'platform: $platform' : null,
    hasStatus   ? 'status: $status'     : null,
    hasOffset   ? 'offset: $offset'     : null,
].filter(Boolean).join(', ');

const declaredVars = [
    `$${appIdArgName}: String!`,
    hasLimit    ? '$limit: Int!'              : null,
    hasPlatform ? '$platform: AppPlatform'    : null,
    hasStatus   ? '$status: BuildStatus'      : null,
    hasOffset   ? '$offset: Int!'             : null,
].filter(Boolean).join(', ');

const BUILDS_QUERY = `
    query(${declaredVars}) {
        app {
            ${appByIdField.name}(${appIdArgName}: $${appIdArgName}) {
                builds(${buildsArgs}) {
                    id
                    createdAt
                    platform
                    status
                    appIdentifier
                    appVersion
                    appBuildVersion
                    buildProfile
                    artifacts { buildUrl }
                }
            }
        }
    }
`;

async function fetchBuildsPage(limit, offset) {
    const data = await graphqlRequest(BUILDS_QUERY, {
        [appIdArgName]: EXPO_PROJECT_ID,
        ...(hasLimit    ? { limit }                   : {}),
        ...(hasPlatform ? { platform: platformUpper } : {}),
        ...(hasStatus   ? { status: 'FINISHED' }      : {}),
        ...(hasOffset   ? { offset }                  : {}),
    });
    return data?.app?.[appByIdField.name]?.builds ?? [];
}

// No modo version o profile é ignorado: versão + número já identificam um build só no EAS
// (ex.: 513 só existe em development, 515 só em production), e exigir o profile só fazia a
// busca falhar quando o secret apontava para o outro (CI Run #38, 2026-10-23).
const matchesSelection = (b) =>
    b.status === 'FINISHED' &&
    (BUILD_SELECTION === 'version' || b.buildProfile === BUILD_PROFILE) &&
    b.appIdentifier === TARGET_BUNDLE_ID &&
    isInRange(b.createdAt) &&
    matchesVersion(b) &&
    (platformUpper === 'IOS'
        ? b.artifacts?.buildUrl?.endsWith('.ipa')
        : (b.artifacts?.buildUrl?.endsWith('.apk') || b.artifacts?.buildUrl?.endsWith('.aab')));

// latest e date: uma página de 20, como sempre foi. version: a versão pedida pode estar
// semanas atrás no histórico, então pagina (até 10 x 50) e para no 1º match — a lista vem
// do mais novo para o mais antigo.
const appBuilds = [];
if (BUILD_SELECTION !== 'version') {
    appBuilds.push(...await fetchBuildsPage(20, 0));
} else if (!hasOffset) {
    console.log('API não expõe offset — buscando os 200 builds mais recentes de uma vez...');
    appBuilds.push(...await fetchBuildsPage(200, 0));
} else {
    const PAGE_SIZE = 50;
    for (let page = 0; page < 10; page++) {
        const pageBuilds = await fetchBuildsPage(PAGE_SIZE, page * PAGE_SIZE);
        appBuilds.push(...pageBuilds);
        console.log(`  página ${page + 1}: ${pageBuilds.length} build(s) (total ${appBuilds.length})`);
        if (pageBuilds.length < PAGE_SIZE || pageBuilds.some(matchesSelection)) break;
    }
}

// Sort newest first, then filter for the right build type
const build = appBuilds
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .find(matchesSelection);

if (!build) {
    console.error(`Nenhum build '${profileLabel}'/FINISHED com .apk ou .aab encontrado para ${TARGET_BUNDLE_ID} (${rangeLabel}).`);
    if (appBuilds.length) {
        console.error('Builds disponíveis (mais recentes primeiro):');
        [...appBuilds]
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
            .forEach(b => {
                const ext = b.artifacts?.buildUrl?.split('.').pop() ?? '?';
                console.error(`  ${b.createdAt} | ${b.buildProfile} | ${b.appVersion ?? '?'} (${b.appBuildVersion ?? '?'}) | ${b.status} | .${ext} | ${b.id}`);
            });
    }
    process.exit(1);
}

console.log(`Build ID  : ${build.id}`);
console.log(`Versão    : ${build.appVersion ?? '?'} (code ${build.appBuildVersion ?? '?'})`);
console.log(`Criado em : ${new Date(build.createdAt).toLocaleString('pt-BR')}`);
console.log(`Profile   : ${build.buildProfile}`);
console.log(`URL       : ${build.artifacts.buildUrl}`);

writeFileSync(
    path.join(projectRoot, '.build-info.json'),
    JSON.stringify({
        appVersion:      build.appVersion      ?? '?',
        appBuildVersion: build.appBuildVersion ?? '?',
        buildId:         build.id,
        createdAt:       build.createdAt,
        platform:        build.platform,
        buildProfile:    build.buildProfile,
    }, null, 2)
);

const isIpa = build.artifacts.buildUrl.endsWith('.ipa');
const isAab = build.artifacts.buildUrl.endsWith('.aab');
const tmpArtifact = path.join(projectRoot, isIpa ? 'tmp-app.ipa' : (isAab ? 'tmp-app.aab' : 'tmp-app.apk'));

function download(url, dest) {
    return new Promise((resolve, reject) => {
        const get = url.startsWith('https') ? https.get : http.get;
        get(url, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume();
                download(res.headers.location, dest).then(resolve).catch(reject);
                return;
            }
            if (res.statusCode !== 200) {
                reject(new Error(`HTTP ${res.statusCode} ao baixar artefato`));
                return;
            }
            const total = parseInt(res.headers['content-length'] || '0', 10);
            let downloaded = 0;
            const file = createWriteStream(dest);
            res.on('data', chunk => {
                downloaded += chunk.length;
                if (total) {
                    const pct = Math.round(downloaded / total * 100);
                    process.stdout.write(`\rDownload: ${pct}% (${(downloaded / 1024 / 1024).toFixed(1)} MB)`);
                }
            });
            res.pipe(file);
            file.on('finish', () => { file.close(); process.stdout.write('\n'); resolve(); });
            file.on('error', reject);
        }).on('error', reject);
    });
}

function httpsGet(url) {
    return new Promise((resolve, reject) => {
        https.get(url, { headers: { 'User-Agent': 'install-apk-script' } }, (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume();
                httpsGet(res.headers.location).then(resolve).catch(reject);
                return;
            }
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
        }).on('error', reject);
    });
}

console.log(`Fazendo download do ${isIpa ? 'IPA' : isAab ? 'AAB' : 'APK'}...`);
await download(build.artifacts.buildUrl, tmpArtifact);

if (isIpa) {
    const appIpa = path.join(projectRoot, 'app.ipa');
    renameSync(tmpArtifact, appIpa);
    console.log('IPA salvo em: app.ipa');
} else if (!isAab) {
    const appApk = path.join(projectRoot, 'app.apk');
    renameSync(tmpArtifact, appApk);
    if (!noInstall) {
        esperarEmuladorPronto();
        console.log('Instalando no emulador via adb...');
        execSync(`adb install -r "${appApk}"`, { stdio: 'inherit' });
    }
    console.log('APK salvo em: app.apk');
} else {
    // AAB → APK universal via bundletool
    try {
        execSync('java -version', { stdio: 'ignore' });
    } catch {
        console.error('Java não encontrado. Instale o JDK para converter AAB → APK.');
        console.error('Download: https://adoptium.net/');
        unlinkSync(tmpArtifact);
        process.exit(1);
    }

    const bundletoolJar = path.join(projectRoot, 'scripts', 'bundletool.jar');
    if (!existsSync(bundletoolJar)) {
        console.log('bundletool.jar não encontrado em scripts/. Baixando versão mais recente...');
        const resposta = await httpsGet('https://api.github.com/repos/google/bundletool/releases/latest');
        let release = {};
        try { release = JSON.parse(resposta.body); } catch { /* não-JSON: o corpo sai no log abaixo */ }
        const jarAsset = release.assets?.find(a => a.name.endsWith('.jar'));
        if (!jarAsset) {
            console.error('Não foi possível encontrar o bundletool.jar no release do GitHub.');
            // Sem isto o motivo se perdia (CI Run #81, 2026-12-15).
            console.error(`Resposta do GitHub: HTTP ${resposta.status} — ${release.message ?? resposta.body.slice(0, 500)}`);
            console.error(`Limite de consultas: restam ${resposta.headers['x-ratelimit-remaining'] ?? '?'} de ${resposta.headers['x-ratelimit-limit'] ?? '?'}`);
            unlinkSync(tmpArtifact);
            process.exit(1);
        }
        console.log(`Baixando bundletool ${release.tag_name}...`);
        await download(jarAsset.browser_download_url, bundletoolJar);
        console.log('bundletool.jar salvo em scripts/bundletool.jar');
    }

    const dotAndroid = path.join(os.homedir(), '.android');
    const debugKeystore = path.join(dotAndroid, 'debug.keystore');
    if (!existsSync(debugKeystore)) {
        console.log('Debug keystore não encontrado. Gerando automaticamente...');
        if (!existsSync(dotAndroid)) mkdirSync(dotAndroid, { recursive: true });
        execSync(
            `keytool -genkey -v` +
            ` -keystore "${debugKeystore}"` +
            ` -storepass android` +
            ` -alias androiddebugkey` +
            ` -keypass android` +
            ` -keyalg RSA -keysize 2048 -validity 10000` +
            ` -dname "CN=Android Debug,O=Android,C=US"`,
            { stdio: 'inherit' }
        );
        console.log(`Debug keystore gerado em: ${debugKeystore}`);
    }

    const tmpApks  = path.join(projectRoot, 'tmp-app.apks');
    const tmpApksDir = path.join(projectRoot, 'tmp-apks-dir');

    console.log('Convertendo AAB → APK universal com bundletool...');
    execSync(
        `java -jar "${bundletoolJar}" build-apks` +
        ` --bundle="${tmpArtifact}"` +
        ` --output="${tmpApks}"` +
        ` --mode=universal` +
        ` --ks="${debugKeystore}"` +
        ` --ks-pass=pass:android` +
        ` --ks-key-alias=androiddebugkey` +
        ` --key-pass=pass:android` +
        ` --overwrite`,
        { stdio: 'inherit' }
    );

    console.log('Extraindo APK universal...');
    if (existsSync(tmpApksDir)) rmSync(tmpApksDir, { recursive: true, force: true });
    mkdirSync(tmpApksDir);
    // .apks é um ZIP — usar jar (JDK) para extrair, pois Expand-Archive exige extensão .zip
    execSync(`jar xf "${tmpApks}" universal.apk`, { cwd: tmpApksDir, stdio: 'inherit' });

    const universalApk = path.join(tmpApksDir, 'universal.apk');
    if (!existsSync(universalApk)) {
        console.error(`universal.apk não encontrado após extração em: ${tmpApksDir}`);
        process.exit(1);
    }

    const appApk = path.join(projectRoot, 'app.apk');
    renameSync(universalApk, appApk);
    rmSync(tmpApksDir, { recursive: true, force: true });
    if (!noInstall) {
        esperarEmuladorPronto();
        console.log('Instalando no emulador via adb...');
        execSync(`adb install -r "${appApk}"`, { stdio: 'inherit' });
    }
    unlinkSync(tmpArtifact);
    unlinkSync(tmpApks);
    console.log('APK salvo em: app.apk');
}
