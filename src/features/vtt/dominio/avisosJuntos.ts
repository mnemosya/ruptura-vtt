/**
 * Junta avisos seguidos numa leitura só.
 *
 * O banco avisa a cada mudança de token, às vezes duas vezes pela mesma, e
 * cada pessoa da mesa relê por aviso. Aqui eles esperam um instante e viram
 * uma leitura. Nunca há duas em curso: o que chega durante uma leitura pede
 * outra para depois dela, então um banco lento recebe menos pedidos, não
 * mais. Sem React, para ser testada.
 */

/** Silêncio que fecha a rajada. */
export const ESPERA_MS = 150;
/** Mudança sem parar não adia a leitura além disto. */
export const TETO_MS = 500;

export interface AvisosJuntos {
  /** Termina quando acaba uma leitura começada depois deste aviso. */
  avisar(): Promise<void>;
  cancelar(): void;
}

export function juntarAvisos(ler: () => Promise<unknown>, espera = ESPERA_MS, teto = TETO_MS): AvisosJuntos {
  let relogio: ReturnType<typeof setTimeout> | null = null, desde = 0, lendo = false;
  let esperando: (() => void)[] = [];
  const parar = () => { if (relogio !== null) clearTimeout(relogio); relogio = null; };
  const agendar = () => {
    if (lendo || !esperando.length) return;
    const agora = Date.now();
    if (relogio === null) desde = agora;
    parar();
    relogio = setTimeout(() => void rodar(), Math.max(0, Math.min(espera, desde + teto - agora)));
  };
  const rodar = async () => {
    relogio = null;
    lendo = true;
    const atendidos = esperando;
    esperando = [];
    // Falhou: fica o que está na tela, e o próximo aviso tenta de novo.
    try { await ler(); } catch { /* idem */ }
    lendo = false;
    atendidos.forEach((f) => f());
    agendar();
  };
  return {
    avisar: () => new Promise<void>((pronto) => { esperando.push(pronto); agendar(); }),
    cancelar() { parar(); const soltos = esperando; esperando = []; soltos.forEach((f) => f()); },
  };
}
