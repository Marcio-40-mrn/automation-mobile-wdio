#!/usr/bin/env bash
# Confere se TODOS os aparelhos agendados trouxeram resultado para o relatório (Marcio, 2026-12-17).
#
# Por que existe: no CI #85 (2026-12-16) o iPhone 15 e o iPhone 15 Pro Max ficaram na fila da AWS e
# terminaram 129 e 151 min depois do agendamento; a espera do workflow é de 120 min, então os resultados
# deles não foram baixados e o relatório saiu só com 3 iPhones, sem aviso nenhum.
#
# Entrada: um TSV gerado pelo passo de download, uma linha por aparelho:
#   <nome do aparelho> \t <status do job na AWS> \t <arquivo baixado ou vazio>
# Saída:
#   - "::warning::" no log (anotação amarela no topo da execução no GitHub);
#   - lista no resumo do job ($GITHUB_STEP_SUMMARY);
#   - <allure-results>/aparelhos-fora.txt (um aparelho e o motivo por linha), lido pelo publish-report
#     para mostrar a falta no índice do GitHub Pages e no Allure.
# Não falha o job: a regra do resumo (Marcio, 2026-11-16) é falhar só quando nenhum teste rodou.
#
# Uso: bash scripts/conferir-relatorio.sh <Android|iOS> <aparelhos.tsv> <allure-results>
set -u
PLAT="$1"; TSV="$2"; RES="$3"
mkdir -p "$RES"
FORA="$RES/aparelhos-fora.txt"
rm -f "$FORA"

TOTAL=0
while IFS=$'\t' read -r NOME ST ARQ; do
  [ -z "${NOME:-}" ] && continue
  TOTAL=$((TOTAL+1))
  MOTIVO=""
  if [ "$ST" = "SEM_JOB" ]; then
    MOTIVO="a AWS não criou o aparelho no run"
  elif [ "$ST" != "COMPLETED" ]; then
    MOTIVO="não terminou dentro da espera do workflow (status na AWS: $ST)"
  elif [ -z "${ARQ:-}" ] || [ ! -s "$ARQ" ]; then
    MOTIVO="terminou sem arquivo de resultados na AWS"
  elif ! unzip -l "$ARQ" >/dev/null 2>&1; then
    MOTIVO="arquivo de resultados vazio ou incompleto (download cortado?)"
  elif ! unzip -l "$ARQ" 2>/dev/null | grep -q -- '-result\.json'; then
    MOTIVO="arquivo de resultados sem nenhum teste"
  fi
  [ -n "$MOTIVO" ] && printf '%s — %s\n' "$NOME" "$MOTIVO" >> "$FORA"
done < "$TSV"

if [ ! -s "$FORA" ]; then
  echo "Relatório $PLAT: $TOTAL de $TOTAL aparelhos com resultado."
  exit 0
fi

N=$(wc -l < "$FORA" | tr -d ' ')
LISTA=$(paste -sd ';' "$FORA" | sed 's/;/; /g')
echo "::warning::$PLAT: $N de $TOTAL aparelhos fora do relatório: $LISTA"
{
  echo "### ⚠ $PLAT — $N de $TOTAL aparelhos fora do relatório"
  sed 's/^/- /' "$FORA"
  echo ""
  echo "Os testes desses aparelhos podem ter rodado na AWS; o resultado só não entrou no relatório."
} >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
cat "$FORA"
