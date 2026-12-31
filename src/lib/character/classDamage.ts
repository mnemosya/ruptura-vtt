import { classResource, progression, readClassPlay } from "./classManagement";
import type { Character } from "./types";
import { aplicarVanguarda, estadoVanguarda, type VanguardaAcao } from "./vanguardaTela";

export function reduzirPerdaPvDaClasse(personagem: Character, perda: number, declarada: unknown, escopo?: { cena: number; rodada: number }) {
  const progressao = progression(personagem);
  const estado = readClassPlay(escopo ? { ...personagem, current_scene: escopo.cena, current_round: escopo.rodada } : personagem);
  const vanguarda = estadoVanguarda(estado);
  const centro = progressao?.subclasse_id === "colosso" && vanguarda.centro === estado.round;
  const absorver = centro || declarada === "absorver_impacto";
  const negar = declarada === "negar_a_dor";
  const nome = absorver ? "Absorver Impacto" : "Negar a Dor";
  const id = absorver ? "absorver_impacto" : "negar_a_dor";
  const semEfeito = { personagem, perda, efeito: null };
  if (!absorver && !negar) return semEfeito;
  if (progressao?.classe_id !== "vanguarda" || perda <= 0) return semEfeito;
  if ((absorver && !centro && estado.uses["round:absorver"]) || (negar && estado.uses["scene:negar"])) return semEfeito;

  const corpo = personagem.atributos.corpo;
  const novaPerda = absorver ? Math.max(0, perda - Math.max(0, corpo)) : Math.ceil(perda / 2);
  if (novaPerda === perda) return semEfeito;
  const antes = estado.resource;
  const comando: VanguardaAcao = { op: absorver ? "absorver" : "negar" };
  const erro = aplicarVanguarda(estado, comando, {
    max: classResource(personagem).max, rank: progressao.ranking, sub: progressao.subclasse_id, corpo,
  });
  if (erro) return semEfeito;

  delete estado.undo;
  delete estado.pilha;
  const classes = personagem.metadados?.classe_v12 as Record<string, unknown> | undefined;
  return {
    personagem: {
      ...personagem,
      metadados: {
        ...personagem.metadados, schema_version: personagem.metadados?.schema_version ?? 1,
        classe_v12: { ...classes, vanguarda: estado },
      },
    },
    perda: novaPerda,
    efeito: { id, nome, autor: personagem.nome, detalhe: `−${perda - novaPerda} PV de perda · ${antes - estado.resource === 1 ? "1 Ímpeto gasto" : `${antes - estado.resource} Ímpetos gastos`}` },
  };
}
