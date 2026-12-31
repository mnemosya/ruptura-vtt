/**
 * Pinta a chuva, a tempestade arcana e o nevoeiro iridescente sobre a cena.
 * Cada um tem a própria força: ligar ou desligar um não mexe nos outros.
 *
 * Duas telas: a de baixo, sob os tokens, com o efeito inteiro; a de cima é
 * a mesma imagem recortada nos discos dos tokens e somada como luz, para o
 * clima também cair neles sem apagar nome, contorno e barras.
 *
 * Fora do React: cada quadro mexe só aqui. O chão fica preso ao mapa —
 * poça, onda e ponto de queda não andam quando se arrasta a mesa.
 */

import { CABECA, TELA } from "./glsl";
import { CHAO, FIO, NEVOA_CHUVA, ONDA, POCAS, RESPINGO } from "./glslChuva";
import { CRISTAL, CRISTAL_NO_CHAO, JUNTA, NUVEM } from "./glslArcana";
import { criarPlaca, type Placa, type Programa, type Valor } from "./placa";
import type { ClimaNoMapa } from "../../dominio/atmosfera";
import type { CameraDaTela } from "./useTelaNoMapa";
import { criarVistaQueFecha, folha, tracar, type VistaNoNevoeiro } from "./vistaQueFecha";

type P = { x: number; y: number };
type Caixa = { minX: number; minY: number; maxX: number; maxY: number };

export interface CenaDoClima {
  clima: ClimaNoMapa | null;
  caixa: Caixa;
  /** Muda o desenho das poças de uma cena para outra. */
  semente: number;
  /** Contornos a coberto; os de dentro furam os de fora. */
  cobertas: readonly (readonly P[])[];
  /** `null`: o nevoeiro só aparece, não esconde nada. */
  vista: VistaNoNevoeiro | null;
}
/** Escala em que o clima foi desenhado: 1,06 px de prancheta por unidade do mapa. */
const ESCALA = 1.06;
/** Área de prancheta para a qual a quantidade de gotas e cristais foi escolhida. */
const AREA = 1500 * 960;
/** Pixels da tela maior; acima disso o clima desenha um pouco menos nítido. */
const PIXELS_MAX = 5.2e6;

const FORCA_CHUVA = [0.13, 0.42, 0.72, 1], FORCA_ARCANA = [0.06, 0.28, 0.52, 0.76, 1];
const CRISTAIS = [900, 1750, 3000, 4700, 6600];
const AGUA = [-0.14, 0.18, 0.58, 1.08], SEM_AGUA = -0.5;
const VENTO = [0, 45, 100, 175, 270];
/** Transparência, cobertura, corpo e quanto fecha além do alcance. */
const NEVOEIRO_ABERTO = [[0.72, 0.02, 0.36, 0], [0.86, 0, 0.54, 0], [0.84, -0.08, 0.8, 0]];
const NEVOEIRO_FECHADO = [[0.8, 0.02, 0.36, 1], [1, 0, 0.54, 1], [1.18, -0.1, 0.82, 1]];

const perto = (de: number, a: number, dt: number, ritmo: number, folga: number) =>
  Math.abs(a - de) < folga ? a : de + (a - de) * (1 - Math.exp(-dt * ritmo));

/** A silhueta de cada objeto, tirada do próprio desenho no mapa. */
function pintarObjetos(x: CanvasRenderingContext2D, svg: SVGSVGElement, camera: SVGGElement, o: P, e: number) {
  const base = camera.getScreenCTM()?.inverse();
  if (!base) return;
  for (const el of svg.querySelectorAll<SVGGeometryElement>(".rv-camada-objetos .rv-objeto [pointer-events=none] :is(rect,circle,path,polyline)")) {
    const t = el.getScreenCTM();
    if (!t) continue;
    const m = base.multiply(t);
    x.setTransform(m.a * e, m.b * e, m.c * e, m.d * e, (m.e - o.x) * e, (m.f - o.y) * e);
    x.lineWidth = Number(el.getAttribute("stroke-width")) || 1;
    x.lineCap = "square";
    if (el instanceof SVGRectElement) x.fillRect(el.x.baseVal.value, el.y.baseVal.value, el.width.baseVal.value, el.height.baseVal.value);
    else if (el instanceof SVGCircleElement) { x.beginPath(); x.arc(el.cx.baseVal.value, el.cy.baseVal.value, el.r.baseVal.value, 0, 7); x.fill(); }
    else if (el instanceof SVGPolylineElement) { x.beginPath(); for (const p of el.points) x.lineTo(p.x, p.y); x.stroke(); }
    else { const d = new Path2D(el.getAttribute("d") ?? ""); if (el.closest("[fill]")?.getAttribute("fill") !== "none") x.fill(d); x.stroke(d); }
  }
  x.setTransform(1, 0, 0, 1, 0, 0);
}

export function criarPintorDoClima(tela: HTMLCanvasElement, luzNosTokens: () => HTMLCanvasElement | null, svg: SVGSVGElement) {
  const calmo = window.matchMedia("(prefers-reduced-motion: reduce)");
  const cena2d = folha(), vistaPintada = criarVistaQueFecha();
  let gl: WebGL2RenderingContext | null = null, placa: Placa | null = null;
  let pecas: ReturnType<typeof montar> | null = null;
  let chuva: ReturnType<typeof montarChuva> | null = null, arcana: ReturnType<typeof montarArcana> | null = null;
  let cena: CenaDoClima | null = null, camera: CameraDaTela | null = null;
  let luz: CanvasRenderingContext2D | null = null, exposto = false, semPlaca = false;
  let raf = 0, antes = 0, desenhei = false, parado = false, pintada = false, luzPintada = false;
  let cenaSuja = true, pocasEm = "", nitidez = 1, lento = 0, quadros = 0;
  const avisoDeQuadro = new MessageChannel();
  avisoDeQuadro.port1.onmessage = () => { desenhei = false; };

  // O que está na tela agora, sempre a caminho do que foi pedido.
  /** Quanto se vê da chuva e do céu arcano (cristais e nevoeiro), e a intensidade de cada um. */
  let chove = 0, chuvaForte = 0, arcano = 0, arcanoForte = 0;
  let agua = SEM_AGUA, vento = 0, cristais = 0, nevoeiro: number[] | null = null;
  // Relógios: cada um anda no ritmo da sua intensidade, para a queda acelerar sem saltar.
  let relogio = 40, arDaChuva = 12, arArcano = 12, daChuva = 40, daNeve = 30;
  let proximoRaio = 2.4, raio = 0;
  const clarao = { espera: 1.2, idade: 0, onde: null as [number, number] | null, tamanho: 0.2 };

  function montar(p: Placa) {
    return { cena: p.textura(), vista: p.textura(), arDaChuva: p.alvo(), arArcano: p.alvo(), pocas: p.alvo() };
  }
  const montarChuva = (p: Placa) => ({
    nevoa: p.programa(TELA, NEVOA_CHUVA), pocas: p.programa(TELA, POCAS), chao: p.programa(TELA, CHAO),
    onda: p.programa(...ONDA), respingo: p.programa(...RESPINGO), fio: p.programa(...FIO),
  });
  const montarArcana = (p: Placa) => ({
    nuvem: p.programa(TELA, NUVEM), junta: p.programa(TELA, JUNTA),
    noChao: p.programa(...CRISTAL_NO_CHAO), cristal: p.programa(...CRISTAL),
  });

  function iniciar(): boolean {
    if (gl) return !gl.isContextLost();
    if (semPlaca) return false;
    gl = tela.getContext("webgl2", { premultipliedAlpha: true, alpha: true, antialias: false, powerPreference: "high-performance" });
    if (!gl) { semPlaca = true; return false; }
    placa = criarPlaca(gl, CABECA);
    pecas = montar(placa);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(gl.createVertexArray());
    cenaSuja = true;
    vistaPintada.sujar();
    pocasEm = "";
    return true;
  }
  // A placa pode derrubar a tela a qualquer hora, e tela derrubada é branca: some do mapa até ela voltar.
  let caida = false;
  const perdeu = (e: Event) => { e.preventDefault(); caida = true; gl = null; placa = null; pecas = null; chuva = null; arcana = null; pintada = false; expor(false); };
  const voltou = () => { caida = false; acordar(); };
  tela.addEventListener("webglcontextlost", perdeu);
  tela.addEventListener("webglcontextrestored", voltou);

  /** Resolução do que é pintado uma vez por cena, em pixels por unidade do mapa. */
  const passoDaCena = (maximo: number, porUnidade: number) => {
    const { minX, minY, maxX, maxY } = cena!.caixa;
    return Math.min(porUnidade, maximo / Math.max(maxX - minX, maxY - minY));
  };
  function pintarCena() {
    const { caixa, cobertas } = cena!, e = passoDaCena(2048, 0.55), o = { x: caixa.minX, y: caixa.minY };
    const l = Math.ceil((caixa.maxX - caixa.minX) * e), a = Math.ceil((caixa.maxY - caixa.minY) * e), x = cena2d;
    x.canvas.width = l; x.canvas.height = a;
    x.fillStyle = "#000"; x.fillRect(0, 0, l, a);
    x.globalCompositeOperation = "lighter";
    x.fillStyle = x.strokeStyle = "#0f0";
    const grupo = svg.querySelector<SVGGElement>("[data-camera-grupo]");
    if (grupo) pintarObjetos(x, svg, grupo, o, e);
    if (cobertas.length) {
      x.fillStyle = x.strokeStyle = "#f00";
      tracar(x, cobertas, o, e);
      x.fill("evenodd"); x.lineWidth = 1.2; x.stroke();
    }
    x.globalCompositeOperation = "source-over";
    placa!.deTela(pecas!.cena, x.canvas);
    cenaSuja = false;
    pocasEm = "";
  }
  function pintarVista(dt: number) {
    const mudou = vistaPintada.pintar(dt, cena!.caixa, cena!.vista, calmo.matches);
    if (mudou) placa!.deTela(pecas!.vista, mudou);
  }

  /** Discos dos tokens na tela, em pixels: de onde estão desenhados agora, até no meio de um passo. */
  function discos(): [number, number, number][] {
    const r0 = tela.getBoundingClientRect(), out: [number, number, number][] = [];
    if (!r0.width) return out;
    const e = camera!.largura / r0.width;
    for (const el of svg.querySelectorAll(".rv-token:not(.is-oculto) [data-token-disco]")) {
      const r = el.getBoundingClientRect();
      if (!r.width || r.right < r0.left || r.left > r0.right || r.bottom < r0.top || r.top > r0.bottom) continue;
      out.push([(r.left + r.width / 2 - r0.left) * e, (r.top + r.height / 2 - r0.top) * e, Math.min(r.width, r.height) / 2 * e]);
    }
    return out;
  }
  /** Sem clima, as telas saem do mapa: tela vazia também custa para compor. */
  function expor(v: boolean) {
    if (v && !luz) luz = luzNosTokens()?.getContext("2d") ?? null;
    if (v === exposto) return;
    exposto = v;
    for (const c of [tela, luz?.canvas]) c?.parentElement?.style.setProperty("display", v ? "inline" : "none");
  }
  function limparLuz() {
    if (!luz || !luzPintada) return;
    luz.setTransform(1, 0, 0, 1, 0, 0);
    luz.clearRect(0, 0, luz.canvas.width, luz.canvas.height);
    luzPintada = false;
  }
  function tingirTokens(ds: readonly [number, number, number][], z: number) {
    if (!luz) return;
    if (luz.canvas.width !== tela.width || luz.canvas.height !== tela.height) { luz.canvas.width = tela.width; luz.canvas.height = tela.height; }
    else limparLuz();
    if (!ds.length) return;
    luz.save();
    luz.beginPath();
    for (const [x, y, r] of ds) { luz.moveTo((x + r) * z, y * z); luz.arc(x * z, y * z, r * z, 0, 7); }
    luz.clip();
    luz.drawImage(tela, 0, 0);
    luz.restore();
    luzPintada = true;
  }

  /** Leva o que está na tela até o pedido. Devolve se ainda há o que desenhar. */
  function avancar(dt: number): boolean {
    const c = cena!.clima, ja = calmo.matches, passo = (de: number, ligado: boolean) => ja ? +ligado : Math.max(0, Math.min(1, de + (ligado ? dt : -dt) * 1.4));
    const temChuva = c !== null && c.chuva !== null, temCeu = c !== null && (c.tempestade !== null || c.nevoeiro !== null);
    const alvoChuva = temChuva ? FORCA_CHUVA[c.chuva!] ?? 0 : 0, alvoArcano = !temCeu ? 0 : c.tempestade === null ? 0.05 : FORCA_ARCANA[c.tempestade] ?? 0;
    chuvaForte = ja ? alvoChuva : perto(chuvaForte, alvoChuva, dt, 2.4, 0.002);
    arcanoForte = ja ? alvoArcano : perto(arcanoForte, alvoArcano, dt, 2.4, 0.002);
    chove = passo(chove, temChuva);
    arcano = passo(arcano, temCeu);
    if (temChuva) { const a = c.pocas === null ? SEM_AGUA : AGUA[c.pocas]; agua = ja ? a : perto(agua, a, dt, 3, 0.004); }
    else if (chove <= 0) agua = SEM_AGUA;
    if (temCeu) {
      const v = VENTO[c.vento] ?? 0, q = c.tempestade === null ? 0 : CRISTAIS[c.tempestade] ?? 0;
      vento = ja ? v : perto(vento, v, dt, 2.6, 0.3);
      cristais = ja ? q : perto(cristais, q, dt, 2.2, 2);
      const n = c.nevoeiro === null ? [0, 0, nevoeiro?.[2] ?? 0.5, 0] : (cena!.vista ? NEVOEIRO_FECHADO : NEVOEIRO_ABERTO)[c.nevoeiro];
      nevoeiro = !nevoeiro || ja ? [...n] : nevoeiro.map((x, i) => perto(x, n[i], dt, 3, 0.002));
    } else if (arcano <= 0) { nevoeiro = null; cristais = 0; }
    return chove > 0 || arcano > 0;
  }

  /** Clarão da chuva mais forte: espaçado, sobe rápido e desce em meio segundo. */
  function clarear(dt: number, ligado: boolean): number {
    if (!ligado || calmo.matches) return 0;
    proximoRaio -= dt;
    if (proximoRaio < 0) { raio = 1e-3; proximoRaio = 7 + Math.random() * 7; }
    if (!raio) return 0;
    raio += dt;
    if (raio > 0.9) { raio = 0; return 0; }
    return 0.16 * (raio < 0.06 ? raio / 0.06 : Math.exp(-(raio - 0.06) * 6)) + (raio > 0.16 ? 0.09 * Math.exp(-(raio - 0.16) * 7) : 0);
  }
  /** Clarão dentro da nuvem: acende, respira uma segunda vez mais fraco e apaga. Um por vez. */
  function acender(dt: number, ligado: boolean, v: readonly number[]): number[] {
    clarao.espera -= dt;
    if (ligado && clarao.espera <= 0 && !clarao.onde && !calmo.matches) {
      clarao.onde = [(v[0] + v[2] * (0.1 + 0.8 * Math.random())) / 900, (v[1] + v[3] * (0.1 + 0.8 * Math.random())) / 900];
      clarao.idade = 0;
      clarao.tamanho = 0.2 + 0.1 * Math.random();
      clarao.espera = (6.4 - 4.2 * arcanoForte) * (0.7 + Math.random() * 0.7);
    }
    if (!clarao.onde) return [0, 0, 0, 0.3];
    clarao.idade += dt;
    const pulso = (x: number, s: number) => x <= 0 ? 0 : x < 0.09 ? x / 0.09 : Math.exp(-(x - 0.09) * s);
    const brilho = Math.max(pulso(clarao.idade, 5), 0.55 * pulso(clarao.idade - 0.26, 4));
    const saida = [clarao.onde[0], clarao.onde[1], brilho * (0.6 + 0.4 * arcanoForte), clarao.tamanho];
    if (clarao.idade > 1.5) { clarao.onde = null; return [0, 0, 0, 0.3]; }
    return saida;
  }

  function limpar() {
    limparLuz();
    if (!pintada || !gl || gl.isContextLost()) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    pintada = false;
  }

  function desenhar(dt: number): boolean {
    if (!cena || !camera || !camera.largura || !camera.altura) return false;
    if (!avancar(dt)) { limpar(); expor(false); return false; }
    if (caida || !iniciar() || !gl || !placa || !pecas) return false;
    expor(true);
    if (chove > 0) chuva ??= montarChuva(placa);
    if (arcano > 0) arcana ??= montarArcana(placa);
    // O que ainda está sendo preparado espera invisível; o outro continua na tela.
    const pronta = (x: object | null) => !!x && Object.values(x as Record<string, Programa>).map(placa!.pronto).every(Boolean);
    const comChuva = chove > 0 && pronta(chuva), comArcano = arcano > 0 && pronta(arcana);
    if (!comChuva) chove = Math.min(chove, 0.02);
    if (!comArcano) arcano = Math.min(arcano, 0.02);
    if (!comChuva && !comArcano) return true;

    const f = chuvaForte, fa = arcanoForte, clima = cena.clima;
    relogio += dt;
    arDaChuva += dt * (0.1 + 0.3 * f);
    arArcano += dt * (0.1 + 0.62 * fa) * (1 + 0.3 * (clima?.vento ?? 0));

    // Tamanho da tela em pixels reais.
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const z = Math.min(dpr, Math.sqrt(PIXELS_MAX / (camera.largura * camera.altura))) * nitidez;
    const L = Math.round(camera.largura * z), A = Math.round(camera.altura * z);
    if (tela.width !== L || tela.height !== A) { tela.width = L; tela.height = A; }

    // Tudo daqui em diante em px de prancheta.
    const kd = camera.k / ESCALA;
    const v = [-camera.x / kd, -camera.y / kd, camera.largura / kd, camera.altura / kd];
    const { minX, minY, maxX, maxY } = cena.caixa;
    const cx = [minX * ESCALA, minY * ESCALA, (maxX - minX) * ESCALA, (maxY - minY) * ESCALA];
    // Só a parte da cena que aparece.
    const e = z * kd, x0 = Math.max(0, Math.floor((cx[0] - v[0]) * e)), x1 = Math.min(L, Math.ceil((cx[0] + cx[2] - v[0]) * e));
    const y0 = Math.max(0, Math.floor((cx[1] - v[1]) * e)), y1 = Math.min(A, Math.ceil((cx[1] + cx[3] - v[1]) * e));
    if (x1 <= x0 || y1 <= y0) { limpar(); return true; }

    if (cenaSuja) pintarCena();
    const comum: Record<string, Valor> = { uVw: v, uCx: cx, uM: 0, uN: 1, uP: 2, uVi: 3 };
    const { gl: g } = placa, triangulo = () => g.drawArrays(g.TRIANGLES, 0, 3);

    // Névoa da chuva e nuvem do nevoeiro, em meia resolução.
    g.disable(g.BLEND);
    g.disable(g.SCISSOR_TEST);
    const la = Math.max(2, Math.round(camera.largura / 2)), aa = Math.max(2, Math.round(camera.altura / 2));
    if (comChuva) {
      pecas.arDaChuva.medir(la, aa);
      pecas.arDaChuva.abrir();
      if (f > 0.4) { placa.usar(chuva!.nevoa, { ...comum, uV: arDaChuva, uT: relogio, uVt: [0.3, -0.22], uK: (f - 0.4) / 0.6 * 0.22 }); triangulo(); }
      else { g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); }
    }
    if (comArcano) {
      const n = nevoeiro!, lz = acender(dt, !!clima?.claroes && clima.tempestade !== null, v);
      pecas.arArcano.medir(la, aa);
      pecas.arArcano.abrir();
      placa.usar(arcana!.nuvem, { ...comum, uF: n[2], uV: arArcano * 0.16, uGi: arArcano * 0.6, uA: n[0], uPl: n[1], uVt: [0.78, -0.62], uLz: lz });
      triangulo();
    }

    // Poças: a margem é da cena inteira e fica guardada; só a quantidade e os objetos refazem.
    const or = [cx[0] - cena.semente % 4000, cx[1] - (cena.semente >>> 12) % 4000], comPocas = comChuva && agua > -0.49;
    if (comPocas) {
      const r = passoDaCena(2048, 0.55), chave = `${cx.map(Math.round).join()}|${or.join()}|${agua.toFixed(3)}`;
      pecas.pocas.medir(Math.ceil((maxX - minX) * r), Math.ceil((maxY - minY) * r));
      if (chave !== pocasEm) {
        pecas.pocas.abrir();
        placa.ligar(0, pecas.cena);
        placa.usar(chuva!.pocas, { ...comum, uVw: cx, uF: agua, uOr: or });
        triangulo();
        pocasEm = chave;
      }
    }

    if (comArcano) { g.activeTexture(g.TEXTURE3); pintarVista(dt); placa.ligar(3, pecas.vista); }
    placa.ligar(0, pecas.cena); placa.ligar(1, pecas.arDaChuva.t); placa.ligar(2, pecas.pocas.t);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.viewport(0, 0, L, A);
    g.clearColor(0, 0, 0, 0);
    g.clear(g.COLOR_BUFFER_BIT);
    g.enable(g.BLEND);
    g.enable(g.SCISSOR_TEST);
    g.scissor(x0, A - y1, x1 - x0, y1 - y0);
    pintada = true;

    const ds = discos();
    // Degrau de zoom: gota e cristal ficam do tamanho em que foram desenhados.
    const uG = 2 ** Math.round(-Math.log2(kd));
    const colunas = Math.ceil((camera.largura * Math.SQRT2 + 90) / 120), linhas = Math.ceil((camera.altura * Math.SQRT2 + 90) / 116);
    const uTi = [colunas * 120, linhas * 116], porArea = uTi[0] * uTi[1] / AREA;
    const particula: Record<string, Valor> = {
      ...comum, uG, uTi, uZ: e * uG, uH: A, uC: [(cx[0] + cx[2] / 2) / uG, (cx[1] + cx[3] / 2) / uG],
    };
    const chover = (p: Programa, extra: Record<string, Valor>, n: number) => {
      placa!.usar(p, { ...particula, ...extra });
      g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, n);
    };
    // Do chão para o alto: poças, nevoeiro, gotas e cristais.
    if (comChuva) {
      placa.usar(chuva!.chao, { ...comum, uCor: [0.012, 0.04, 0.07, 0.1 + 0.34 * f], uOn: chove, uCl: clarear(dt, f > 0.9), uF: f, uT: relogio, uPo: comPocas ? 1 : 0, uOr: or });
      triangulo();
    }
    if (comArcano) {
      const n = nevoeiro!;
      placa.ligar(1, pecas.arArcano.t);
      placa.usar(arcana!.junta, {
        // Com chuva, o chão já está escurecido: a sombra da nuvem entra pela metade.
        ...comum, uCor: [0.045, 0.03, 0.13, (0.16 + 0.3 * fa) * Math.min(1.15, 0.45 + 0.55 * n[0]) * (1 - 0.5 * chove)], uSo: [16, 23, 1.15 * Math.min(1.1, n[0])],
        uOn: arcano, uFe: n[3], uVa: Math.max(0.26, Math.min(0.85, 1.18 - 1.12 * n[2])),
      });
      triangulo();
    }
    if (comChuva) {
      daChuva += dt * (1 + 0.55 * f);
      const tk = new Float32Array(72), nt = Math.min(24, ds.length);
      for (let i = 0; i < nt; i++) tk.set([v[0] + ds[i][0] / kd, v[1] + ds[i][1] / kd, ds[i][2] / kd], i * 3);
      const o = { uF: f, uT: daChuva, uL: chove, uPo: comPocas ? 1 : 0, uMc: [colunas, linhas], uTk: tk, uNt: nt };
      const n = Math.round((520 + 10300 * f ** 1.5) * porArea);
      chover(chuva!.onda, o, n); chover(chuva!.respingo, o, n); chover(chuva!.fio, o, n);
    }
    if (comArcano && cristais > 1) {
      daNeve += dt * (3.3 + 5.2 * fa);
      const o = { uF: fa, uT: daNeve, uL: arcano * 0.62, uW: [0.8 * vento, -0.6 * vento] }, qt = Math.round(cristais * porArea);
      chover(arcana!.noChao, o, qt); chover(arcana!.cristal, o, qt);
    }
    tingirTokens(ds, z);
    return true;
  }

  function quadro(agora: number) {
    raf = 0;
    const passou = antes ? agora - antes : 16;
    antes = agora;
    desenhei = true;
    avisoDeQuadro.port2.postMessage(0);
    const vivo = desenhar(calmo.matches ? 0 : Math.min(0.1, passou / 1000));
    // Placa sem fôlego: menos nitidez, mesma animação.
    if (vivo && passou < 200) {
      lento = lento * 0.95 + passou * 0.05;
      if (++quadros > 90 && lento > 30 && nitidez > 0.5) { nitidez = Math.max(0.5, nitidez * 0.8); quadros = 0; }
    }
    if (vivo && !(calmo.matches && prontos())) raf = requestAnimationFrame(quadro);
    else antes = 0;
  }
  const prontos = () => Object.values({ ...chuva, ...arcana } as Record<string, Programa>).every((p) => !!p.u);
  function acordar() { if (!parado && !raf) raf = requestAnimationFrame(quadro); }
  const aoMudarCalma = () => acordar();
  calmo.addEventListener("change", aoMudarCalma);

  return {
    receber(nova: CenaDoClima) {
      const a = cena;
      if (!a || a.caixa !== nova.caixa || a.cobertas !== nova.cobertas) cenaSuja = true;
      if (!a || a.caixa !== nova.caixa || a.vista !== nova.vista) vistaPintada.sujar();
      cena = nova;
      if (nova.clima || chove > 0 || arcano > 0) acordar();
    },
    /** Objeto novo, movido ou apagado: refaz a silhueta depois que o mapa o desenhou. */
    objetosMudaram() { cenaSuja = true; if (chove > 0 || arcano > 0) acordar(); },
    enquadrar(nova: CameraDaTela) {
      camera = nova;
      if (!cena?.clima && chove <= 0 && arcano <= 0) return;
      // Se o quadro desta vez já saiu com a câmera antiga, refaz agora: o chão não pode escorregar.
      if (desenhei) desenhar(0); else acordar();
    },
    parar() {
      parado = true;
      cancelAnimationFrame(raf);
      calmo.removeEventListener("change", aoMudarCalma);
      tela.removeEventListener("webglcontextlost", perdeu);
      tela.removeEventListener("webglcontextrestored", voltou);
      avisoDeQuadro.port1.close();
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
