import allure from '@wdio/allure-reporter';

// Preço mínimo de qualquer produto nos testes de COMPRA (02-compra-pix, 03-compra-cartao e
// 07-carteira-digital): abaixo disso o teste falha (Marcio, 2026-12-03, depois de um problema com
// preço alterado errado no app). O preço conferido é o que o `ProdutoPage.lerPrecoDoProduto` lê na
// PDP: o promocional quando há promoção, ou seja, o que o cliente paga.
export const PRECO_MINIMO = 29.90;

export function validarPrecoMinimo(preco: number, produto: string): void {
    allure.addArgument(`Preço ${produto}`, String(preco));
    if (!(preco >= PRECO_MINIMO)) {
        throw new Error(
            `Preço abaixo do mínimo: ${produto} R$ ${preco.toFixed(2)} (mínimo R$ ${PRECO_MINIMO.toFixed(2)}).`
        );
    }
    console.log(`✅ Preço mínimo: ${produto} R$ ${preco.toFixed(2)} ≥ R$ ${PRECO_MINIMO.toFixed(2)}`);
}
