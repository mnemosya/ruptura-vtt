/**
 * O giro do olhar: a farpa, o halo e a alça de cada token viram pelo lado
 * mais curto até a direção nova, sem saltar de 60 em 60°.
 *
 * Escreve o `rotate` direto no `<g>`, fora do React, como `useAnimacaoToken`
 * faz com a posição. É uma mola que guarda a velocidade: no arrasto a direção
 * troca várias vezes no meio do giro, e ele continua de onde está.
 */

/** Segundos. Assenta em pouco menos de 0,3 s. */
const RESPOSTA = 0.32;
/** Um quadro perdido atrasa o giro em vez de virar um pulo. */
const PASSO_MAX = 1 / 40;

/** De `de` até a direção `para` (graus), pelo lado mais curto. O resultado pode passar de 360. */
export const peloLadoCurto = (de: number, para: number): number => de + ((((para - de + 180) % 360) + 360) % 360) - 180;

interface Giro { graus: number; vel: number; alvo: number; el: SVGGElement; quadro: number; antes: number }

export interface GirosDoOlhar {
  /** Começa a girar `el`, já em `graus`. Devolve como parar. */
  ligar(id: string, el: SVGGElement, graus: number): () => void;
  /** `jaNoLugar`: sem giro, para quem já segue a mão. */
  apontar(id: string, graus: number, jaNoLugar?: boolean): void;
  /** `id` segue do ângulo em que `outro` está agora, até a direção que já era a dele. */
  assumir(id: string, outro: string): void;
}

const semMovimento = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

export function criarGiros(): GirosDoOlhar {
  const giros = new Map<string, Giro>();
  const escrever = (g: Giro) => g.el.setAttribute("transform", `rotate(${Math.round(g.graus * 100) / 100})`);
  const chegar = (g: Giro) => {
    if (g.quadro) cancelAnimationFrame(g.quadro);
    g.quadro = 0; g.vel = 0; g.graus = g.alvo = ((g.alvo % 360) + 360) % 360;
    escrever(g);
  };
  const girar = (g: Giro) => {
    if (semMovimento()) { chegar(g); return; }
    if (g.quadro) return;
    // O relógio parte do primeiro quadro: o tempo de redesenhar a tela não come o começo do giro.
    g.antes = 0;
    const passo = (agora: number) => {
      const dt = g.antes ? Math.min(PASSO_MAX, Math.max(0, (agora - g.antes) / 1000)) : 1 / 120, w = (2 * Math.PI) / RESPOSTA, e = Math.exp(-w * dt);
      g.antes = agora;
      // Criticamente amortecida: não passa do ponto.
      const y = g.graus - g.alvo, a = g.vel + w * y;
      g.graus = g.alvo + (y + a * dt) * e; g.vel = (g.vel - a * w * dt) * e;
      if (Math.abs(g.graus - g.alvo) < 0.3 && Math.abs(g.vel) < 6) { chegar(g); return; }
      escrever(g);
      g.quadro = requestAnimationFrame(passo);
    };
    g.quadro = requestAnimationFrame(passo);
  };
  return {
    ligar(id, el, graus) {
      const g: Giro = { graus, vel: 0, alvo: graus, el, quadro: 0, antes: 0 };
      giros.set(id, g);
      escrever(g);
      return () => { if (g.quadro) cancelAnimationFrame(g.quadro); g.quadro = 0; if (giros.get(id) === g) giros.delete(id); };
    },
    apontar(id, graus, jaNoLugar = false) {
      const g = giros.get(id);
      if (!g) return;
      if (jaNoLugar) { g.alvo = graus; chegar(g); return; }
      // Mesma direção de antes: não troca de lado no meio do giro.
      if (Math.abs(peloLadoCurto(g.alvo, graus) - g.alvo) < 0.01) return;
      g.alvo = peloLadoCurto(g.graus, graus);
      girar(g);
    },
    assumir(id, outro) {
      const g = giros.get(id), o = giros.get(outro);
      if (!g || !o) return;
      g.graus = o.graus; g.vel = o.vel; g.alvo = peloLadoCurto(o.graus, g.alvo);
      escrever(g);
      if (Math.abs(g.graus - g.alvo) > 0.01) girar(g);
    },
  };
}
