/**
 * Fila do combate: mostra o comando na hora e o confirma no
 * servidor, um de cada vez. Sem React e sem rede — quem usa entrega o
 * envio pronto (`tests/unit/test-vtt-combate-mesa.ts`).
 *
 * Enquanto há pedido em voo, o que chega pelo tempo real fica guardado:
 * aplicar o mesmo gasto por cima de uma trilha que já o contém faria os
 * PA pularem duas casas por um instante.
 */

import type { EstadoTrilha } from "./modelo";

export interface Guardada { estado: EstadoTrilha | null; revisao: number }
export type Resposta = { ok: true; guardada: Guardada } | { ok: false; erro: string };
interface Item { aplicar: (e: EstadoTrilha) => EstadoTrilha; enviar: () => Promise<Resposta> }

/** Depois de uma confirmação, um eco atrasado com revisão menor é ignorado por este tempo. */
const ECO_MS = 3000;

export function criarFilaDoCombate(saida: {
  mostrar: (g: Guardada) => void; falhou: (erro: string) => void; reler: () => Promise<Guardada | null>; agora?: () => number;
  /** O servidor aceitou uma mudança feita aqui: hora de avisar as outras telas. */
  confirmou?: () => void;
  /** Quanto esperar antes de cada nova leitura, quando a de conferir falha. */
  insistir?: readonly number[];
}) {
  const agora = saida.agora ?? Date.now;
  let guardada: Guardada = { estado: null, revisao: 0 };
  let pendentes: Item[] = [];
  let fila: Promise<void> = Promise.resolve();
  /** Muda quando o combate acaba ou a cena troca: o que estava em voo deixa de valer. */
  let geracao = 0;
  let confirmadoEm = -Infinity;

  const atual = (): EstadoTrilha | null => guardada.estado && pendentes.reduce((e, i) => i.aplicar(e), guardada.estado);
  const mostrar = () => saida.mostrar({ estado: atual(), revisao: guardada.revisao });
  const adotar = (g: Guardada, forcar = false) => {
    const velha = !forcar && !!guardada.estado && !!g.estado && g.revisao < guardada.revisao
      && (pendentes.length > 0 || agora() - confirmadoEm < ECO_MS);
    if (!velha) guardada = g;
  };

  return {
    atual,
    revisao: () => guardada.revisao,
    ocupada: () => pendentes.length > 0 || agora() - confirmadoEm < 1500,
    /** O que veio de fora: leitura da cena, tempo real, outra janela. */
    receber(g: Guardada, outraCena = false) {
      if (!g.estado || outraCena) { geracao++; pendentes = []; guardada = g; mostrar(); return; }
      adotar(g);
      if (pendentes.length === 0) mostrar();
    },
    /** `false` = não havia o que mudar. */
    pedir(aplicar: Item["aplicar"], enviar: Item["enviar"], sempre = false): boolean {
      const antes = atual();
      if (!antes) return false;
      if (!sempre && aplicar(antes) === antes) return false;
      const item: Item = { aplicar, enviar };
      const minha = geracao;
      pendentes = [...pendentes, item];
      mostrar();
      fila = fila.then(async () => {
        if (geracao !== minha) return;
        const r = await enviar().catch((): Resposta => ({ ok: false, erro: "Falha de rede: o combate não mudou." }));
        if (geracao !== minha) return;
        if (r.ok) {
          pendentes = pendentes.filter((i) => i !== item);
          confirmadoEm = agora();
          adotar(r.guardada);
          if (!guardada.estado) { geracao++; pendentes = []; }
          saida.confirmou?.();
        } else {
          const lida = await saida.reler().catch(() => null);
          if (geracao !== minha) return;
          pendentes = pendentes.filter((i) => i !== item);
          if (lida) adotar(lida, true);
          saida.falhou(r.erro);
        }
        mostrar();
      });
      return true;
    },
    avisar: () => saida.confirmou?.(),
    /** O aviso do servidor não chegou: lê de novo, a menos que haja pedido em voo (a resposta dele já traz tudo). */
    async conferir(): Promise<void> {
      if (pendentes.length) return;
      const minha = geracao, antes = guardada;
      let lida = await saida.reler().catch(() => null);
      // A leitura falhou: sem insistir, a tela ficaria fora do combate até a próxima mudança.
      for (const ms of saida.insistir ?? [1500, 4000]) {
        if (lida || geracao !== minha || guardada !== antes || pendentes.length) break;
        await new Promise((pronto) => setTimeout(pronto, ms));
        lida = await saida.reler().catch(() => null);
      }
      if (lida && geracao === minha && guardada === antes && !pendentes.length) { guardada = lida; mostrar(); }
    },
    assentar: () => fila,
  };
}
export type FilaDoCombate = ReturnType<typeof criarFilaDoCombate>;
