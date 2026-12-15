/**
 * Lógica pura de classificação/filtro da página Personagens do
 * narrador (Fase 4, aditivo §9.1) — extraída para fora do componente
 * React só para poder ser testada diretamente (tests/validators/validate-
 * personagens-fase4.mjs) sem reimplementar a regra em duplicata.
 *
 * Classificação (decisão de implementação registrada no checkpoint da
 * Fase 4, refinada na Fase 6 — não é autorização, só apresentação):
 *   - "Jogadores": tem ao menos um controlador com participação ATIVA
 *     na campanha E função Jogador — `controllerCount` recebido aqui já
 *     vem filtrado assim pelo chamador (ver
 *     `PersonagensNarradorClient.activeJogadorControllerCount`), nunca
 *     a contagem bruta de `character_controllers` (que poderia incluir
 *     uma linha redundante do narrador ou controle residual de
 *     participante removido).
 *   - "PNs": `payload.metadados.tipo_personagem === "pn"` (campo
 *     aditivo, sem migration).
 *   - "Sem jogador": nenhum controlador ativo E não marcado como PN.
 *   - "Arquivados": `archived_at` preenchido — exclui dos demais
 *     filtros (aparece só aqui).
 */
import type { CharacterRecord } from "./types";

export type PersonagemFiltro = "todos" | "jogadores" | "sem_jogador" | "pns" | "arquivados";

export function isPersonagemPn(c: CharacterRecord): boolean {
  return c.payload?.metadados?.tipo_personagem === "pn";
}

export function personagemMatchesFiltro(c: CharacterRecord, filtro: PersonagemFiltro, controllerCount: number): boolean {
  const arquivado = !!c.archived_at;
  switch (filtro) {
    case "arquivados":
      return arquivado;
    case "todos":
      return !arquivado;
    case "jogadores":
      return !arquivado && controllerCount > 0;
    case "sem_jogador":
      return !arquivado && controllerCount === 0 && !isPersonagemPn(c);
    case "pns":
      return !arquivado && isPersonagemPn(c);
    default:
      return true;
  }
}
