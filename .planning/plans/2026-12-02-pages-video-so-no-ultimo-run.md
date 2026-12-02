# 2026-12-02 — GitHub Pages: vídeo só no relatório do run mais recente

Ordem do Marcio (2026-12-02): o relatório publicado agora mantém os vídeos; os relatórios anteriores que continuam
no site ficam **sem vídeo** (servem para ver qual teste passou e qual falhou). **Aprovado e implementado em 2026-12-02** (testado só numa pasta local de teste; NÃO RODADO no CI).

## Problema (medido)

- "pages build and deployment" #63 (2026-12-02 15:17), disparado pelo CI Run #66 (Android 1.24.1/567, iOS 1.24.1/414,
  todos os testes passaram): `build` 8m15s ok, `deploy` **Timeout reached, aborting!** em 10m20s. Anotação:
  `Uploaded artifact size of 5560898693 bytes exceeds the allowed size of 1 GB`.
- Deploys anteriores (anotações da API do GitHub): #61 5,12 GB (deploy 3,8 min, ok), #62 5,41 GB (1,7 min, ok).
- Branch `reports` (API `git/trees/reports?recursive=1`, 2.884 arquivos, sem truncar): só `run-64`, `run-65` e
  `run-66`, sem sobra de run antigo. Total 5.661 MB:

  | Tipo | Arquivos | MB |
  |---|---|---|
  | `.mp4` | 192 | 3.689 |
  | `.png` | 2.118 | 1.957 |
  | resto (js, json, html, txt, csv, ico) | — | ~16 |

  Por run ≈ 1,88 GB (vídeo ≈ 1,23 GB, prints ≈ 0,65 GB). `history/` 0,3–0,4 MB por run.
- O tamanho cresceu de 5,12 → 5,41 → 5,56 GB porque saíram runs com falha (#62, #63: testes param no meio, vídeo
  menor) e entraram runs que passaram inteiros (#65, #66). Não há acúmulo de arquivo.

## Requisito

- `REQUIREMENTS.md`: "Cada device aparece separadamente no relatório Allure"; `PROJECT.md`: "Vídeo da execução
  anexado a cada teste no Allure" e "Relatório Allure publicado no GitHub Pages, a partir da branch `reports`".
- Regra do `CLAUDE.md`: mudança no workflow só vale depois de um run real.
- Não está escrito em `.planning/` que os relatórios anteriores precisam ter vídeo; a decisão de hoje é do Marcio.

## Como funciona hoje (`.github/workflows/mobile_test.yml`, job `publish-report`)

1. `Generate Allure HTML reports per platform` (`:783`): gera `allure-report-android` / `allure-report-ios` COM os
   vídeos (`.mp4` em `data/attachments/`).
2. `Publish reports to reports branch` (`:844`), a cada tentativa do laço (`:902`):
   - `apply_changes` (`:867`): copia o relatório deste run para `run-<N>-<data>/<plataforma>/`;
   - `prune_old_runs` (`:883`): apaga as pastas `run-*` além das `REPORTS_KEEP: 3` (`:720`) mais recentes;
   - `generate-report-index.mjs`; remove arquivos > 95 MB (`:912`);
   - commit órfão + `git push --force origin HEAD:reports` (sem histórico).
3. Os 3 runs publicados ficam com todos os vídeos → ~5,6 GB.

## Como vai funcionar

- **NOVO** — função `strip_old_videos`, chamada logo depois de `prune_old_runs`, no mesmo laço: em toda pasta
  `run-*` que **não** é a `$RUN_DIR` deste run, apaga os `*.mp4` e `*.webm`, com log
  `Removendo N vídeo(s) do relatório anterior: run-XX-...`. Na pasta do run atual nada é tocado.
- Como a branch já é recriada como commit órfão, os vídeos apagados somem também do histórico.
- No relatório anterior, o teste continua com status, passos, prints e logs; o anexo de vídeo aparece na lista,
  mas não abre (arquivo ausente).
- Tamanho esperado com 3 runs: ~1,88 GB (atual, com vídeo) + 2 × ~0,65 GB (anteriores, sem vídeo) ≈ **3,2 GB**
  (hoje 5,6 GB, −43%). Estimativa a partir da medição acima, não medida em run.

**Limite que continua:** 3,2 GB ainda passa de 1 GB, e o vídeo do run atual sozinho já tem ~1,23 GB. O aviso do
GitHub continua, e esta mudança **não garante** que o timeout do deploy não volte; ela reduz o envio em ~43%.

## Arquivos e alterações

| Arquivo | Bloco | Mudança |
|---|---|---|
| `.github/workflows/mobile_test.yml` | step `Publish reports to reports branch`, depois de `prune_old_runs()` (`:895`) | **novo** `strip_old_videos()` |
| `.github/workflows/mobile_test.yml` | laço `while true` (`:906–907`) | chamada `strip_old_videos` depois de `prune_old_runs` |
| `.github/workflows/mobile_test.yml` | comentário do `REPORTS_KEEP` (`:718`) | diz que só o run mais recente mantém vídeo |

Código novo (inserido depois da função `prune_old_runs`):

```bash
          # Só o relatório deste run mantém os vídeos. Nos anteriores, os .mp4/.webm são
          # apagados: o relatório continua com status, passos e prints (Marcio, 2026-12-02).
          # Motivo: com vídeo em todos, o site passou de 5,5 GB e o deploy do Pages
          # estourou o tempo (pages build and deployment #63).
          strip_old_videos() {
            local d n
            for d in $(find . -maxdepth 1 -type d -name 'run-*' -printf '%f\n' | sort -V); do
              [ "$d" = "$RUN_DIR" ] && continue
              n=$(find "$d" -type f \( -name '*.mp4' -o -name '*.webm' \) | wc -l)
              [ "$n" -eq 0 ] && continue
              echo "Removendo $n vídeo(s) do relatório anterior: $d"
              find "$d" -type f \( -name '*.mp4' -o -name '*.webm' \) -delete
            done
          }
```

Laço:

```bash
            apply_changes
            prune_old_runs
            strip_old_videos
            node ../scripts/generate-report-index.mjs .
```

## O que NÃO muda

- `REPORTS_KEEP: 3` (os 3 runs continuam no site).
- Geração do Allure (`:783`), single-file sem vídeo (`:803`) e artifacts do Actions (`allure-results-N` continua
  com todos os vídeos por 30 dias).
- Jobs `run-on-device-farm` / `run-ios-on-device-farm`, `testspec*.yml`, `wdio.conf.ts`, specs e page objects.
- Gravação dos vídeos nos aparelhos e prints dos testes.
- `scripts/generate-report-index.mjs` e o endereço do site.

## Verificação

- Local: `git diff .github/workflows/mobile_test.yml` só com os 3 blocos acima. Não há `tsc` (só YAML/bash).
- Run real no CI (regra do `CLAUDE.md`):
  - log do `publish-report`: `Removendo N vídeo(s) do relatório anterior: run-65-...` e `run-66-...`; nenhuma
    linha para o run novo;
  - anotação do "pages build and deployment": tamanho perto de 3,2 GB (hoje 5,56 GB) e `deploy` concluído;
  - no site: o relatório mais novo abre o vídeo; os dois anteriores abrem com status e prints, sem vídeo.
- O relatório de hoje (#66) só entra no site com a mudança num **novo run do CI**: o "Re-run" do Pages #63 ou do
  `publish-report` do #66 usa o workflow do commit `02a5caa`, sem a mudança.
