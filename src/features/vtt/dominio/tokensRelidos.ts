/**
 * Encaixa uma releitura de tokens no que está na tela.
 *
 * Entre pedir e receber, a tela muda: alguém cria, apaga ou move um token
 * aqui. A resposta é de quando foi pedida, então só vale para o que ela
 * podia saber.
 */
interface TokenRelido { id: string; revision: number }

export function encaixarRelidos<T extends TokenRelido>(
  naTela: readonly T[], relidos: readonly T[],
  /** Quem estava na tela quando a leitura foi pedida. */ noPedido: ReadonlySet<string>,
  /** Há escrita deste token em curso nesta janela. */ pendente: (id: string) => boolean,
): { tokens: T[]; removidos: string[] } {
  const agora = new Map(naTela.map((t) => [t.id, t])), lidos = new Set(relidos.map((t) => t.id));
  return {
    tokens: [
      // Estava no pedido e já não está na tela: foi apagado enquanto a leitura vinha.
      ...relidos.filter((t) => agora.has(t.id) || !noPedido.has(t.id)).map((novo) => {
        const atual = agora.get(novo.id);
        // Nunca volta atrás: a revisão só cresce no servidor.
        return atual && (atual.revision > novo.revision || pendente(novo.id)) ? atual : novo;
      }),
      // Entrou na tela depois do pedido: a resposta não tinha como conhecê-lo.
      ...naTela.filter((t) => !lidos.has(t.id) && !noPedido.has(t.id)),
    ],
    // Estava no pedido e não veio: saiu da cena ou foi escondido desta pessoa.
    removidos: [...noPedido].filter((id) => !lidos.has(id)),
  };
}
