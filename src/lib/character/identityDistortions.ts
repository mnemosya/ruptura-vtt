/** Lista e faixas do capítulo 19, Integridade, da v1.2. */
export const DISTORCOES_IDENTIDADE = [
  { id: "desconexao_emocional", nome: "Desconexão emocional", efeito: "Você reage de forma fria a situações que antes te abalariam. Alguém morre ao seu lado, e tudo que sente é tédio ou curiosidade." },
  { id: "ritualismo", nome: "Ritualismo", efeito: "Você só consegue se sentir inteiro ao repetir gestos ou rotinas: ajeitar armas, conferir bolsas, recitar palavras. Sem isso, entra em pânico." },
  { id: "euforia_estranha", nome: "Euforia estranha", efeito: "Em momentos de perigo ou dor, você ri, sente prazer ou age como se fosse uma vitória pessoal." },
  { id: "apegos_estranhos", nome: "Apegos estranhos", efeito: "Você cria vínculo profundo com um objeto, lugar ou efeito arcano, tratando-o como se fosse mais importante que pessoas." },
  { id: "vozes_da_memoria", nome: "Vozes da memória", efeito: "Você escuta ecos de pessoas que não estão lá. Às vezes memórias, às vezes frases que ninguém disse." },
  { id: "dissociacao", nome: "Dissociação", efeito: "Você age no automático: termina uma conversa ou caminhada e não lembra do que disse, nem por onde passou." },
  { id: "desrealizacao", nome: "Desrealização", efeito: "Pessoas próximas parecem irreais, como figurantes. Você fala com elas, mas não acredita que existam de verdade." },
  { id: "raiva_sem_direcao", nome: "Raiva sem direção", efeito: "Explode em hostilidade contra aliados, estranhos ou até contra si, sem motivo aparente." },
  { id: "compulsao_de_poder", nome: "Compulsão de poder", efeito: "Mesmo sem necessidade, você força Sobrecarga ou canaliza magia, como se provar que ainda consegue fosse vital." },
  { id: "presenca_dupla", nome: "Presença dupla", efeito: "Você sente como se houvesse alguém dentro de você, disputando espaço, como uma “outra versão” que reage ao mundo." },
] as const;

export function quantidadeDistorcoesIdentidade(integridade: number): number {
  if (integridade >= 7) return 0;
  if (integridade >= 5) return 1;
  if (integridade >= 3) return 2;
  return 3;
}

export function distorcaoConhecida(id: string): boolean {
  return DISTORCOES_IDENTIDADE.some((distorcao) => distorcao.id === id);
}
