/**
 * Por quanto tempo um endereço JÁ ENTREGUE continua sendo o da imagem.
 * Cada assinatura nova é um endereço diferente, e trocá-lo faz o
 * navegador baixar o arquivo outra vez — com a troca a cada renovação,
 * um mapa de 10 MB era baixado de novo a cada 4 min por pessoa. O
 * endereço antigo serve mesmo vencido: a imagem já carregada não é
 * pedida de novo, e uma que monte depois sai do cache do navegador (o
 * Storage manda `max-age=3600`). 45 min fica dentro dessa hora.
 */
const VIDA_DO_ENDERECO_MS = 45 * 60 * 1000;

/**
 * Junta as assinaturas novas ao que já estava em uso: id que continua
 * assinável mantém o endereço que tinha (até `VIDA_DO_ENDERECO_MS`), id
 * que deixou de vir SOME, id novo entra. Devolve o próprio `atual`
 * quando nada muda, para a renovação não redesenhar a mesa.
 */
export function manterEnderecos(
  atual: Record<string, string>,
  novas: Record<string, string>,
  nascidos: Map<string, number>,
  agora: number,
): Record<string, string> {
  const saida: Record<string, string> = {};
  let mudou = false;
  for (const [id, nova] of Object.entries(novas)) {
    const antiga = atual[id];
    // Endereço que chegou sem passar por aqui (veio com a cena): a idade conta a partir de agora.
    if (antiga && !nascidos.has(id)) nascidos.set(id, agora);
    if (antiga && agora - nascidos.get(id)! < VIDA_DO_ENDERECO_MS) { saida[id] = antiga; continue; }
    saida[id] = nova;
    nascidos.set(id, agora);
    if (antiga !== nova) mudou = true;
  }
  for (const id of Object.keys(atual)) {
    if (!(id in novas)) { nascidos.delete(id); mudou = true; }
  }
  return mudou ? saida : atual;
}
