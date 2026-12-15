/**
 * O esqueleto que o `loading.tsx` RAIZ dava a esta rota de graça, agora
 * declarado aqui.
 *
 * O da raiz foi removido: um Suspense na raiz envolve o app inteiro, e
 * resposta em streaming não consegue mais mudar o status HTTP — o
 * `<head>` já saiu com 200 quando a página decide chamar `notFound()`.
 * Com ele no lugar, TODA rota que chama `notFound()` respondia 200 com
 * o corpo do 404: certo para quem lê, errado para buscador, monitor,
 * cache e qualquer cliente que confia no status.
 *
 * A troca é essa: o fallback deixa de ser automático e passa a ser
 * escolhido por segmento — só onde não atrapalha o status.
 *
 * Não é `SectionLoading`: aquele centraliza o painel na viewport, e a
 * página real nasce colada ao topo (`.rv-perfil-pagina`, caixa de 580).
 * O painel saía do meio da tela e a caixa surgia lá em cima — tudo
 * trocava de lugar no fim do carregamento. Aqui o fallback monta a MESMA
 * casca (página, caixa, cabeçalho e hexágono no tamanho real) e o
 * `BootPanel` ocupa a área do nome; quando o perfil chega, só o miolo
 * do cabeçalho troca e a lista cresce para baixo, sem mover nada acima.
 */
import { BootPanel } from "@/components/layout/boundaries/BootPanel";
import { oxanium } from "@/styles/oxanium";
import { teko } from "@/styles/teko";
import "@/features/perfil/perfil.css";

export default function PerfilLoading() {
  return (
    // `mo-scope` só para os tokens `--mo-*` do BootPanel resolverem.
    <div className={`rv-perfil-pagina mo-scope ${teko.variable} ${oxanium.variable}`} aria-busy="true">
      <div className="rv-perfil" data-testid="perfil-loading">
        <header className="rv-perfil-cab">
          {/* Hexágono vazio no tamanho do retrato: o lugar dele já é o final. */}
          <span className="rv-avatar-wrap" aria-hidden="true">
            <span className="rv-perfil-face rv-perfil-face--reserva" />
          </span>
          <div className="rv-perfil-ident rv-perfil-ident--carregando">
            {/* Reserva com as mesmas classes do nome e da presença, para a
                altura acompanhar cada media query do perfil sem número
                copiado. Invisível porque é só régua, não conteúdo. */}
            <div className="rv-perfil-ident-regua" aria-hidden="true">
              <div className="rv-perfil-nome">&nbsp;</div>
              <span className="rv-perfil-presenca"><span className="rv-perfil-presenca-dot" />&nbsp;</span>
            </div>
            {/* "Carregando…" e não "Carregando perfil…": na coluna do nome a
                320px de tela sobram 110px de rótulo, e o texto longo era
                cortado pelo chanfro. O hexágono já diz que é um perfil. */}
            <BootPanel label="Carregando…" />
          </div>
        </header>
      </div>
    </div>
  );
}
