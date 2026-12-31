/**
 * O CANAL DOS AVISOS: qualquer parte da mesa chama `avisar()` e a frase
 * sai na pilha do topo (`AvisosNoTopo`), por cima de tudo. É para o que
 * a mesa RECUSA ou não consegue fazer; falha de LEITURA continua no
 * lugar do conteúdo que não veio, com o seu "Tentar de novo".
 */
import type { TomDoAviso } from "./Aviso";

export interface AvisoSolto { id: number; tom: TomDoAviso; mensagem: string }

const DURACAO_MS = 6000;
const MAXIMO = 3;
let lista: AvisoSolto[] = [];
let proximo = 1;
const ouvintes = new Set<() => void>();
const prazos = new Map<number, ReturnType<typeof setTimeout>>();

function publicar(nova: AvisoSolto[]) { lista = nova; ouvintes.forEach((o) => o()); }

export function fecharAviso(id: number) {
  clearTimeout(prazos.get(id)); prazos.delete(id);
  publicar(lista.filter((a) => a.id !== id));
}

/** Mostra a frase no topo. A mesma frase repetida não empilha: renova o prazo. */
export function avisar(mensagem: string, tom: TomDoAviso = "erro") {
  const igual = lista.find((a) => a.mensagem === mensagem && a.tom === tom);
  const id = igual?.id ?? proximo++;
  if (!igual) {
    const nova = [...lista, { id, tom, mensagem }];
    nova.slice(0, -MAXIMO).forEach((a) => { clearTimeout(prazos.get(a.id)); prazos.delete(a.id); });
    publicar(nova.slice(-MAXIMO));
  }
  clearTimeout(prazos.get(id));
  prazos.set(id, setTimeout(() => fecharAviso(id), DURACAO_MS));
}

export function ouvirAvisos(ouvinte: () => void) { ouvintes.add(ouvinte); return () => { ouvintes.delete(ouvinte); }; }
export const avisosSoltos = () => lista;
const VAZIA: AvisoSolto[] = [];
export const avisosSoltosNoServidor = () => VAZIA;
