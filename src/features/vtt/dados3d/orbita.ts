/**
 * ÓRBITA: a cena dos dados na mão. Segurando, eles giram em volta do token,
 * cada um com seu rastro, e com a força cheia o rastro fecha um anel. Ao
 * soltar, cada dado sai pela tangente, um atrás do outro, e a mesma cena
 * segue com a física até eles pararem: sem trocar de desenho no meio.
 *
 * Nas outras telas a volta é refeita em torno do token de lá, e o
 * lançamento repete o movimento gravado de quem rolou.
 *
 * Uma cena só por tela, reaproveitada: montar o desenho a cada rolagem
 * travaria o começo do gesto.
 */
import * as THREE from "three";
import * as CANNON from "cannon-es";
import { TRIS_PER_FACE, buildDieModel, centroDoDadoDeSobrecarga, topFaceValue, type DieModel, type GravadorDaArena } from "./ArenaDados";
import { criarHalo, criarVisualEstilizado, montarCenarioEstilizado, type EstiloDado } from "./estilosDado";
import { CARGA_MAX_MS, parametrosDeLancamento } from "./lancamento";
import type { DadoNaMao, LugarDaMao } from "./maoDeDados";
import type { Pose, Reproducao } from "./transmissao";

const ESCALA = 1.3, RAIO = 0.88 * ESCALA, PPU_MAX = 54, INCLINACAO = THREE.MathUtils.degToRad(15), COS = Math.cos(INCLINACAO), SEN = Math.sin(INCLINACAO), VOLTA = Math.PI * 2;
/** Quanto a tela de quem assiste leva para passar da roda dela ao caminho gravado. */
const EMENDA_S = .5;
/** Voltas por segundo em torno do token, conforme a força. */
const voltas = (f: number) => .6 + f;
/** Pontos de cada rastro, e altura da volta sobre a mesa. */
const PONTOS = 130, ALTURA = 0.9;
/** Espaço da mesa em que os dados caem: acima da faixa da troca e da barra. */
const BORDA = { lado: 4, topo: 40, baixo: 296 };

const ate1 = (v: number) => Math.max(0, Math.min(1, v));
const chega = (k: number) => 1 - (1 - k) ** 3;
const suave = (k: number) => k * k * (3 - 2 * k);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const entre = (v: number, a: number, b: number) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), v));
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Sorteio do navegador, como na arena comum: é daqui que sai a posição de largada. */
const sorte = (a: number, b: number) => a + (b - a) * (crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32);

interface Rastro { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; pontos: { p: THREE.Vector3; t: number }[]; cor: THREE.Color }
interface Peca {
  dado: DadoNaMao; modelo: DieModel; visual: ReturnType<typeof criarVisualEstilizado>; halo: ReturnType<typeof criarHalo>; centro: CANNON.Vec3;
  brilhos: { m: THREE.MeshStandardMaterial; base: number }[]; chao: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; rastro: Rastro;
  lugar: THREE.Vector3; giro: THREE.Vector3; angulo: number; tamanho: number; luz: number; batida: number;
  // Lançamento: ângulo e velocidade de saída, demora, arco que sobra e giro no ar.
  sai: number; veloz: number; demora: number; resto: number; angulo0: number; giroNoAr: THREE.Vector3;
  corpo?: CANNON.Body; tamanho0: number; solto: number; desvio: THREE.Vector3; embalo: THREE.Vector3; giro0: THREE.Quaternion;
}
type Modo = "" | "mao" | "volta" | "solta" | "voo" | "repete" | "lido";

export interface LanceDaMao { dados: readonly { sobrecarga?: boolean }[]; forca: number; gravar?: (meiaX: number, meiaZ: number, estilo: EstiloDado) => GravadorDaArena | null; aoParar: (faces: number[]) => void }
export type Orbita = ReturnType<typeof criarOrbita>;

/** Meia arena desta tela, nas unidades da física. */
export function meiaArena(largura: number, altura: number): { meiaX: number; meiaZ: number } {
  const ppu = Math.min(PPU_MAX, Math.max(1, Math.min(largura, altura)) / 8);
  return { meiaX: largura / 2 / ppu, meiaZ: altura / 2 / ppu / COS };
}

function degrade(largura: number, altura: number, pintar: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = largura; c.height = altura;
  pintar(c.getContext("2d")!);
  return new THREE.CanvasTexture(c);
}

export function criarOrbita() {
  const parado = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }), tela = renderer.domElement;
  renderer.setClearColor(0, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  Object.assign(tela.style, { display: "block", width: "100%", height: "100%" });
  const cena = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200), olhar = v3(0, -COS, -SEN);
  camera.up.set(0, 0, -1); camera.position.set(0, 100 * COS, 100 * SEN); camera.lookAt(0, 0, 0);
  const cenario = montarCenarioEstilizado(renderer, cena, "#00d4ff");
  const sombra = new THREE.ShadowMaterial({ opacity: 0 }), piso = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sombra);
  piso.rotation.x = -Math.PI / 2; piso.receiveShadow = true; cena.add(piso);

  let W = 1, H = 1, ppu = PPU_MAX, meia: { meiaX: number; meiaZ: number } | null = null;
  const ajustar = () => {
    W = Math.max(1, tela.parentElement?.clientWidth || window.innerWidth); H = Math.max(1, tela.parentElement?.clientHeight || window.innerHeight);
    ppu = Math.min(PPU_MAX, Math.min(W, H) / 8);
    // A mesa de quem rolou cabe inteira nesta tela.
    if (meia) ppu = Math.min(ppu, W / (2 * meia.meiaX), H / (2 * meia.meiaZ * COS));
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(W, H, false);
    const hx = W / 2 / ppu, hv = H / 2 / ppu;
    camera.left = -hx; camera.right = hx; camera.top = hv; camera.bottom = -hv; camera.updateProjectionMatrix();
    cenario.ajustar(hx, hv / COS); piso.scale.set(hx * 2, (hv / COS) * 2, 1);
  };
  const noMundo = (x: number, y: number, alt = 0) => v3((x - W / 2) / ppu, alt, ((y - H / 2) / ppu + alt * SEN) / COS);
  const desenhar = () => renderer.render(cena, camera);

  // ── Rastro: fita voltada para a câmera, mais larga e clara perto do dado.
  // A luz leva a própria opacidade: cor somada com alfa zero some em telas de cor ampla.
  const fita = degrade(4, 64, (g) => {
    const q = g.createLinearGradient(0, 0, 0, 64);
    for (const [k, a] of [[0, 0], [.22, .1], [.42, .42], [.5, 1], [.58, .42], [.78, .1], [1, 0]]) q.addColorStop(k, `rgba(255,255,255,${a})`);
    g.fillStyle = q; g.fillRect(0, 0, 4, 64);
  });
  const escuro = degrade(128, 128, (g) => {
    const q = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    q.addColorStop(0, "rgba(0,4,8,.78)"); q.addColorStop(.45, "rgba(0,4,8,.42)"); q.addColorStop(1, "rgba(0,4,8,0)");
    g.fillStyle = q; g.fillRect(0, 0, 128, 128);
  });
  const novoRastro = (cor: string): Rastro => {
    const geo = new THREE.BufferGeometry(), uv = new Float32Array(PONTOS * 4), indice: number[] = [];
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(PONTOS * 6), 3));
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(PONTOS * 8), 4));
    for (let i = 0; i < PONTOS; i++) {
      uv.set([.5, 0, .5, 1], i * 4);
      if (i < PONTOS - 1) indice.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); geo.setIndex(indice); geo.setDrawRange(0, 0);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: fita, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    mesh.frustumCulled = false; mesh.renderOrder = -1; cena.add(mesh);
    return { mesh, pontos: [], cor: new THREE.Color(cor) };
  };
  const pintarRastro = (q: Rastro, t: number, vida: number, largura: number, luz: number) => {
    q.pontos = q.pontos.filter((a) => t - a.t < vida).slice(-PONTOS);
    const geo = q.mesh.geometry, P = geo.attributes.position as THREE.BufferAttribute, C = geo.attributes.color as THREE.BufferAttribute, n = q.pontos.length;
    geo.setDrawRange(0, Math.max(0, n - 1) * 6);
    for (let i = 0; i < n; i++) {
      const k = 1 - (t - q.pontos[i].t) / vida, lado = v3().subVectors(q.pontos[Math.min(n - 1, i + 1)].p, q.pontos[Math.max(0, i - 1)].p).cross(olhar);
      if (lado.lengthSq() > 1e-9) lado.normalize().multiplyScalar(largura * (.25 + .75 * k) * .5);
      const p = q.pontos[i].p.clone().addScaledVector(olhar, 1.25), alfa = Math.min(1, luz * k ** .75), claro = .22 * k ** 5;
      const r = mix(q.cor.r, 1, claro), g = mix(q.cor.g, 1, claro), b = mix(q.cor.b, 1, claro);
      P.setXYZ(i * 2, p.x + lado.x, p.y + lado.y, p.z + lado.z); P.setXYZ(i * 2 + 1, p.x - lado.x, p.y - lado.y, p.z - lado.z);
      C.setXYZW(i * 2, r, g, b, alfa); C.setXYZW(i * 2 + 1, r, g, b, alfa);
    }
    P.needsUpdate = C.needsUpdate = true;
  };
  const marcar = (p: Peca, onde: THREE.Vector3, t: number) => { if (!quieto) p.rastro.pontos.push({ p: onde.clone(), t }); };

  // ── Anel que acende no chão quando a força enche
  const aneis: { m: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>; t: number; de: number; para: number }[] = [];
  const anel = (p: THREE.Vector3, de: number, para: number) => {
    const m = new THREE.Mesh(new THREE.RingGeometry(.955, 1, 72), new THREE.MeshBasicMaterial({ color: "#ffd9a8", transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(p.x, .02, p.z); m.renderOrder = -2; cena.add(m); aneis.push({ m, t: 0, de, para });
  };
  const andarAneis = (dt: number) => {
    for (let i = aneis.length; i--;) {
      const q = aneis[i], k = ate1((q.t += dt) / .26);
      q.m.scale.setScalar(mix(q.de, q.para, chega(k))); q.m.material.opacity = .7 * (1 - k) ** 1.4;
      if (k >= 1) { cena.remove(q.m); q.m.geometry.dispose(); q.m.material.dispose(); aneis.splice(i, 1); }
    }
  };

  // ── Estado de uma rolagem
  let pecas: Peca[] = [], modo: Modo = "", carga = 0, cheio = 0, quieto = false, comeco = 0, antes = 0, raf = 0, mundo: CANNON.World | null = null, material: CANNON.Material;
  let desde = 0, lugar: () => LugarDaMao | null = () => null, cx = 0, cy = 0, raioDoToken = 22, raioDaVolta = 1, ritmo = 0, estilo: EstiloDado = "metal";
  let canto = { a: v3(), b: v3() }, lance = { t0: 0, T: .1, v0: 0, v1: 0, R0: 1, R1: 1, forca: 0 }, gravador: GravadorDaArena | null = null, aoParar: ((faces: number[]) => void) | null = null;
  let noAr = 0, estaveis = 0, repete: Reproducao | null = null, msRepete = 0, aoSumir: (() => void) | null = null;

  const limpar = () => {
    cancelAnimationFrame(raf); raf = 0;
    for (const p of pecas) {
      cena.remove(p.visual.group, p.halo.mesh, p.chao, p.rastro.mesh);
      p.visual.descartar(); p.halo.descartar(); p.modelo.geo.dispose(); p.chao.geometry.dispose(); p.chao.material.dispose(); p.rastro.mesh.geometry.dispose(); p.rastro.mesh.material.dispose();
    }
    pecas = []; andarAneis(9);
    mundo = null; modo = ""; aoParar = null; gravador = null; repete = null; aoSumir = null;
    desenhar();
  };
  const girar = (p: Peca, dt: number) => {
    const a = p.giro.length() * dt;
    if (a > 1e-6) p.visual.group.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(p.giro.clone().normalize(), a));
  };
  /** Põe o dado no lugar, com a sombra dele no mapa enquanto está no ar. */
  const por = (p: Peca, x: number, y: number, z: number, tamanho: number, sombraDaMao = 1) => {
    p.visual.group.position.set(x, y, z); p.visual.group.scale.setScalar(tamanho);
    for (const q of p.brilhos) q.m.emissiveIntensity = q.base + p.batida * .5;
    p.chao.position.set(x + y * .22, .01, z + y * .3); p.chao.scale.setScalar(tamanho * (1 + y * .06));
    p.chao.material.opacity = sombraDaMao * Math.max(.25, .85 - y * .14);
  };
  const acharToken = () => {
    const l = lugar();
    if (!l) return;
    cx = entre(l.x, Math.min(110, W / 2), Math.max(W - 110, W / 2)); cy = entre(l.y, Math.min(110, H / 2), Math.max(H - 120, H / 2)); raioDoToken = entre(l.raio, 18, 96);
  };
  const rumo = () => { const { a, b } = canto, m = noMundo(cx, cy); return Math.atan2((a.z + b.z) / 2 + 1 - m.z, (a.x + b.x) / 2 - m.x); };
  const larguraDoRastro = (f: number) => .62 + .12 * f, vidaDoRastro = (f: number) => 260 + 80 * f;

  // ── Segurando
  const orbitar = (dt: number, agora: number) => {
    acharToken();
    const nova = ate1((agora - desde) / CARGA_MAX_MS);
    const e = chega(ate1((agora - comeco) / 180)), v = quieto ? .4 : voltas(nova) * (.35 + .65 * e);
    const R = (raioDoToken + 44) / ppu * mix(.3, 1, e) * (1 + .1 * Math.sin(Math.PI * ate1(nova * 1.4)) - .06 * nova), de = ritmo ? raioDaVolta : R, n = Math.max(1, Math.ceil(dt * 300));
    if (carga < 1 && nova >= 1) { cheio = 1; if (!quieto) anel(noMundo(cx, cy), R, R * 1.4); }
    carga = nova;
    for (const p of pecas) {
      for (let i = 1; i <= n; i++) {
        p.angulo += v * VOLTA * dt / n;
        const q = noMundo(cx, cy, ALTURA), Ri = mix(de, R, i / n);
        q.x += Ri * Math.cos(p.angulo); q.z += Ri * Math.sin(p.angulo); p.lugar.copy(q); marcar(p, q, agora - dt * 1000 * (1 - i / n));
      }
      p.giro.set(Math.cos(p.angulo), .25, Math.sin(p.angulo)).multiplyScalar(-(1.5 + 7 * carga)); girar(p, dt);
      p.tamanho = mix(.34, .5 + .03 * carga, e); p.luz = (.6 + .4 * carga + cheio * .4) * e;
      por(p, p.lugar.x, p.lugar.y, p.lugar.z, p.tamanho); pintarRastro(p.rastro, agora, vidaDoRastro(carga), larguraDoRastro(carga), p.luz);
    }
    ritmo = v * VOLTA; raioDaVolta = R;
  };

  // ── Lançando
  const abrirMundo = () => {
    material = new CANNON.Material("dado");
    const mesa = new CANNON.Material("mesa"), resolve = new CANNON.GSSolver();
    resolve.iterations = 16;
    mundo = new CANNON.World({ gravity: new CANNON.Vec3(0, -12.5, 0) }); mundo.allowSleep = true; mundo.solver = resolve;
    mundo.addContactMaterial(new CANNON.ContactMaterial(material, mesa, { friction: .52, restitution: .28 }));
    mundo.addContactMaterial(new CANNON.ContactMaterial(material, material, { friction: .38, restitution: .34 }));
    const plano = (x: number, z: number, normal: CANNON.Vec3) => {
      const q = new CANNON.Body({ mass: 0, material: mesa });
      q.addShape(new CANNON.Plane()); q.quaternion.setFromVectors(new CANNON.Vec3(0, 0, 1), normal); q.position.set(x, 0, z); mundo!.addBody(q);
    };
    const { a, b } = canto;
    plano(0, 0, new CANNON.Vec3(0, 1, 0)); plano(a.x, 0, new CANNON.Vec3(1, 0, 0)); plano(b.x, 0, new CANNON.Vec3(-1, 0, 0)); plano(0, a.z, new CANNON.Vec3(0, 0, 1)); plano(0, b.z, new CANNON.Vec3(0, 0, -1));
  };
  /** O dado deixa a roda no ponto em que já ia na direção certa, na velocidade em que girava. */
  const largar = (p: Peca, sobra: number, agora: number) => {
    const { a, b } = canto, R = RAIO + .06, g = p.visual.group;
    p.lugar.x += Math.cos(p.sai) * p.veloz * sobra; p.lugar.z += Math.sin(p.sai) * p.veloz * sobra; marcar(p, p.lugar, agora);
    g.position.copy(p.lugar);
    const q = p.corpo = new CANNON.Body({ mass: 1, material, linearDamping: .22, angularDamping: .24, allowSleep: true, sleepSpeedLimit: .14, sleepTimeLimit: .55, collisionFilterGroup: 2, collisionFilterMask: 1 });
    q.addShape(p.modelo.shape, p.centro);
    q.quaternion.set(g.quaternion.x, g.quaternion.y, g.quaternion.z, g.quaternion.w);
    const solido = v3(entre(g.position.x, a.x + R, b.x - R), Math.max(R + .1, g.position.y), entre(g.position.z, a.z + R, b.z - R)), fora = q.quaternion.vmult(p.centro);
    q.position.set(solido.x - fora.x, solido.y - fora.y, solido.z - fora.z);
    p.desvio.copy(g.position).sub(solido); p.tamanho0 = p.tamanho; p.solto = 0;
    q.velocity.set(Math.cos(p.sai) * p.veloz, .8 + 1.7 * lance.forca, Math.sin(p.sai) * p.veloz); q.angularVelocity.set(p.giro.x, p.giro.y, p.giro.z); p.halo.mesh.visible = true;
    // O desenho segue a posição interpolada: sem isto o dado anda ora um, ora três passos da física por quadro.
    const adianta = 1 / 120 - mundo!.accumulator;
    q.previousPosition.copy(q.position); q.interpolatedPosition.copy(q.position); q.previousQuaternion.copy(q.quaternion); q.interpolatedQuaternion.copy(q.quaternion);
    q.position.x += q.velocity.x * adianta; q.position.z += q.velocity.z * adianta; mundo!.addBody(q);
    q.addEventListener("collide", (ev: { contact: CANNON.ContactEquation }) => { const v = Math.abs(ev.contact.getImpactVelocityAlongNormal()); if (v > 3) p.batida = Math.max(p.batida, ate1(v / 18)); });
  };
  /** Quanto a roda andou desde que soltou: parte da velocidade de agora, chega à de saída e completa o que falta sem tranco. */
  const andou = (p: Peca, t: number) => {
    const { T, v0, v1 } = lance, u = Math.min(t, T);
    return v0 * u + (v1 - v0) * u * u / (2 * T) + v1 * Math.max(0, t - T) + p.resto * suave(ate1(t / p.demora));
  };
  const fechoDaVolta = (p: Peca, agora: number, dt: number) => {
    const t = (agora - lance.t0) / 1000, ate = Math.min(t, p.demora), t1 = Math.max(0, t - dt), n = Math.max(1, Math.ceil(dt * 400));
    for (let i = 1; i <= n; i++) {
      const tt = mix(t1, ate, i / n), R = mix(lance.R0, lance.R1, suave(ate1(tt / lance.T))), q = noMundo(cx, cy, ALTURA);
      p.angulo = p.angulo0 + andou(p, tt); q.x += R * Math.cos(p.angulo); q.z += R * Math.sin(p.angulo); p.lugar.copy(q); marcar(p, q, agora - (t - tt) * 1000);
    }
    p.giro.lerp(p.giroNoAr, 1 - Math.exp(-9 * dt)); girar(p, dt); por(p, p.lugar.x, p.lugar.y, p.lugar.z, p.tamanho);
    p.luz += (.75 + .45 * lance.forca - p.luz) * (1 - Math.exp(-14 * dt)); pintarRastro(p.rastro, agora, vidaDoRastro(lance.forca), larguraDoRastro(lance.forca), p.luz);
    if (t >= p.demora) largar(p, t - p.demora, agora);
  };
  const cair = (agora: number, dt: number) => {
    // Quem sai muito junto se afasta aos poucos antes de poder bater um no outro.
    for (let i = 0; i < pecas.length; i++) for (let j = i + 1; j < pecas.length; j++) {
      const p = pecas[i].corpo, q = pecas[j].corpo;
      if (!p || !q || (p.collisionFilterMask === 3 && q.collisionFilterMask === 3)) continue;
      const dx = q.position.x - p.position.x, dz = q.position.z - p.position.z, d = Math.hypot(dx, dz) || 1e-3, falta = 2 * RAIO + .08 - d;
      if (falta <= 0) continue;
      const e = Math.min(1, 26 * falta * dt) / d;
      p.velocity.x -= dx * e; p.velocity.z -= dz * e; q.velocity.x += dx * e; q.velocity.z += dz * e;
    }
    for (const { corpo: p } of pecas) if (p && p.collisionFilterMask !== 3
      && pecas.every(({ corpo: q }) => q && (q === p || Math.hypot(q.position.x - p.position.x, q.position.z - p.position.z) >= 2 * RAIO))) p.collisionFilterMask = 3;
    // Num punhado grande, quem não achou espaço em um segundo passa a bater assim mesmo.
    if (noAr > 1) for (const { corpo } of pecas) if (corpo) corpo.collisionFilterMask = 3;
    mundo!.step(1 / 120, dt, 8);
    for (const p of pecas) {
      if (!p.corpo) { fechoDaVolta(p, agora, dt); continue; }
      p.solto += dt;
      const q = p.corpo, k = 1 - chega(ate1(p.solto / .26)), o = q.interpolatedPosition, r = q.interpolatedQuaternion, c = r.vmult(p.centro);
      if (p.solto > 1) q.angularDamping = q.linearDamping = Math.min(.95, .24 + (p.solto - 1) * .45);
      p.visual.group.quaternion.set(r.x, r.y, r.z, r.w);
      por(p, o.x + c.x + p.desvio.x * k, o.y + c.y + p.desvio.y * k, o.z + c.z + p.desvio.z * k, mix(1, p.tamanho0, k), k);
      rastrearVoo(p, o.x + c.x, o.y + c.y, o.z + c.z, k, p.solto - .25, agora);
    }
    return pecas.every((p) => p.corpo && p.solto > .3);
  };
  const rastrearVoo = (p: Peca, x: number, y: number, z: number, k: number, passou: number, agora: number) => {
    const halo = p.halo.mesh.material as THREE.MeshBasicMaterial;
    p.halo.seguir(x, y, z); halo.opacity = halo.opacity * (1 - k) + p.batida * .55;
    marcar(p, p.visual.group.position, agora); pintarRastro(p.rastro, agora, mix(vidaDoRastro(lance.forca), 320, 1 - k), mix(larguraDoRastro(lance.forca), 1.3, 1 - k), p.luz * ate1(1 - passou / .7));
  };

  // ── Repetindo o lançamento de outra pessoa
  const repetir = (agora: number, dt: number): number[] | null => {
    const r = repete!;
    msRepete = Math.min(msRepete + dt * 1000, r.duracao);
    const s = (agora - lance.t0) / 1000, u = ate1(s / EMENDA_S), k = 1 - suave(u), m = u * (1 - u) ** 2, cresce = 1 - chega(ate1((s - .2) / .4));
    r.poses(msRepete).forEach(([x, y, z, qx, qy, qz, qw], i) => {
      const p = pecas[i];
      p.visual.group.quaternion.set(qx, qy, qz, qw);
      if (k > 0) p.visual.group.quaternion.slerp(p.giro0, k);
      const { desvio: d, embalo: e } = p;
      por(p, x + d.x * k + e.x * m, y + d.y * k + e.y * m, z + d.z * k + e.z * m, mix(1, p.tamanho0, cresce), cresce);
      rastrearVoo(p, x, y, z, cresce, s - .6, agora);
    });
    return r.facesSeAcabou(msRepete, performance.now());
  };

  const poses = (): Pose[] => pecas.map(({ visual: { group: { position: p, quaternion: q } } }) => [p.x, p.y, p.z, q.x, q.y, q.z, q.w]);
  const parar = (faces: number[]) => {
    modo = "lido"; raf = 0; andarAneis(9);
    pecas.forEach((p, i) => { p.batida = 0; const g = p.visual.group.position; por(p, g.x, g.y, g.z, 1, 0); p.halo.seguir(g.x, g.y, g.z); p.rastro.mesh.geometry.setDrawRange(0, 0); if (faces[i] !== undefined) p.visual.destacar(faces[i]); });
    desenhar();
    const f = aoParar; aoParar = null; f?.(faces);
  };
  const passo = (agora: number) => {
    // `agora` é do início do quadro e pode ser anterior a `antes` quando montar a cena demorou.
    const dt = Math.max(0, Math.min((agora - antes) / 1000, .05));
    antes = Math.max(antes, agora);
    cheio = Math.max(0, cheio - dt / .28); for (const p of pecas) p.batida *= Math.exp(-9 * dt);
    if (modo === "mao") orbitar(dt, antes);
    else if (modo === "volta") {
      const k = ate1((antes - comeco) / 150);
      tela.style.opacity = String(1 - chega(k));
      if (k >= 1) { const f = aoSumir; limpar(); f?.(); return; }
    } else if (modo === "repete") {
      sombra.opacity = .42 * ate1((antes - lance.t0) / 400);
      const faces = repetir(antes, dt);
      if (faces) return parar(faces);
    } else if (modo === "solta" || modo === "voo") {
      if (modo === "solta") {
        for (const p of pecas) if (!p.corpo) fechoDaVolta(p, antes, dt);
        if (pecas.some((p) => p.corpo)) modo = "voo";
      } else {
        noAr += dt; sombra.opacity = .42 * ate1(noAr / .22);
        const juntos = cair(antes, dt);
        estaveis = juntos && pecas.every(({ corpo }) => corpo!.velocity.lengthSquared() < .02 && corpo!.angularVelocity.lengthSquared() < .03) ? estaveis + 1 : 0;
      }
      if (estaveis > 8 || noAr > 7) {
        const faces = pecas.map((p) => topFaceValue(p.modelo.faces, p.corpo!.quaternion, p.dado.lados));
        // O desenho termina na pose exata em que a face foi lida.
        for (const p of pecas) { const q = p.corpo!, c = q.quaternion.vmult(p.centro); p.visual.group.quaternion.set(q.quaternion.x, q.quaternion.y, q.quaternion.z, q.quaternion.w); p.visual.group.position.set(q.position.x + c.x, q.position.y + c.y, q.position.z + c.z); }
        gravador?.parou(antes - lance.t0, poses(), faces);
        return parar(faces);
      }
      gravador?.quadro(antes - lance.t0, poses);
    }
    andarAneis(dt); desenhar(); raf = requestAnimationFrame(passo);
  };

  const novaPeca = (dado: DadoNaMao, angulo: number): Peca => {
    const modelo = buildDieModel(dado.lados, ESCALA), visual = criarVisualEstilizado(modelo.geo, dado.lados, TRIS_PER_FACE[dado.lados] ?? 1, dado.cor, dado.brasa ? "brasa" : estilo === "atual" ? "metal" : estilo);
    const halo = criarHalo(dado.cor, RAIO * 3.4), brilhos: Peca["brilhos"] = [];
    visual.group.quaternion.setFromEuler(new THREE.Euler(sorte(0, VOLTA), sorte(0, VOLTA), sorte(0, VOLTA)));
    visual.group.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      for (const q of (Array.isArray(m) ? m : m ? [m] : []) as THREE.MeshStandardMaterial[]) {
        if (!q.emissive) continue;
        if (q.emissive.getHex() === 0) { q.emissive.set(dado.cor); q.emissiveIntensity = 0; }
        brilhos.push({ m: q, base: q.emissiveIntensity });
      }
    });
    halo.mesh.visible = false;
    const chao = new THREE.Mesh(new THREE.PlaneGeometry(120 / PPU_MAX, 120 / PPU_MAX), new THREE.MeshBasicMaterial({ map: escuro, transparent: true, depthWrite: false, toneMapped: false }));
    chao.rotation.x = -Math.PI / 2; chao.renderOrder = -3; cena.add(visual.group, halo.mesh, chao);
    return { dado, modelo, visual, halo, brilhos, chao, centro: new CANNON.Vec3(), rastro: novoRastro(dado.cor), lugar: v3(), giro: v3(), angulo, tamanho: .5, luz: 0, batida: 0,
      sai: 0, veloz: 0, demora: 0, resto: 0, angulo0: 0, giroNoAr: v3(), tamanho0: .5, solto: 0, desvio: v3(), embalo: v3(), giro0: new THREE.Quaternion() };
  };

  /** Tira os dados da mão. `ha`: há quanto tempo o botão está apertado. */
  const pegar = (host: HTMLElement, dados: readonly DadoNaMao[], op: { onde: () => LugarDaMao | null; estilo: EstiloDado; ha: number; meia?: { meiaX: number; meiaZ: number } }) => {
    limpar(); host.appendChild(tela); tela.style.opacity = "1";
    meia = op.meia ?? null; estilo = op.estilo; quieto = parado(); ajustar();
    lugar = op.onde; carga = cheio = ritmo = noAr = estaveis = 0; sombra.opacity = 0; modo = "mao"; comeco = antes = performance.now(); desde = comeco - op.ha;
    acharToken();
    canto = { a: noMundo(BORDA.lado, BORDA.topo), b: noMundo(W - BORDA.lado, Math.max(H * .6, H - BORDA.baixo)) };
    const angulo = rumo() - Math.PI / 2 - sorte(1, 1.5);
    pecas = dados.map((d, i) => novaPeca(d, angulo + i * VOLTA / dados.length));
    orbitar(0, comeco); desenhar(); raf = requestAnimationFrame(passo);
  };
  const lancar = ({ dados, forca, gravar, aoParar: fim }: LanceDaMao) => {
    if (modo !== "mao") return false;
    const n = pecas.length, f = ate1(forca), R1 = (raioDoToken + 44) / ppu, lancamento = parametrosDeLancamento(f), v1 = lancamento.velocidadeHorizontal * 1.1 / R1, abre = n > 1 ? mix(.5, .16, f) : 0;
    const giroMax = lancamento.velocidadeAngularMax * .6, rota = rumo() + sorte(-.2, .2);
    const falta = (p: Peca, an: number) => ((an - Math.PI / 2 - p.angulo) % VOLTA + VOLTA) % VOLTA;
    // O dado mais perto da saída vai na frente; os outros completam a volta e saem logo atrás, um pouco abertos.
    let primeiro = 0, menor = 99;
    pecas.forEach((p, i) => { let a = falta(p, rota + abre / 2); if (a < .3) a += VOLTA; if (a < menor) { menor = a; primeiro = i; } });
    const T = Math.max(.05, Math.min(.32, 2 * menor / (ritmo + v1))), intervalo = Math.min(.55, 1.1 / Math.max(1, n - 1));
    pecas.forEach((p, i) => {
      const o = (primeiro - i + n) % n, base = (ritmo + v1) / 2 * T;
      p.sai = rota + abre / 2 - (o ? abre * o / (n - 1) : 0); p.angulo0 = p.angulo;
      let arco = o ? falta(p, p.sai) : menor;
      while (o && arco < menor + .6) arco += VOLTA;
      const D = o ? Math.min(intervalo * o, Math.max(.05, (arco - base) / v1)) : 0;
      p.veloz = v1 * R1 * (o ? .95 : 1.05); p.demora = T + D; p.resto = arco - base - v1 * D;
      p.giroNoAr.set(Math.sin(p.sai) * giroMax * sorte(.6, 1) + sorte(-giroMax, giroMax) * .3, sorte(-giroMax, giroMax) * .4, -Math.cos(p.sai) * giroMax * sorte(.6, 1) + sorte(-giroMax, giroMax) * .3);
      if (dados[i]?.sobrecarga && p.dado.lados === 10) p.centro.copy(centroDoDadoDeSobrecarga(p.modelo, ESCALA));
    });
    abrirMundo();
    lance = { t0: antes, T, v0: ritmo, v1, R0: raioDaVolta, R1, forca: f }; aoParar = fim; modo = "solta";
    gravador = gravar?.(W / 2 / ppu, H / 2 / ppu / COS, estilo) ?? null;
    return true;
  };
  /** O lançamento gravado de outra pessoa começa de onde os dados estão nesta tela. */
  const reproduzir = (r: Reproducao, fim: (faces: number[]) => void) => {
    if (modo !== "mao") return false;
    if (!meia) { meia = r.mesa; ajustar(); acharToken(); orbitar(0, antes); }
    repete = r; msRepete = r.inicio; aoParar = fim; lance = { ...lance, t0: antes, forca: carga }; modo = "repete";
    const logo = r.poses(msRepete + 50);
    r.poses(msRepete).forEach(([x, y, z], i) => {
      const p = pecas[i], g = p.visual.group, v = ritmo * raioDaVolta, [x1, y1, z1] = logo[i];
      p.desvio.set(g.position.x - x, g.position.y - y, g.position.z - z);
      // Sai da roda na direção em que já ia e só depois entra no caminho gravado: sem isto o rastro faz uma quina.
      p.embalo.set(-Math.sin(p.angulo) * v - (x1 - x) / .05, -(y1 - y) / .05, Math.cos(p.angulo) * v - (z1 - z) / .05).multiplyScalar(EMENDA_S);
      p.giro0.copy(g.quaternion); p.tamanho0 = p.tamanho; p.halo.mesh.visible = true; });
    return true;
  };
  const guardar = (sumiu: () => void) => { if (modo !== "mao") { sumiu(); return; } modo = "volta"; comeco = performance.now(); aoSumir = sumiu; };
  /** O dado que valeu pulsa e o outro quase some. */
  const escolher = (vale: number) => {
    if (modo !== "lido" || !pecas[vale]) return;
    const i0 = performance.now(), apagam: { m: THREE.Material; de: number }[] = [];
    pecas.forEach((p, i) => { if (i !== vale) for (const o of [p.visual.group, p.halo.mesh]) o.traverse((x) => {
      const m = (x as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      for (const q of Array.isArray(m) ? m : m ? [m] : []) { q.transparent = true; q.needsUpdate = true; apagam.push({ m: q, de: q.opacity }); }
    }); });
    const anda = () => {
      if (modo !== "lido") return;
      const t = performance.now() - i0, k = chega(ate1(t / 200)), b = ate1(t / 420);
      for (const { m, de } of apagam) m.opacity = de * mix(1, .22, k);
      for (const q of pecas[vale].brilhos) q.m.emissiveIntensity = q.base + .5 * Math.sin(Math.PI * b);
      desenhar(); raf = b < 1 ? requestAnimationFrame(anda) : 0;
    };
    cancelAnimationFrame(raf); anda();
  };

  let perdida = false;
  tela.addEventListener("webglcontextlost", () => { perdida = true; });
  // Prepara os desenhos que toda rolagem usa: sem isto o primeiro gesto engasga.
  ajustar();
  pecas = [{ lados: 10, cor: "#00d4ff" }, { lados: 10, cor: "#ff8a1f", brasa: true as const }].map((d) => novaPeca(d, 0));
  renderer.compile(cena, camera); desenhar(); limpar();
  return { pegar, lancar, reproduzir, guardar, escolher, limpar, get modo() { return modo; }, get perdida() { return perdida; }, descartar: () => { limpar(); tela.remove(); cenario.descartar(); renderer.dispose(); } };
}
