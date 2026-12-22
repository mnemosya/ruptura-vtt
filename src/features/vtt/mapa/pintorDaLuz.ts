/**
 * Pinta o escuro da cena num canvas, com a luz recortada por cima.
 *
 * Canvas e não máscara SVG por causa da borda macia: ela é a média de
 * várias vistas, e só o canvas soma transparências. Fora do React: com um
 * token andando, cada quadro mexe só aqui.
 */

import { hexParaPixel, type Hex } from "@/lib/vtt/hex";
import { type Caixa, type P, paraMundo, type Segmento } from "../dominio/visao";
import {
  type CampoDeVisao, criarTrajeto, type LugarDaLuz, pontoDoTrajeto, prepararCampo, type Trajeto, vistasMacias,
} from "../dominio/viagemDaLuz";

export const ESCURO = "#04080c";
/** Quanto do escuro sai de cima do já explorado: o mapa aparece apagado. */
const VEU = 0.38;
/** Porta que abre, parede nova, outra pessoa enxergando: troca curta entre as duas vistas. */
const DURACAO_TROCA = 200;
/** O rastro do que a luz mostrou de passagem fica até o explorado chegar. */
const ESPERA_RASTRO = 700, SAIDA_RASTRO = 400;
/** Mais que isso entre dois quadros é engasgo, em ms. */
const QUADRO_MAX = 34;
/** Lado maior do canvas, em pixels, e o máximo por unidade do mundo. */
const LADO_MAX = 1600, PX_MAX = 40;

export type FonteDeLuz = LugarDaLuz & { id: string };
export interface CenaDeLuz {
  fontes: readonly FonteDeLuz[];
  segmentos: readonly Segmento[];
  opaco: boolean;
  explorado?: ReadonlySet<string>;
  caixa: Caixa;
}
interface Luz { ponto: P; destino: P; trajeto: Trajeto | null; vistas: Float64Array[] | null }
type Folha = { c: HTMLCanvasElement; x: CanvasRenderingContext2D };

export function criarPintorDaLuz(tela: HTMLCanvasElement) {
  const folha = (c = document.createElement("canvas")): Folha => ({ c, x: c.getContext("2d")! });
  const saida = folha(tela), luz = folha(), separada = folha(), antiga = folha(), veu = folha(), veuAntigo = folha(), rastro = folha();
  const luzes = new Map<string, Luz>();
  let cena: CenaDeLuz | null = null;
  let campo: CampoDeVisao | null = null;
  let px = 0, raf = 0, ultimo = 0;
  let troca = -Infinity, trocaVeu = -Infinity, fimDaViagem = -Infinity, temRastro = false;

  const limpar = (f: Folha) => {
    f.x.setTransform(1, 0, 0, 1, 0, 0);
    f.x.globalAlpha = 1;
    f.x.globalCompositeOperation = "source-over";
    f.x.clearRect(0, 0, tela.width, tela.height);
  };
  const copiar = (de: Folha, para: Folha) => { limpar(para); para.x.drawImage(de.c, 0, 0); };
  const colar = (de: Folha, para: Folha, alfa: number, modo: GlobalCompositeOperation = "source-over") => {
    if (alfa <= 0) return;
    para.x.setTransform(1, 0, 0, 1, 0, 0);
    para.x.globalAlpha = alfa;
    para.x.globalCompositeOperation = modo;
    para.x.drawImage(de.c, 0, 0);
    para.x.globalAlpha = 1;
    para.x.globalCompositeOperation = "source-over";
  };
  const noMundo = (f: Folha) => f.x.setTransform(px, 0, 0, px, -cena!.caixa.minX * px, -cena!.caixa.minY * px);

  function iluminar(l: Luz) {
    const vistas = (l.vistas ??= vistasMacias(campo!, cena!.segmentos, l.ponto));
    // Uma luz só soma direto; várias se juntam sem passar do cheio.
    const uma = luzes.size === 1 ? luz : separada;
    if (uma === separada) limpar(uma);
    noMundo(uma);
    uma.x.globalCompositeOperation = "lighter";
    uma.x.fillStyle = "#fff";
    // Uma folga na soma: cada parte arredonda, e onde todas veem tem de dar cheio.
    uma.x.globalAlpha = Math.min(1, 1.05 / vistas.length);
    for (const v of vistas) {
      if (v.length < 6) continue;
      uma.x.beginPath();
      uma.x.moveTo(v[0], v[1]);
      for (let i = 2; i < v.length; i += 2) uma.x.lineTo(v[i], v[i + 1]);
      uma.x.fill();
    }
    uma.x.globalAlpha = 1;
    uma.x.globalCompositeOperation = "source-over";
    if (uma === separada) colar(uma, luz, 1);
  }

  function pintarVeu() {
    limpar(veu);
    if (!cena!.opaco || !cena!.explorado?.size) return;
    noMundo(veu);
    veu.x.fillStyle = "#fff";
    veu.x.beginPath();
    // Um pouco maior que a célula, para não abrir fresta entre vizinhas.
    for (const k of cena!.explorado) {
      const [q, r] = k.split(",").map(Number), c = hexParaPixel({ q, r } as Hex, 1);
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 180) * (60 * i - 30), x = c.x + 1.025 * Math.cos(a), y = c.y + 1.025 * Math.sin(a);
        if (i) veu.x.lineTo(x, y); else veu.x.moveTo(x, y);
      }
      veu.x.closePath();
    }
    veu.x.fill();
  }

  function quadro(agora: number) {
    raf = 0;
    if (!cena || !campo) return;
    let vivo = false, viajando = false;
    // Um engasgo da mesa atrasa a luz; nunca vira um salto dela.
    const engasgo = ultimo ? Math.max(0, agora - ultimo - QUADRO_MAX) : 0;
    ultimo = agora;
    limpar(luz);
    for (const l of luzes.values()) {
      if (l.trajeto) {
        if (!l.trajeto.andando) l.trajeto.inicio += engasgo;
        const { ponto, chegou } = pontoDoTrajeto(l.trajeto, agora);
        l.ponto = ponto;
        l.vistas = null;
        if (chegou) l.trajeto = null; else viajando = true;
        fimDaViagem = agora;
      }
      iluminar(l);
    }
    const f = Math.min(1, (agora - troca) / DURACAO_TROCA);
    if (f < 1) {
      // Média das duas: o que ambas mostram fica aceso o tempo todo.
      copiar(luz, separada);
      limpar(luz);
      colar(separada, luz, Math.max(0, f));
      colar(antiga, luz, 1 - Math.max(0, f), "lighter");
      vivo = true;
    }

    const x = saida.x;
    limpar(saida);
    x.globalAlpha = cena.opaco ? 1 : 0.5;
    x.fillStyle = ESCURO;
    x.fillRect(0, 0, tela.width, tela.height);
    x.globalAlpha = 1;
    if (cena.opaco) {
      if (viajando) { colar(luz, rastro, 1); temRastro = true; }
      const fv = Math.max(0, Math.min(1, (agora - trocaVeu) / DURACAO_TROCA));
      const fr = temRastro ? 1 - Math.max(0, Math.min(1, (agora - fimDaViagem - ESPERA_RASTRO) / SAIDA_RASTRO)) : 0;
      limpar(separada);
      colar(veu, separada, fv);
      colar(veuAntigo, separada, 1 - fv, "lighter");
      colar(rastro, separada, fr);
      if (temRastro && fr <= 0) { limpar(rastro); temRastro = false; }
      if (fv < 1 || temRastro) vivo = true;
      colar(separada, saida, VEU, "destination-out");
    }
    colar(luz, saida, 1, "destination-out");
    if (vivo || viajando) pedir(); else ultimo = 0;
  }
  const pedir = () => {
    if (raf) return;
    if (!ultimo) ultimo = performance.now();
    raf = requestAnimationFrame(quadro);
  };

  function receber(nova: CenaDeLuz) {
    const antes = cena, agora = performance.now();
    cena = nova;
    const c = nova.caixa, a = antes?.caixa;
    const outraCaixa = !a || a.minX !== c.minX || a.minY !== c.minY || a.maxX !== c.maxX || a.maxY !== c.maxY;
    if (outraCaixa) {
      const larg = c.maxX - c.minX, alt = c.maxY - c.minY;
      px = Math.min(PX_MAX, LADO_MAX / Math.max(larg, alt));
      for (const f of [saida, luz, separada, antiga, veu, veuAntigo, rastro]) { f.c.width = Math.ceil(larg * px); f.c.height = Math.ceil(alt * px); }
      temRastro = false;
    }
    const outrasParedes = outraCaixa || antes?.segmentos !== nova.segmentos;
    if (outrasParedes) campo = prepararCampo(nova.segmentos, c);

    // O que muda sem ninguém andar passa de uma vista à outra; o que anda, viaja.
    let trocou = outrasParedes;
    const ids = new Set(nova.fontes.map((f) => f.id));
    for (const id of [...luzes.keys()]) if (!ids.has(id)) { luzes.delete(id); trocou = true; }
    const calmo = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    let mexeu = trocou;
    for (const f of nova.fontes) {
      const destino = paraMundo(f), l = luzes.get(f.id);
      if (!l) { luzes.set(f.id, { ponto: destino, destino, trajeto: null, vistas: null }); trocou = mexeu = true; continue; }
      if (outrasParedes) l.vistas = null;
      const falta = Math.hypot(destino.x - l.destino.x, destino.y - l.destino.y);
      if (falta < 1e-9) continue;
      l.destino = destino;
      l.vistas = null;
      mexeu = true;
      if (f.viagem && !calmo) {
        l.trajeto = criarTrajeto(l.ponto, destino, f.viagem, f.viagem.rota.map(paraMundo), nova.segmentos, agora);
      } else if (l.trajeto && falta < 1.5 && !calmo) {
        // Só um acerto do ponto final, com a luz ainda a caminho.
        l.trajeto = { ...l.trajeto, fio: [...l.trajeto.fio.slice(0, -1), destino] };
      } else {
        l.trajeto = null;
        l.ponto = destino;
        trocou = true;
      }
    }
    // Abrir o mapa não é uma troca: a primeira vista já aparece inteira.
    if (trocou && antes && !outraCaixa) { copiar(luz, antiga); troca = agora; }

    if (outraCaixa || antes?.explorado !== nova.explorado || antes?.opaco !== nova.opaco) {
      if (antes && !outraCaixa) { copiar(veu, veuAntigo); trocaVeu = agora; }
      // Esquecer o explorado apaga também o rastro.
      if (!nova.explorado?.size && temRastro) { limpar(rastro); temRastro = false; }
      pintarVeu();
      mexeu = true;
    }
    if (!antes) quadro(agora); else if (mexeu) pedir();
  }

  return { receber, parar: () => { cancelAnimationFrame(raf); raf = 0; } };
}
