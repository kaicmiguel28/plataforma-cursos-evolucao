/**
 * Roda no NAVEGADOR (painel, relação oficial em PDF): gera o PDF a partir do
 * snapshot congelado com o mesmo código dos testes (src/lib/exportar/pdf.ts).
 * No Worker, uma relação de 300 inscritos levava ~50 ms de CPU (limite do
 * plano gratuito: 10 ms). Empacotado por scripts/build-cliente.mjs.
 */
import { gerarPdf, type DadosRelacaoNavegador } from "../lib/exportar/pdf";
import { gerarNoNavegador } from "./gerar-pdf";

gerarNoNavegador<DadosRelacaoNavegador>(
  "relacao",
  async (dados) => ({ pdf: await gerarPdf(dados.relacao), nomeArquivo: dados.nomeArquivo }),
  "Relação pronta. O download deve começar sozinho; se não começar, use o botão abaixo.",
);
