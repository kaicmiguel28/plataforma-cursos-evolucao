/**
 * Peça comum das páginas que geram PDF no navegador (certificado e relação):
 * lê o bloco JSON `#dados-{prefixo}`, gera o PDF, liga o botão
 * `#baixar-{prefixo}` ao arquivo e inicia o download. Mensagens em
 * `#estado-{prefixo}` (andamento) e `#erro-{prefixo}` (falha).
 */
export function gerarNoNavegador<T>(
  prefixo: string,
  gerar: (dados: T) => Promise<{ pdf: Uint8Array; nomeArquivo: string }>,
  mensagemPronto: string,
): void {
  const iniciar = async () => {
    const bloco = document.getElementById(`dados-${prefixo}`);
    const estado = document.getElementById(`estado-${prefixo}`);
    const botao = document.getElementById(`baixar-${prefixo}`) as HTMLAnchorElement | null;
    const erro = document.getElementById(`erro-${prefixo}`);
    if (!bloco || !estado || !botao || !erro) return;

    try {
      const { pdf, nomeArquivo } = await gerar(JSON.parse(bloco.textContent ?? "{}") as T);
      botao.href = URL.createObjectURL(new Blob([pdf as Uint8Array<ArrayBuffer>], { type: "application/pdf" }));
      botao.download = nomeArquivo;
      botao.hidden = false;
      estado.textContent = mensagemPronto;
      botao.click();
    } catch (e) {
      console.error(e);
      estado.hidden = true;
      erro.hidden = false;
    }
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => void iniciar());
  else void iniciar();
}
