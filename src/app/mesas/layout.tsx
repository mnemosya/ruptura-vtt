/**
 * Layout compartilhado de TUDO sob /mesas: expõe o slot paralelo
 * `@modal` e segura a cortina de entrada na mesa, que precisa atravessar
 * a navegação de Minhas Campanhas para a campanha sem desmontar
 * (`EntradaNaMesa.tsx`).
 *
 * `/mesas/personagens` e `/mesas/[campaignId]/personagens` continuam
 * cada uma renderizando seu próprio `<GlobalShell>` (nada muda aí);
 * este layout só embrulha `{children}` sem alterar nada visualmente.
 * Ele é o ancestral comum do slot `@modal`, que a rota interceptada `@modal/(...)ficha` usa para abrir
 * o Console do Personagem por CIMA da página atual (Personagens, por
 * exemplo) em vez de navegar para /ficha e substituí-la.
 *
 * `default.tsx` do slot devolve `null` — nas rotas em que ninguém
 * "entrou" no modal (toda navegação normal dentro de /mesas), o slot
 * simplesmente não renderiza nada.
 */

import { ProvedorEntradaNaMesa } from "@/features/campanhas/global/EntradaNaMesa";

export default function MesasLayout({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  return (
    <ProvedorEntradaNaMesa>
      {children}
      {modal}
    </ProvedorEntradaNaMesa>
  );
}
