import Link from "next/link";
import { ArrowLeft, SearchX } from "lucide-react";
import { SemCortina } from "@/features/campanhas/global/EntradaNaMesa";
import "@/features/vtt/vtt.css";

/**
 * `notFound()` disparado DENTRO da campanha (ex.: capítulo inexistente
 * no Livro). Mesma janela da tela de erro da mesa (`error.tsx`,
 * `.rv-erro-mesa*` em `vtt.css`), com o fio do topo em ciano: não é
 * falha, é endereço vazio.
 *
 * Importa `vtt.css` aqui porque é Server Component: o problema de chunk
 * sem `<link>` que fez o `error.tsx` deixar o import com a página é de
 * boundary cliente. Quando o `notFound()` sai da própria página, a folha
 * dela pode não ter entrado.
 */
export default function CampaignNotFound() {
  return (
    <div className="rv-mesa rv-mesa--erro">
      <SemCortina />
      <section className="rv-erro-mesa rv-erro-mesa--aviso" aria-labelledby="rv-erro-mesa-titulo">
        <header className="rv-erro-mesa__cab">
          <SearchX className="rv-erro-mesa__icone" size={16} strokeWidth={2} aria-hidden />
          <h1 id="rv-erro-mesa-titulo" className="rv-erro-mesa__titulo">Não encontrado</h1>
        </header>
        <div className="rv-erro-mesa__corpo">
          <p className="rv-erro-mesa__texto">
            Este conteúdo não existe nesta campanha ou foi removido.
          </p>
          <div className="rv-erro-mesa__acoes">
            <Link href="/mesas" className="rv-erro-mesa__prim">
              <ArrowLeft size={14} strokeWidth={2.2} aria-hidden />
              Minhas campanhas
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
