"use client";

/**
 * Boundary de erro DA MESA — que é a campanha inteira.
 *
 * Ele nasceu um nível abaixo, quando a mesa era uma das oito rotas da
 * campanha: sem ele, a falha subia pro boundary da campanha e o que
 * aparecia por baixo era a casca antiga. As outras sete rotas não
 * existem mais, então ele subiu e restou um só: a campanha tem uma tela.
 *
 * Fala a língua das janelas da mesa (linha F, `_tema/janelas-f.css`):
 * uma janela centrada sobre o fundo da mesa, título em caixa alta, ação
 * principal cheia no acento e a secundária quieta. As regras moram em
 * `vtt.css` (`.rv-erro-mesa*`), autocontidas — a folha da linha F é
 * importada pelo `VttClient`, que pode nem ter carregado quando isto
 * aparece.
 *
 * Erro de CHUNK (o dev recompilou com a aba aberta, ou saiu versão nova)
 * não se resolve com `reset()`: o módulo que falta continua faltando.
 * Nesse caso a ação principal recarrega a página.
 *
 * NÃO importa `vtt.css` daqui. Quem importa é a `page.tsx` do segmento:
 * um boundary é um cliente que quase nunca monta, e o chunk de CSS
 * pendurado nele fica sem `<link>` no documento — o dev derrubava a
 * mesa inteira com "No link element found for chunk".
 */

import { useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, RotateCw, TriangleAlert } from "lucide-react";
import { SemCortina } from "@/features/campanhas/global/EntradaNaMesa";
import { logError } from "@/lib/logger";
import { eErroDeChunk } from "@/components/layout/boundaries/erroDeChunk";

export default function VttError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    logError("mesas.vtt", error);
  }, [error]);

  const deChunk = eErroDeChunk(error);
  const tentar = deChunk ? () => window.location.reload() : reset;

  return (
    <div className="rv-mesa rv-mesa--erro" role="alert">
      <SemCortina />
      <section className="rv-erro-mesa" aria-labelledby="rv-erro-mesa-titulo">
        <header className="rv-erro-mesa__cab">
          <TriangleAlert className="rv-erro-mesa__icone" size={16} strokeWidth={2} aria-hidden />
          <h1 id="rv-erro-mesa-titulo" className="rv-erro-mesa__titulo">A mesa não carregou</h1>
        </header>
        <div className="rv-erro-mesa__corpo">
          <p className="rv-erro-mesa__texto">
            {deChunk
              ? "O app foi atualizado enquanto a mesa estava aberta. Recarregue para continuar."
              : "Mapa, cenas e tokens continuam salvos."}
          </p>
          <div className="rv-erro-mesa__acoes">
            <Link href="/mesas" className="botao botao--neutro botao--ghost">
              <ArrowLeft size={14} strokeWidth={2} aria-hidden />
              Minhas campanhas
            </Link>
            <button type="button" className="botao botao--solid" onClick={tentar}>
              <RotateCw size={14} strokeWidth={2.2} aria-hidden />
              {deChunk ? "Recarregar" : "Tentar de novo"}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
