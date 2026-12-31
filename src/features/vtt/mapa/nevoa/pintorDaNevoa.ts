/**
 * Pinta a fumaça e a névoa das áreas, por baixo dos tokens e por cima do
 * mapa e dos objetos. Fora do React: cada quadro mexe só aqui. Tudo fica
 * preso ao chão e parado nas paredes.
 */

import { criarPlaca, type Placa, type Programa, type Valor } from "../clima/placa";
import type { CameraDaTela } from "../clima/useTelaNoMapa";
import { criarVistaQueFecha, folha, tracar, type VistaNoNevoeiro } from "../clima/vistaQueFecha";
import { BANCO, CABECA_NEVOA, FUMACA, JUNTA_NEVOA, MAX_VAOS, TUDO } from "./glslNevoa";
import { BANCOS_A_CADA, mexer, montarBancos, type BancoDeRolos, type DesenhoDaFumaca } from "./rolos";

type P = { x: number; y: number };
type Caixa = { minX: number; minY: number; maxX: number; maxY: number };

interface Comum {
  id: string;
  /** Muda quando a forma ou as paredes em volta mudam. */
  chave: string;
  numero: number;
  /** O narrador vê mais apagado o que escondeu dos jogadores. */
  escondida: boolean;
}
export interface FumacaPintada extends Comum { tipo: "fumaca"; desenho: DesenhoDaFumaca }
export interface NevoaPintada extends Comum {
  tipo: "nevoa";
  /** A forma um pouco menor, para a borda macia caber nela; `null`: a cena inteira. */
  forma: readonly (readonly P[])[] | null;
  /** Até onde pode ir: na cena inteira, buracos onde está coberto. */
  corte: readonly (readonly P[])[];
  /** Quanto sobra da névoa onde a vista alcança; `null`: o próprio dela. */
  resto: number | null;
}
export type Pintada = FumacaPintada | NevoaPintada;
export interface CenaDaNevoa {
  caixa: Caixa;
  itens: readonly Pintada[];
  vista: VistaNoNevoeiro | null;
  /** Quem está na fumaça: em volta dele fica limpo. */
  vaos: readonly (P & { id: string; raio: number })[];
  /** Mesa vista por jogador: a névoa aparece inteira, não de apoio. */
  jogador: boolean;
}

/** Escala em que foi desenhada: 1,06 px de prancheta por unidade do mapa. */
const ESCALA = 1.06;
/** Rolo custa caro por pixel: acima disso a fumaça fica um pouco menos nítida. */
const PIXELS_MAX = 2.1e6;
const BORDA_DA_VISTA = 41;

const cor = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const tons = (ts: readonly (readonly [string, number])[]) => new Float32Array(ts.flatMap(([h, o]) => [...cor(h), o]));
const COR_FUMACA = tons([["#22364a", 0.6], ["#3d6074", 0.7], ["#8db0b9", 0.8], ["#d3e4df", 0.88]]);
const COR_NEVOA = tons([["#53666f", 0.74], ["#7d9199", 0.82], ["#b9c8c8", 0.9], ["#f3f7f0", 0.97]]), COR_VEU = cor("#74878e");
const VEU = 0.66;

/** Transparência e o que sobra onde a vista alcança. */
interface Figura { op: number; resto: number }
const FIGURA_NEVOA: Figura = { op: 0.46, resto: 0.08 };

type Alvo = ReturnType<Placa["alvo"]>;
/** Uma máscara e onde ela cai no mapa. */
interface Mascara { t: WebGLTexture; caixa: Caixa; e: number }
interface Viva {
  item: Pintada; vai: boolean; on: number; pronta: string;
  forma: Mascara | null; corte: Mascara | null;
  p: Figura; bancos: Alvo | null; onde: number[]; feitoEm: number; sujo: boolean;
}
interface Vao { id: string; x: number; y: number; rx: number; ry: number; r: number; alvo: number }

const mistura = (a: number, b: number) => ((a % b) + b) % b;

export function criarPintorDaNevoa(tela: HTMLCanvasElement) {
  const calmo = window.matchMedia("(prefers-reduced-motion: reduce)"), papel = folha(), vistaPintada = criarVistaQueFecha();
  const vivas = new Map<string, Viva>();
  let cena: CenaDaNevoa | null = null, camera: CameraDaTela | null = null, placa: Placa | null = null, gl: WebGL2RenderingContext | null = null;
  let pecas: { fumaca: Programa; banco: Programa; junta: Programa; vista: WebGLTexture } | null = null;
  let bancos: BancoDeRolos[] | null = null, vaos: Vao[] = [], t = 6, primeira = true, semPlaca = false, caida = false, exposta = false;
  let raf = 0, antes = 0, ultimo = 0, parado = false, desenhei = false, nitidez = 1, lento = 0, quadros = 0, pediram = true;
  const aviso = new MessageChannel();
  aviso.port1.onmessage = () => { desenhei = false; };

  function iniciar() {
    if (gl) return !gl.isContextLost();
    if (semPlaca) return false;
    gl = tela.getContext("webgl2", { premultipliedAlpha: true, alpha: true, antialias: false, powerPreference: "high-performance" });
    if (!gl) { semPlaca = true; return false; }
    placa = criarPlaca(gl, CABECA_NEVOA);
    pecas = { fumaca: placa.programa(TUDO, FUMACA), banco: placa.programa(TUDO, BANCO), junta: placa.programa(TUDO, JUNTA_NEVOA), vista: placa.textura() };
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(gl.createVertexArray());
    vistaPintada.sujar();
    for (const v of vivas.values()) { v.pronta = ""; v.forma = v.corte = null; v.bancos = null; }
    return true;
  }
  const perdeu = (e: Event) => { e.preventDefault(); caida = true; gl = null; placa = null; pecas = null; expor(false); };
  const voltou = () => { caida = false; acordar(); };
  tela.addEventListener("webglcontextlost", perdeu);
  tela.addEventListener("webglcontextrestored", voltou);

  function expor(v: boolean) {
    if (v === exposta) return;
    exposta = v;
    tela.parentElement?.style.setProperty("display", v ? "inline" : "none");
  }

  /** Pinta contornos numa folha e manda para a placa. Com `caixaToda`, tudo nela menos eles. */
  function mascarar(velha: Mascara | null, contornos: readonly (readonly P[])[], maximo: number, porUnidade: number, macio = 0, caixaToda: Caixa | null = null): Mascara {
    let caixa = caixaToda;
    if (!caixa) {
      const xs = contornos.flatMap((c) => c.map((p) => p.x)), ys = contornos.flatMap((c) => c.map((p) => p.y)), f = 6 + macio * 2.5;
      caixa = { minX: Math.min(...xs) - f, minY: Math.min(...ys) - f, maxX: Math.max(...xs) + f, maxY: Math.max(...ys) + f };
    }
    const l = caixa.maxX - caixa.minX, a = caixa.maxY - caixa.minY, e = Math.min(porUnidade, maximo / Math.max(l, a)), o = { x: caixa.minX, y: caixa.minY }, x = papel;
    x.canvas.width = Math.max(2, Math.ceil(l * e)); x.canvas.height = Math.max(2, Math.ceil(a * e));
    x.fillStyle = caixaToda ? "#f00" : "#000"; x.fillRect(0, 0, x.canvas.width, x.canvas.height);
    x.fillStyle = caixaToda ? "#000" : "#f00";
    x.filter = macio ? `blur(${(macio * e).toFixed(2)}px)` : "none";
    if (caixaToda) { tracar(x, contornos, o, e); x.fill("evenodd"); }
    // Um por vez: na sobreposição, um não fura o outro.
    else for (const c of contornos) { tracar(x, [c], o, e); x.fill(); }
    x.filter = "none";
    const m = { t: velha?.t ?? placa!.textura(), caixa: { minX: o.x, minY: o.y, maxX: o.x + x.canvas.width / e, maxY: o.y + x.canvas.height / e }, e };
    placa!.deTela(m.t, x.canvas);
    return m;
  }
  function preparar(v: Viva) {
    if (v.pronta === v.item.chave) return;
    const { item } = v;
    if (item.tipo === "fumaca") v.corte = mascarar(v.corte, item.desenho.corte, 1024, 1.4);
    else if (item.forma) { v.forma = mascarar(v.forma, item.forma, 512, 0.27, 30); v.corte = mascarar(v.corte, item.corte, 1024, 1.4); }
    else { v.forma = mascarar(v.forma, [], 8, 1, 0, cena!.caixa); v.corte = mascarar(v.corte, item.corte, 2048, 0.6, 0, cena!.caixa); }
    v.pronta = item.chave;
    v.sujo = true;
  }
  function esquecer(v: Viva) {
    if (gl && !gl.isContextLost()) for (const x of [v.forma?.t, v.corte?.t, v.bancos?.t]) if (x) gl.deleteTexture(x);
    vivas.delete(v.item.id);
  }

  const figura = (n: NevoaPintada): Figura => ({ op: FIGURA_NEVOA.op * (n.escondida ? 0.34 : cena!.jogador ? 1 : 0.78), resto: n.resto ?? FIGURA_NEVOA.resto });
  /** Leva o que está na tela até o pedido. */
  function avancar(dt: number) {
    const ja = calmo.matches, ids = new Set(cena!.itens.map((i) => i.id));
    for (const item of cena!.itens) {
      const v = vivas.get(item.id);
      if (v) { if (v.item.tipo !== item.tipo && (v.item.tipo === "fumaca" || item.tipo === "fumaca")) { v.pronta = ""; v.on = Math.min(v.on, 0.02); } v.item = item; }
      else vivas.set(item.id, { item, vai: true, on: primeira || ja ? 1 : 0, pronta: "", forma: null, corte: null, p: item.tipo === "fumaca" ? FIGURA_NEVOA : figura(item), bancos: null, onde: [0, 0, 1, 1], feitoEm: -1, sujo: true });
    }
    primeira = false;
    for (const v of vivas.values()) {
      v.vai = ids.has(v.item.id);
      const fumaca = v.item.tipo === "fumaca", alvo = !v.vai ? 0 : fumaca && v.item.escondida ? 0.5 : 1, q = ja ? 1 : 1 - Math.exp(-dt * (fumaca ? 9 : 4.5));
      v.on = Math.abs(alvo - v.on) < 0.004 ? alvo : v.on + (alvo - v.on) * q;
      if (v.item.tipo !== "fumaca" && v.vai) {
        const f = figura(v.item);
        for (const k of Object.keys(f) as (keyof Figura)[]) {
          const e = f[k] - v.p[k];
          if (!e) continue;
          v.p = { ...v.p, [k]: ja || Math.abs(e) <= Math.max(0.002, Math.abs(f[k]) * 0.002) ? f[k] : v.p[k] + e * q };
        }
      }
      if (!v.vai && v.on < 0.02) esquecer(v);
    }
    // O vão abre em volta de quem entrou, anda com a pessoa e deixa rastro.
    const novos: Vao[] = [];
    for (const a of cena!.vaos.slice(0, MAX_VAOS)) {
      const v = vaos.find((x) => x.id === a.id), x = a.x * ESCALA, y = a.y * ESCALA, r = a.raio * ESCALA;
      if (!v || ja) { novos.push({ id: a.id, x, y, rx: x, ry: y, r: ja || pediram ? r : 0, alvo: r }); continue; }
      const q = (k: number) => 1 - Math.exp(-dt * k);
      v.x += (x - v.x) * q(20); v.y += (y - v.y) * q(20); v.alvo = r;
      v.rx += (v.x - v.rx) * q(3.2); v.ry += (v.y - v.ry) * q(3.2);
      novos.push(v);
    }
    for (const v of vaos) if (!novos.includes(v) && !novos.some((n) => n.id === v.id) && novos.length < MAX_VAOS) { v.alvo = 0; if (v.r > 0.5 && !ja) novos.push(v); }
    vaos = novos;
    for (const v of vaos) v.r += (v.alvo - v.r) * (ja ? 1 : 1 - Math.exp(-dt * 7));
    pediram = false;
  }
  const andando = () => vistaPintada.mexendo || vaos.some((v) => Math.hypot(v.x - v.rx, v.y - v.ry) > 0.6 || Math.abs(v.alvo - v.r) > 0.3);

  const deCaixa = (c: Caixa) => [c.minX * ESCALA, c.minY * ESCALA, (c.maxX - c.minX) * ESCALA, (c.maxY - c.minY) * ESCALA];
  const vb = new Float32Array(MAX_VAOS * 3), vr = new Float32Array(MAX_VAOS * 2);
  function comVaos(x: number, y: number, R: number, lista: readonly { x: number; y: number; rx: number; ry: number; r: number }[]) {
    vb.fill(0); vr.fill(0);
    lista.forEach((v, i) => { vb.set([(v.x - x) / R, (v.y - y) / R, v.r / R], i * 3); vr.set([(v.rx - x) / R, (v.ry - y) / R], i * 2); });
    return { uBur: vb, uRas: vr, uNv: lista.length };
  }

  /** Devolve se ainda há o que desenhar. */
  function desenhar(dt: number): boolean {
    if (!cena || !camera?.largura || !camera.altura) return false;
    if (!cena.itens.length && !vivas.size) { expor(false); return false; }
    if (caida || !iniciar() || !gl || !placa || !pecas) return false;
    if (![pecas.fumaca, pecas.banco, pecas.junta].map(placa.pronto).every(Boolean)) return true;
    t += dt;
    avancar(dt);
    if (!vivas.size) { expor(false); return false; }
    expor(true);
    for (const v of vivas.values()) if (v.vai) preparar(v);

    const dpr = Math.min(2, window.devicePixelRatio || 1), z = Math.min(dpr, Math.sqrt(PIXELS_MAX / (camera.largura * camera.altura))) * nitidez;
    const L = Math.round(camera.largura * z), A = Math.round(camera.altura * z), g = gl, p = pecas;
    if (tela.width !== L || tela.height !== A) { tela.width = L; tela.height = A; }
    // Tudo daqui em diante em px de prancheta; `e` leva para os pixels da tela.
    const kd = camera.k / ESCALA, e = z * kd, vw = [-camera.x / kd, -camera.y / kd, camera.largura / kd, camera.altura / kd];
    const naTela = (r: readonly number[]) => [(r[0] - vw[0]) * e, (r[1] - vw[1]) * e, r[2] * e, r[3] * e];
    const triangulo = () => g.drawArrays(g.TRIANGLES, 0, 3);
    g.enable(g.SCISSOR_TEST);

    const nevoas = [...vivas.values()].filter((v) => v.item.tipo !== "fumaca" && v.forma && v.corte), cx = deCaixa(cena.caixa);
    if (nevoas.length) {
      const mudou = vistaPintada.pintar(dt, cena.caixa, cena.vista && { ...cena.vista, borda: BORDA_DA_VISTA }, calmo.matches);
      if (mudou) placa.deTela(p.vista, mudou);
      for (const v of nevoas) pintarBancos(v, vw, e);
    }

    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.viewport(0, 0, L, A);
    g.disable(g.SCISSOR_TEST);
    g.clearColor(0, 0, 0, 0);
    g.clear(g.COLOR_BUFFER_BIT);
    g.enable(g.SCISSOR_TEST);
    /** Só a parte da tela que o efeito ocupa. */
    const recortar = (r: readonly number[]) => {
      const x0 = Math.max(0, Math.floor(r[0])), y0 = Math.max(0, Math.floor(r[1])), x1 = Math.min(L, Math.ceil(r[0] + r[2])), y1 = Math.min(A, Math.ceil(r[1] + r[3]));
      if (x1 <= x0 || y1 <= y0) return false;
      g.scissor(x0, A - y1, x1 - x0, y1 - y0);
      return true;
    };
    for (const v of nevoas) {
      const forma = v.forma!, corte = v.corte!, uMx = deCaixa(forma.caixa);
      if (!recortar(naTela(uMx))) continue;
      placa.ligar(0, forma.t); placa.ligar(1, p.vista); placa.ligar(2, v.bancos!.t); placa.ligar(3, corte.t);
      const comum: Record<string, Valor> = { uTam: [L, A], uVw: vw, uMx, uPx: deCaixa(corte.caixa), uCx: cx, uT: t, uM: 0, uV: 1, uF: 2, uP: 3 };
      placa.usar(p.junta, { ...comum, uFx: v.onde, uOp: v.p.op * v.on, uVeu: VEU, uDen: v.p.resto, uCv: COR_VEU, uMw: Math.max(0.04, Math.min(0.5, 0.6 * corte.e / (camera.k * z))) });
      triangulo();
    }
    for (const v of vivas.values()) {
      if (v.item.tipo !== "fumaca" || !v.corte) continue;
      const { desenho: f, numero } = v.item, R = f.R * ESCALA, x = f.O.x * ESCALA, y = f.O.y * ESCALA, m = 0.16;
      if (!recortar(naTela([x + (f.caixa[0] - m) * R, y + (f.caixa[2] - m) * R, (f.caixa[1] - f.caixa[0] + 2 * m) * R, (f.caixa[3] - f.caixa[2] + 2 * m) * R]))) continue;
      const { bolhas, corpos } = mexer(f.rolos, t, numero);
      placa.ligar(0, v.corte.t);
      placa.usar(p.fumaca, {
        uC: bolhas, uL: corpos, uN: f.rolos.length, uTam: [L, A], uCen: [(x - vw[0]) * e, (y - vw[1]) * e], uR: R * e, uT: t, uK: f.K, uB: f.B, uOp: v.on * 0.3, uCor: COR_FUMACA,
        uMx: naTela(deCaixa(v.corte.caixa)), uM: 0, uMw: Math.max(0.04, Math.min(0.5, 0.6 * v.corte.e / (camera.k * z))), ...comVaos(x, y, R, vaos),
      });
      triangulo();
    }
    return true;
  }

  /** Os bancos mudam devagar: dez desenhos por segundo bastam. Sobra em volta, para arrastar a mesa sem refazer. */
  function pintarBancos(v: Viva, vw: readonly number[], e: number) {
    const g = gl!, p = pecas!, ef = e * 0.8, mx = deCaixa(v.forma!.caixa), folga = 0.1 * Math.max(vw[2], vw[3]), grao = 64 / ef;
    const precisa = [Math.max(mx[0], vw[0]), Math.max(mx[1], vw[1]), Math.min(mx[0] + mx[2], vw[0] + vw[2]), Math.min(mx[1] + mx[3], vw[1] + vw[3])];
    if (precisa[2] <= precisa[0] || precisa[3] <= precisa[1]) { v.bancos ??= placa!.alvo(); return; }
    const tem = v.onde, cobre = v.bancos && tem[0] <= precisa[0] + 0.5 && tem[1] <= precisa[1] + 0.5 && tem[0] + tem[2] >= precisa[2] - 0.5 && tem[1] + tem[3] >= precisa[3] - 0.5 && Math.abs(v.bancos.l / tem[2] / ef - 1) < 0.02;
    if (cobre && !v.sujo && t >= v.feitoEm && t - v.feitoEm < 0.1) return;
    if (cobre && !v.sujo && calmo.matches) return;
    v.bancos ??= placa!.alvo();
    const x0 = Math.max(mx[0], precisa[0] - folga), y0 = Math.max(mx[1], precisa[1] - folga), x1 = Math.min(mx[0] + mx[2], precisa[2] + folga), y1 = Math.min(mx[1] + mx[3], precisa[3] + folga);
    const W = Math.max(1, Math.ceil((x1 - x0) / grao)) * 64, H = Math.max(1, Math.ceil((y1 - y0) / grao)) * 64;
    v.onde = [x0, y0, W / ef, H / ef];
    v.feitoEm = t;
    v.sujo = false;
    v.bancos.medir(W, H);
    v.bancos.abrir();
    g.scissor(0, 0, W, H);
    g.clearColor(0, 0, 0, 0);
    g.clear(g.COLOR_BUFFER_BIT);
    placa!.ligar(0, v.forma!.t);
    placa!.usar(p.banco, { uCor: COR_NEVOA, uTam: [W, H], uT: t, uK: 1.15, uB: 0.8, uM: 0, uMw: 0.5, uMx: [(mx[0] - x0) * ef, (mx[1] - y0) * ef, mx[2] * ef, mx[3] * ef] });
    const [tx, ty] = BANCOS_A_CADA;
    for (const b of (bancos ??= montarBancos())) {
      const f = b.id * 1.7, R = b.R, bx = mistura(b.x + 26 * Math.sin(t * 0.06 + f), tx), by = mistura(b.y + 9 * Math.sin(t * 0.05 + f * 1.6), ty), [c0, c1, c2, c3] = b.caixa.map((n) => n * R);
      let pronto = false;
      for (let y = by + Math.floor((y0 - by - c3) / ty) * ty; y + c1 < y1; y += ty) for (let x = bx + Math.floor((x0 - bx - c2) / tx) * tx; x + c0 < x1; x += tx) {
        const a = Math.max(0, Math.floor((x + c0 - x0) * ef)), c = Math.min(W, Math.ceil((x + c2 - x0) * ef)), d = Math.max(0, Math.floor((y + c1 - y0) * ef)), h = Math.min(H, Math.ceil((y + c3 - y0) * ef));
        if (c <= a || h <= d) continue;
        if (!pronto) {
          const { bolhas, corpos } = mexer(b.rolos, t * 0.8, b.id);
          placa!.usar(p.banco, { uC: bolhas, uL: corpos, uN: b.rolos.length, uR: R * ef, uOp: 1, uTom: b.fundo ? 1 : 0 });
          pronto = true;
        }
        g.scissor(a, H - h, c - a, h - d);
        placa!.usar(p.banco, { uCen: [(x - x0) * ef, (y - y0) * ef], ...comVaos(x, y, R, []) });
        g.drawArrays(g.TRIANGLES, 0, 3);
      }
    }
  }

  function quadro(agora: number) {
    raf = 0;
    // Rolo se mexe devagar: 30 desenhos por segundo, a não ser que alguém ande.
    if (agora - ultimo < 28 && !andando() && !pediram) { raf = requestAnimationFrame(quadro); return; }
    const passou = antes ? agora - antes : 16;
    antes = ultimo = agora;
    desenhei = true;
    aviso.port2.postMessage(0);
    const vivo = desenhar(calmo.matches ? 0 : Math.min(0.1, passou / 1000));
    if (vivo && passou < 200) {
      lento = lento * 0.95 + passou * 0.05;
      if (++quadros > 90 && lento > 45 && nitidez > 0.5) { nitidez = Math.max(0.5, nitidez * 0.8); quadros = 0; }
    }
    if (vivo && !(calmo.matches && pecas && Object.values(pecas).every((x) => !("p" in x) || !!(x as Programa).u))) raf = requestAnimationFrame(quadro);
    else antes = 0;
  }
  function acordar() { if (!parado && !raf) raf = requestAnimationFrame(quadro); }
  const aoMudarCalma = () => acordar();
  calmo.addEventListener("change", aoMudarCalma);

  return {
    receber(nova: CenaDaNevoa) {
      if (cena?.vista !== nova.vista) vistaPintada.sujar();
      const c = cena?.caixa, d = nova.caixa;
      if (c && (c.minX !== d.minX || c.minY !== d.minY || c.maxX !== d.maxX || c.maxY !== d.maxY)) for (const v of vivas.values()) v.pronta = "";
      cena = nova;
      if (nova.itens.length || vivas.size) { if (primeira) pediram = true; acordar(); }
    },
    enquadrar(nova: CameraDaTela) {
      camera = nova;
      if (!cena?.itens.length && !vivas.size) return;
      // Se o quadro desta vez já saiu com a câmera antiga, refaz agora: a fumaça não pode escorregar.
      if (desenhei) desenhar(0); else { ultimo = 0; acordar(); }
    },
    parar() {
      parado = true;
      cancelAnimationFrame(raf);
      calmo.removeEventListener("change", aoMudarCalma);
      tela.removeEventListener("webglcontextlost", perdeu);
      tela.removeEventListener("webglcontextrestored", voltou);
      aviso.port1.close();
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
