"use client";

/**
 * ARENA FÍSICA DOS DADOS — porte literal de
 * `chat % dice tray/src/lib/dice-shapes.tsx` (Three.js + cannon-es).
 *
 * O valor NÃO é sorteado antes: é lido da normal da face que ficou mais
 * voltada para cima depois que os corpos entraram em repouso.
 */
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { aoDecidirDado } from "./escolhaDeDados";
import * as CANNON from "cannon-es";
import { parametrosDeLancamento } from "./lancamento";
import type { Pose, Reproducao } from "./transmissao";
import { criarHalo, criarVisualEstilizado, lerEstiloDado, montarCenarioEstilizado, type EstiloDado } from "./estilosDado";

/* ---- triangles per face (non-indexed geometry) ------------------- */
export const TRIS_PER_FACE: Record<number, number> = {
  4: 1,   // tetrahedron: 4 tri faces
  6: 2,   // box: 2 tris per quad face
  8: 1,   // octahedron: 8 tri faces
  10: 2,  // custom d10: 2 tris per kite face
  100: 2, // percentil: é o MESMO d10, lido em dezenas
  12: 3,  // dodecahedron: 3 tris per pentagon face
  20: 1,  // icosahedron: 20 tri faces
};

/* ---- canvas texture with face number ----------------------------- */
function makeFaceLabel(n: number, accent: string): THREE.CanvasTexture {
  // 256px, não 128 — na tela o triângulo/losango da face é pequeno;
  // uma textura maior é o que evita a bidimensional escalar pra baixo
  // e embaçar o algarismo justo no tamanho em que ele é lido.
  const cv = document.createElement("canvas");
  cv.width = 256; cv.height = 256;
  const ctx = cv.getContext("2d")!;
  ctx.clearRect(0, 0, 256, 256);

  // Emblema: disco ESCURO SÓLIDO, sem brilho nenhum atrás do número.
  // A tentativa anterior (contorno + `shadowBlur` colorido) ainda
  // deixava o algarismo "sujo" — o halo do brilho borra exatamente a
  // borda da letra, que é a parte que faz ela ser lida como número.
  // Um fundo opaco resolve contraste em QUALQUER ângulo de luz sem
  // precisar borrar nada.
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(3,7,13,0.92)";
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = accent;
  ctx.stroke();

  // `next/font` gera um nome de família próprio; canvas não lê var(),
  // então resolvemos a variável antes de montar a string da fonte.
  const mono = getComputedStyle(document.documentElement).getPropertyValue("--font-mono").trim();
  ctx.font = `bold 148px ${mono || '"JetBrains Mono"'}, monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(String(n), 128, 134);

  const tex = new THREE.CanvasTexture(cv);
  return tex;
}

/* ---- place number planes on each face ---------------------------- */
function addFaceLabels(
  geo: THREE.BufferGeometry,
  parent: THREE.Group,
  sides: number,
  accent: string,
  escala = 1,
) {
  if (sides === 4) {
    addD4VertexLabels(geo, parent, accent, escala);
    return;
  }
  const tpf = TRIS_PER_FACE[sides] ?? 1;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const totalTris = pos.count / 3;
  const faceCount = Math.round(totalTris / tpf);

  for (let f = 0; f < faceCount; f++) {
    const centroid = new THREE.Vector3();
    let a0 = new THREE.Vector3(), b0 = new THREE.Vector3(), c0 = new THREE.Vector3();

    for (let t = 0; t < tpf; t++) {
      const base = (f * tpf + t) * 3;
      const a = new THREE.Vector3(pos.getX(base), pos.getY(base), pos.getZ(base));
      const b = new THREE.Vector3(pos.getX(base + 1), pos.getY(base + 1), pos.getZ(base + 1));
      const c = new THREE.Vector3(pos.getX(base + 2), pos.getY(base + 2), pos.getZ(base + 2));
      centroid.add(a).add(b).add(c);
      if (t === 0) { a0 = a; b0 = b; c0 = c; }
    }
    centroid.divideScalar(tpf * 3);

    const normal = new THREE.Vector3()
      .crossVectors(new THREE.Vector3().subVectors(b0, a0), new THREE.Vector3().subVectors(c0, a0))
      .normalize();
    if (normal.dot(centroid) < 0) normal.negate();

    // d100: as dez faces são 00, 10, 20… 90 — não 1 a 10.
    const texture = makeFaceLabel(sides === 100 ? f * 10 : f + 1, accent);
    const mat = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    // O rótulo acompanha o porte NORMALIZADO, não o `escala` cru: os
    // centróides já vêm da geometria redimensionada, e um plano preso à
    // escala antiga transbordaria a face no d10, que encolheu 30%.
    const porte = (geo.boundingSphere?.radius ?? CIRCUNRAIO_ALVO * escala) / CIRCUNRAIO_ALVO;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.42 * porte, 0.42 * porte), mat);
    plane.position.copy(centroid).addScaledVector(normal, 0.06 * porte);
    plane.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    parent.add(plane);
  }
}

/**
 * d4 — numerado nos VÉRTICES, como o dado físico.
 *
 * Um tetraedro em repouso tem uma ponta pra cima e três faces inclinadas
 * por igual: não existe "face de cima" pra ler. O valor é o da face que
 * ficou no chão (`topFaceValue`), e cada face mostra, perto de cada
 * vértice, o número da face OPOSTA a ele. Assim a ponta de cima carrega o
 * resultado repetido nas três faces que se veem de cima.
 */
function addD4VertexLabels(
  geo: THREE.BufferGeometry,
  parent: THREE.Group,
  accent: string,
  escala: number,
) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const faces = Array.from({ length: pos.count / 3 }, (_, f) =>
    [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, f * 3 + k)),
  );
  const mesmoPonto = (a: THREE.Vector3, b: THREE.Vector3) => a.distanceToSquared(b) < 1e-6;
  const porte = (geo.boundingSphere?.radius ?? CIRCUNRAIO_ALVO * escala) / CIRCUNRAIO_ALVO;
  const texturas = new Map<number, THREE.CanvasTexture>();

  faces.forEach((tri, f) => {
    const centroid = new THREE.Vector3().add(tri[0]).add(tri[1]).add(tri[2]).divideScalar(3);
    const normal = new THREE.Vector3()
      .crossVectors(new THREE.Vector3().subVectors(tri[1], tri[0]), new THREE.Vector3().subVectors(tri[2], tri[0]))
      .normalize();
    if (normal.dot(centroid) < 0) normal.negate();

    for (const vertice of tri) {
      const oposta = faces.findIndex((outra, g) => g !== f && !outra.some((p) => mesmoPonto(p, vertice)));
      const valor = oposta + 1;
      let textura = texturas.get(valor);
      if (!textura) {
        textura = makeFaceLabel(valor, accent);
        texturas.set(valor, textura);
      }
      const mat = new THREE.MeshBasicMaterial({
        map: textura,
        transparent: true,
        depthTest: true,
        depthWrite: false,
        side: THREE.FrontSide,
      });
      // O topo do algarismo aponta pro vértice — é como o d4 físico se lê.
      const eixoY = new THREE.Vector3().subVectors(vertice, centroid).normalize();
      const eixoX = new THREE.Vector3().crossVectors(eixoY, normal);
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.3 * porte, 0.3 * porte), mat);
      plane.position.copy(centroid).lerp(vertice, 0.5).addScaledVector(normal, 0.06 * porte);
      plane.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(eixoX, eixoY, normal));
      parent.add(plane);
    }
  });
}

/* ---- Three.js geometry per die type ----------------------------- */

function createD10(escala = 1): THREE.BufferGeometry {
  // Trapezoedro pentagonal construído como o dual polar de um antiprisma
  // pentagonal: o dual de cada face-triângulo do antiprisma é o ponto
  // normal/distância dessa face, então dois triângulos vizinhos que
  // compartilham uma aresta no antiprisma viram dois pontos EXATAMENTE
  // coplanares no dual — a face "pipa" resultante é plana por construção,
  // não por ajuste visual (ao contrário da versão anterior, que tinha
  // uma dobra real de ~40° em cada face).
  const n = 5;
  // Proporções do antiprisma gerador. `H` decide o quão pontudo o d10
  // sai: o polo do dual fica a 1/H, então H baixo = pontas compridas.
  // Com 0,6 o polo ficava 49% mais longe do centro que os vértices do
  // equador; como o porte é normalizado pelo CIRCUNRAIO (a ponta), o
  // corpo encolhia para 0,58 enquanto os outros dados ocupam 0,88 — o
  // d10 parecia menor E mais comprido. Com 0,85 a ponta fica só ~6% além
  // do equador: todos os vértices quase na mesma esfera, mesmo porte dos
  // demais. Continua um trapezoedro pentagonal (faces iguais e planas),
  // então nenhuma face fica favorecida.
  const R = 1, H = 0.85;
  const vec = (a: number, h: number) => new THREE.Vector3(R * Math.cos(a), h, R * Math.sin(a));
  const T = Array.from({ length: n }, (_, i) => vec((2 * Math.PI * i) / n, H));
  const B = Array.from({ length: n }, (_, i) => vec((2 * Math.PI * i) / n + Math.PI / n, -H));

  const dualDaFace = (pts: THREE.Vector3[]) => {
    const normal = new THREE.Vector3()
      .crossVectors(new THREE.Vector3().subVectors(pts[1], pts[0]), new THREE.Vector3().subVectors(pts[2], pts[0]))
      .normalize();
    const d = normal.dot(pts[0]);
    return normal.multiplyScalar(1 / d);
  };
  const triCima = (i: number) => [T[i], T[(i + 1) % n], B[i]];
  const triBaixo = (i: number) => [B[i], B[(i + 1) % n], T[(i + 1) % n]];

  const norte = dualDaFace(T);
  const sul = dualDaFace([...B].reverse());
  const eqCima = Array.from({ length: n }, (_, i) => dualDaFace(triCima(i)));
  const eqBaixo = Array.from({ length: n }, (_, i) => dualDaFace(triBaixo(i)));

  // Reescala para o raio equatorial ficar no mesmo porte visual dos outros dados.
  const fator = (0.85 * escala) / eqCima[0].length();
  const s = (p: THREE.Vector3) => p.clone().multiplyScalar(fator);

  const v: number[] = [];
  const push = (p: THREE.Vector3) => v.push(p.x, p.y, p.z);
  // Garante que cada triângulo aponte pra fora (winding CCW visto de fora):
  // sem isso, metade das faces fica com a normal invertida e o backface
  // culling padrão do MeshPhongMaterial some com elas (pareciam "transparentes").
  const triExterna = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    const normal = new THREE.Vector3().crossVectors(
      new THREE.Vector3().subVectors(b, a),
      new THREE.Vector3().subVectors(c, a),
    );
    const centro = new THREE.Vector3().add(a).add(b).add(c);
    if (normal.dot(centro) < 0) {
      push(a); push(c); push(b);
    } else {
      push(a); push(b); push(c);
    }
  };
  const pipa = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => {
    triExterna(a, b, c);
    triExterna(a, c, d);
  };
  for (let i = 0; i < n; i++) {
    const ant = (i - 1 + n) % n;
    pipa(s(norte), s(eqCima[i]), s(eqBaixo[ant]), s(eqCima[ant]));
    pipa(s(sul), s(eqBaixo[i]), s(eqCima[i]), s(eqBaixo[ant]));
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * DICE-01 — porte aparente igual entre os sólidos.
 *
 * Cada geometria era construída com um raio escolhido à mão, e os
 * números não davam o mesmo tamanho na tela: medido, o circunraio ia de
 * 0,82 (d12) a 1,265 (d10) — o d10 saía 54% maior que o menor, que é
 * exatamente a queixa registrada.
 *
 * A referência adotada é o CIRCUNRAIO (a esfera que envolve o sólido),
 * e não altura nem volume: altura depende de como o dado caiu, e volume
 * igual deixaria o d4 enorme, porque um tetraedro aproveita mal a
 * esfera que o contém. Circunraio é o que decide quanto espaço o dado
 * ocupa na mesa, caia como cair.
 *
 * Normalizar aqui, e não corrigir número por número, faz a regra valer
 * para qualquer sólido que entre depois.
 */
const CIRCUNRAIO_ALVO = 0.88; // o do d20, que já era a referência visual

function normalizarPorte(geo: THREE.BufferGeometry, escala: number): number {
  geo.computeBoundingSphere();
  const r = geo.boundingSphere?.radius ?? 0;
  if (!r) return 1;
  const fator = (CIRCUNRAIO_ALVO * escala) / r;
  geo.scale(fator, fator, fator);
  // `scale()` não recomputa a esfera: sem isto, quem ler
  // `boundingSphere` depois receberia o raio de ANTES do ajuste.
  geo.computeBoundingSphere();
  return fator;
}

function makeGeo(sides: number, escala = 1): THREE.BufferGeometry {
  let geo: THREE.BufferGeometry;
  switch (sides) {
    case 4:  geo = new THREE.TetrahedronGeometry(0.85 * escala, 0); break;
    case 6:  geo = new THREE.BoxGeometry(1.1 * escala, 1.1 * escala, 1.1 * escala); break;
    case 8:  geo = new THREE.OctahedronGeometry(0.9 * escala, 0); break;
    case 10: geo = createD10(escala); break;
    // Percentil não é um sólido de 100 faces: na mesa é o d10 lido em
    // dezenas. Mesma geometria, e só o ROTULAGEM muda (00…90).
    case 100: geo = createD10(escala); break;
    case 12: geo = new THREE.DodecahedronGeometry(0.82 * escala, 0); break;
    case 20:
    default: geo = new THREE.IcosahedronGeometry(0.88 * escala, 0); break;
  }
  const plano = (geo as THREE.BufferGeometry & { index: unknown }).index ? geo.toNonIndexed() : geo;
  normalizarPorte(plano, escala);
  return plano;
}

/* ---- physical dice arena (Three.js + cannon-es) ----------------- */

type FaceInfo = {
  value: number;
  normal: THREE.Vector3;
};

export type PhysicsDieSpec = {
  id: string;
  sides: number;
  sobrecarga?: boolean;
  /** Cor própria deste dado (ex.: o de Sobrecarga, laranja). */
  accent?: string;
  /** Corpo próprio, acima do estilo escolhido (o de Sobrecarga é brasa). */
  corpo?: "brasa";
};

export type PhysicsDieResult = PhysicsDieSpec & {
  value: number;
};

export type DieModel = {
  geo: THREE.BufferGeometry;
  faces: FaceInfo[];
  shape: CANNON.ConvexPolyhedron;
};

export function buildDieModel(sides: number, escala = 1): DieModel {
  const geo = makeGeo(sides, escala);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const tpf = TRIS_PER_FACE[sides] ?? 1;
  const triangleCount = pos.count / 3;
  const faces: FaceInfo[] = [];

  for (let f = 0; f < triangleCount / tpf; f++) {
    const centroid = new THREE.Vector3();
    let a0 = new THREE.Vector3();
    let b0 = new THREE.Vector3();
    let c0 = new THREE.Vector3();

    for (let t = 0; t < tpf; t++) {
      const base = (f * tpf + t) * 3;
      const a = new THREE.Vector3(pos.getX(base), pos.getY(base), pos.getZ(base));
      const b = new THREE.Vector3(pos.getX(base + 1), pos.getY(base + 1), pos.getZ(base + 1));
      const c = new THREE.Vector3(pos.getX(base + 2), pos.getY(base + 2), pos.getZ(base + 2));
      centroid.add(a).add(b).add(c);
      if (t === 0) {
        a0 = a;
        b0 = b;
        c0 = c;
      }
    }

    centroid.divideScalar(tpf * 3);
    const normal = new THREE.Vector3()
      .crossVectors(new THREE.Vector3().subVectors(b0, a0), new THREE.Vector3().subVectors(c0, a0))
      .normalize();
    if (normal.dot(centroid) < 0) normal.negate();
    // Percentil: mesmas dez faces do d10, valendo 00…90.
    faces.push({ value: sides === 100 ? f * 10 : f + 1, normal });
  }

  const vertices: CANNON.Vec3[] = [];
  const vertexLookup = new Map<string, number>();
  const physicsFaces: number[][] = [];
  const vertexIndex = (x: number, y: number, z: number) => {
    const key = `${x.toFixed(5)},${y.toFixed(5)},${z.toFixed(5)}`;
    const previous = vertexLookup.get(key);
    if (previous !== undefined) return previous;
    const next = vertices.length;
    vertices.push(new CANNON.Vec3(x, y, z));
    vertexLookup.set(key, next);
    return next;
  };

  for (let t = 0; t < triangleCount; t++) {
    const base = t * 3;
    let tri = [
      vertexIndex(pos.getX(base), pos.getY(base), pos.getZ(base)),
      vertexIndex(pos.getX(base + 1), pos.getY(base + 1), pos.getZ(base + 1)),
      vertexIndex(pos.getX(base + 2), pos.getY(base + 2), pos.getZ(base + 2)),
    ];
    const a = vertices[tri[0]];
    const b = vertices[tri[1]];
    const c = vertices[tri[2]];
    const ab = b.vsub(a);
    const ac = c.vsub(a);
    const normal = ab.cross(ac);
    const center = new CANNON.Vec3(
      (a.x + b.x + c.x) / 3,
      (a.y + b.y + c.y) / 3,
      (a.z + b.z + c.z) / 3,
    );
    if (normal.dot(center) < 0) tri = [tri[0], tri[2], tri[1]];
    physicsFaces.push(tri);
  }

  return {
    geo,
    faces,
    shape: new CANNON.ConvexPolyhedron({ vertices, faces: physicsFaces }),
  };
}

/** O Dado de Sobrecarga pende um pouco para 8, 9 e 10: o sólido fica deslocado para o lado deles. */
export function centroDoDadoDeSobrecarga(model: DieModel, escala: number): CANNON.Vec3 {
  const direcao = new THREE.Vector3();
  for (const face of model.faces) if (face.value >= 8) direcao.add(face.normal);
  direcao.normalize().multiplyScalar(0.02 * CIRCUNRAIO_ALVO * escala);
  return new CANNON.Vec3(direcao.x, direcao.y, direcao.z);
}

export function topFaceValue(faces: FaceInfo[], quaternion: CANNON.Quaternion, sides?: number) {
  const rotation = new THREE.Quaternion(quaternion.x, quaternion.y, quaternion.z, quaternion.w);
  // d4 se lê pela face no CHÃO (ver `addD4VertexLabels`): as três de
  // cima ficam empatadas na inclinação.
  const sinal = sides === 4 ? -1 : 1;
  let best = faces[0];
  let bestUp = -Infinity;
  for (const face of faces) {
    const up = sinal * face.normal.clone().applyQuaternion(rotation).y;
    if (up > bestUp) {
      best = face;
      bestUp = up;
    }
  }
  return best.value;
}

/**
 * Um dado PARADO, com a face de maior valor para cima, no estilo pedido
 * — para a vitrine de `/dev/dados`, que compara os estilos lado a lado
 * sem física. O grupo já vem apoiado no chão (y = 0).
 */
export function criarDadoDeVitrine(sides: number, accent: string, estilo: EstiloDado) {
  const model = buildDieModel(sides, 1);
  const descartaveis: { dispose: () => void }[] = [model.geo];
  let group: THREE.Group;
  let destacar: (valor: number) => void = () => {};
  if (estilo === "atual") {
    const material = new THREE.MeshPhongMaterial({
      color: new THREE.Color("#07101d"), emissive: new THREE.Color(accent), emissiveIntensity: 0.055,
      specular: new THREE.Color(accent), shininess: 105,
    });
    const mesh = new THREE.Mesh(model.geo, material);
    mesh.castShadow = true;
    const edgeGeo = new THREE.EdgesGeometry(model.geo, 12);
    const edgeMaterial = new THREE.LineBasicMaterial({ color: new THREE.Color(accent) });
    group = new THREE.Group();
    group.add(mesh, new THREE.LineSegments(edgeGeo, edgeMaterial));
    addFaceLabels(model.geo, group, sides, accent, 1);
    descartaveis.push(material, edgeGeo, edgeMaterial);
  } else {
    const visual = criarVisualEstilizado(model.geo, sides, TRIS_PER_FACE[sides] ?? 1, accent, estilo);
    group = visual.group;
    destacar = visual.destacar;
    descartaveis.push({ dispose: visual.descartar });
  }
  // Face de maior valor para cima (no d4, para BAIXO: ele se lê pela ponta).
  const topo = model.faces.reduce((a, b) => (b.value > a.value ? b : a));
  const alvo = new THREE.Vector3(0, sides === 4 ? -1 : 1, 0);
  const pose = new THREE.Quaternion().setFromUnitVectors(topo.normal, alvo);
  group.quaternion.copy(pose);
  const pos = model.geo.attributes.position as THREE.BufferAttribute;
  let minY = Infinity;
  for (let i = 0; i < pos.count; i++) {
    minY = Math.min(minY, new THREE.Vector3().fromBufferAttribute(pos, i).applyQuaternion(pose).y);
  }
  group.position.y = -minY;
  return { group, pose, valor: topo.value, destacar, descartar: () => descartaveis.forEach((d) => d.dispose()) };
}

function random01() {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return values[0] / 0x100000000;
}

function randomBetween(min: number, max: number) {
  return min + (max - min) * random01();
}

export interface GravadorDaArena {
  quadro: (ms: number, poses: () => Pose[]) => void;
  parou: (ms: number, poses: Pose[], faces: number[]) => void;
}

export type PerfilArena = "bandeja" | "mesa";

export function PhysicsDiceArena({
  dice,
  rollToken,
  onSettled,
  accent = "#45b8c9",
  height,
  className,
  perfil = "bandeja",
  forca,
  estilo,
  gravar,
  escolha,
  reproducao,
}: {
  dice: PhysicsDieSpec[];
  rollToken: number;
  onSettled: (results: PhysicsDieResult[]) => void;
  accent?: string;
  /** Só o modo `bandeja` usa altura fixa; `mesa` preenche o pai (o `.rv-palco`). */
  height?: number;
  className?: string;
  /** `bandeja`: caixa pequena de tamanho fixo (o desenho original do estudo).
   *  `mesa`: os dados caem sobre o PALCO inteiro — dados maiores, piso
   *  invisível (só sombra, o mapa real fica visível por baixo), sem grade
   *  própria (a mesa já tem a dela). */
  perfil?: PerfilArena;
  /** 0–1: quanto o botão "Rolar" foi carregado. Só afeta as condições
   *  INICIAIS do lançamento (impulso, giro) — nunca a face lida no fim. */
  forca?: number;
  /** Estilo visual (`estilosDado`). Sem valor, vale o escolhido no
   *  harness `/dev/dados` — e, sem escolha, o `ESTILO_PADRAO` (metal). */
  estilo?: EstiloDado;
  /** Chamado uma vez por rolagem: devolve quem recebe o movimento, para a
   *  mesa transmitir aos outros participantes. */
  gravar?: (meiaX: number, meiaZ: number, estilo: EstiloDado) => GravadorDaArena | null;
  /** Depois de parados, os dados esperam a escolha: o que não valeu apaga. */
  escolha?: boolean;
  /** Rolagem de OUTRA pessoa: em vez de simular, repete o movimento recebido. */
  reproducao?: Reproducao;
  /** Compatibilidade com o chamador. O overlay tem escala própria em
   * pixels e não acompanha o zoom do mapa. */
  zoomMapa?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onSettledRef = useRef(onSettled);
  onSettledRef.current = onSettled;
  const gravarRef = useRef(gravar);
  gravarRef.current = gravar;
  const diceSignature = dice.map((die) => `${die.id}:${die.sides}:${!!die.sobrecarga}`).join("|");

  useEffect(() => {
    const el = containerRef.current;
    if (!el || rollToken === 0 || dice.length === 0) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    // setSize(..., false) altera o buffer em pixels físicos. O CSS
    // precisa continuar no tamanho do container, inclusive em Retina
    // e nos overlays que não usam a antiga classe rup-mesa-arena.
    Object.assign(renderer.domElement.style, { display: "block", width: "100%", height: "100%" });
    el.appendChild(renderer.domElement);

    const mesa = perfil === "mesa";
    const estiloAtivo = estilo ?? lerEstiloDado();
    // Única ponte entre "quanto tempo seguraram o botão" e a física —
    // aqui, não espalhado pelos pontos abaixo, pra continuar sendo UMA
    // conversão, testável isolada de `three`/`cannon-es`.
    const lancamento = parametrosDeLancamento(forca ?? 0);
    // Mesmo porte em todos os pontos de entrada do overlay.
    const escala = mesa ? 1.3 : 1;

    const scene = new THREE.Scene();
    // Projeção paralela: subir no lançamento não aumenta o dado.
    // 54 px/unidade recupera o porte aparente anterior no piso:
    // aproximadamente 124 CSS px de diâmetro, sem voltar a variar com
    // a altura do lançamento.
    const pixelsPorUnidadeAlvo = 54;
    // Câmera um pouco inclinada pra frente, como quem olha a mesa
    // sentado: reta de cima, as faces do d4 (a ~70° do chão) ficavam
    // achatadas a um terço. Inclinada, o piso visível encolhe na
    // vertical por cos(inclinação) — por isso a metade Z do piso é a
    // metade da TELA dividida por ele, pra paredes e borda baterem.
    const inclinacao = THREE.MathUtils.degToRad(15);
    const escalaDaTela = (largura: number, altura: number) => {
      const propria = Math.min(pixelsPorUnidadeAlvo, Math.max(1, Math.min(largura, altura)) / 8);
      if (!reproducao) return propria;
      // A mesa de quem rolou precisa caber inteira nesta tela, sem
      // distorcer: os dados encolhem juntos em vez de sair da borda.
      const { meiaX, meiaZ } = reproducao.mesa;
      return Math.min(propria, Math.max(largura, 1) / (2 * meiaX), Math.max(altura, 1) / (2 * meiaZ * Math.cos(inclinacao)));
    };
    let pixelsPorUnidade = escalaDaTela(el.clientWidth, el.clientHeight);
    let metadeTelaV = Math.max(el.clientHeight, 1) / (2 * pixelsPorUnidade);
    let arenaHalfX = Math.max(el.clientWidth, 1) / (2 * pixelsPorUnidade);
    let arenaHalfZ = metadeTelaV / Math.cos(inclinacao);
    const camera = new THREE.OrthographicCamera(-arenaHalfX, arenaHalfX, metadeTelaV, -metadeTelaV, 0.1, 200);

    // Punhado: todos os dados saem juntos, de um grupo compacto, na
    // MESMA direção — como uma mão que solta vários dados de uma vez.
    const columns = Math.ceil(Math.sqrt(dice.length));
    const rows = Math.ceil(dice.length / columns);
    // X/Z do mundo correspondem aos limites da tela; a câmera recua pro
    // lado de baixo da tela (+Z) e olha pra frente, inclinada.
    camera.up.set(0, 0, -1);
    camera.position.set(0, 100 * Math.cos(inclinacao), 100 * Math.sin(inclinacao));
    camera.lookAt(0, 0, 0);

    // Variação em estudo: luz, ambiente e sombra próprios (`estilosDado`).
    const cenario = estiloAtivo === "atual" ? null : montarCenarioEstilizado(renderer, scene, accent);
    if (!cenario) {
    scene.add(new THREE.AmbientLight(0xffffff, 0.32));
    const keyLight = new THREE.DirectionalLight(accent, 4.2);
    // A posição da luz era pensada pro ângulo ANTERIOR da câmera — de
    // cima pra baixo, ela jogava a sombra pra cima-ESQUERDA da tela
    // (luz vindo de +X/+Z, sombra na direção oposta), tampando
    // exatamente o lado que a mesa precisa livre. Vista de cima, a luz
    // vem de cima-esquerda do MUNDO — sombra cai pra baixo-direita.
    keyLight.position.set(-3, 9, -4);
    keyLight.castShadow = true;
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0xffffff, 0.8);
    rimLight.position.set(-4, 3, -2);
    scene.add(rimLight);
    }

    // Na mesa o "piso" não pode ser um retângulo opaco: ele tamparia o
    // mapa de verdade por baixo dos dados. `ShadowMaterial` desenha SÓ a
    // sombra de contato — o resto do plano fica transparente — então o
    // mapa continua visível, com os dados ancorados nele por sombra.
    const floorMaterial: THREE.Material = mesa
      ? new THREE.ShadowMaterial({ opacity: cenario ? 0.42 : 0.32 })
      : new THREE.MeshStandardMaterial({ color: new THREE.Color("#07101d"), roughness: 0.88, metalness: 0.08 });
    const floorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(arenaHalfX * 2, arenaHalfZ * 2),
      floorMaterial,
    );
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    // A grade é o desenho do TABULEIRO da bandeja — na mesa o mapa já
    // tem a dele, uma segunda por cima só faria ruído.
    let gridMaterials: THREE.Material[] = [];
    if (!mesa) {
      const grid = new THREE.GridHelper(
        Math.max(arenaHalfX, arenaHalfZ) * 2,
        12,
        new THREE.Color(accent),
        new THREE.Color(accent),
      );
      gridMaterials = Array.isArray(grid.material) ? grid.material : [grid.material];
      gridMaterials.forEach((material) => {
        material.transparent = true;
        material.opacity = 0.13;
      });
      grid.position.y = 0.006;
      scene.add(grid);
    }

    const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -12.5, 0) });
    world.allowSleep = true;
    world.broadphase = new CANNON.SAPBroadphase(world);
    const solver = new CANNON.GSSolver();
    solver.iterations = 16;
    world.solver = solver;

    const diceMaterial = new CANNON.Material("dice");
    const trayMaterial = new CANNON.Material("tray");
    world.addContactMaterial(new CANNON.ContactMaterial(diceMaterial, trayMaterial, {
      friction: 0.52,
      restitution: 0.28,
    }));
    world.addContactMaterial(new CANNON.ContactMaterial(diceMaterial, diceMaterial, {
      friction: 0.38,
      restitution: 0.34,
    }));

    const floorBody = new CANNON.Body({ mass: 0, material: trayMaterial });
    floorBody.addShape(new CANNON.Plane());
    floorBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    world.addBody(floorBody);

    // As quatro bordas visíveis são superfícies de colisão do Cannon.
    const addWall = (x: number, z: number, normal: CANNON.Vec3) => {
      const wall = new CANNON.Body({ mass: 0, material: trayMaterial });
      // Semiespaços infinitos: não há topo por onde saltar nem uma
      // espessura finita que um dado rápido possa atravessar.
      wall.addShape(new CANNON.Plane());
      wall.quaternion.setFromVectors(new CANNON.Vec3(0, 0, 1), normal);
      wall.position.set(x, 0, z);
      world.addBody(wall);
      return wall;
    };
    const walls = [
      addWall(-arenaHalfX, 0, new CANNON.Vec3(1, 0, 0)),
      addWall(arenaHalfX, 0, new CANNON.Vec3(-1, 0, 0)),
      addWall(0, -arenaHalfZ, new CANNON.Vec3(0, 0, 1)),
      addWall(0, arenaHalfZ, new CANNON.Vec3(0, 0, -1)),
    ];
    const margem = CIRCUNRAIO_ALVO * escala + 0.15;
    const dentro = (valor: number, metade: number) =>
      Math.max(-Math.max(0, metade - margem), Math.min(Math.max(0, metade - margem), valor));

    // Direção comum do punhado — sorteada, nunca escolhida pela força.
    const anguloLancamento = randomBetween(0, Math.PI * 2);
    const dirX = Math.cos(anguloLancamento);
    const dirZ = Math.sin(anguloLancamento);
    // Passo de um diâmetro + o jitter máximo dos dois vizinhos: juntos,
    // mas sem nascer um dentro do outro (sobreposição na largada = o
    // solver ejeta com violência).
    const passo = (CIRCUNRAIO_ALVO * 2 + lancamento.jitterPosicao * 2 + 0.05) * escala;
    const meioPunhadoX = ((columns - 1) * passo) / 2;
    const meioPunhadoZ = ((rows - 1) * passo) / 2;
    // O punhado nasce recuado em relação à direção do arremesso, pra
    // atravessar a mesa — mas só até onde cabe inteiro sem a parede
    // (`dentro`) esmagar dados vizinhos no mesmo ponto.
    const recuo = (metade: number, meioPunhado: number) =>
      Math.min(metade * 0.35, Math.max(0, metade - margem - meioPunhado));
    const origemX = -dirX * recuo(arenaHalfX, meioPunhadoX);
    const origemZ = -dirZ * recuo(arenaHalfZ, meioPunhadoZ);

    const physicalDice = dice.map((die, index) => {
      const cor = die.accent ?? accent;
      const model = buildDieModel(die.sides, escala);
      const estiloDoDado = die.corpo ?? estiloAtivo;
      const estilizado = estiloDoDado === "atual"
        ? null
        : criarVisualEstilizado(model.geo, die.sides, TRIS_PER_FACE[die.sides] ?? 1, cor, estiloDoDado);
      const halo = estilizado ? criarHalo(cor, CIRCUNRAIO_ALVO * escala * 3.4) : null;
      if (halo) scene.add(halo.mesh);
      const material = new THREE.MeshPhongMaterial({
        color: new THREE.Color("#07101d"),
        emissive: new THREE.Color(cor),
        emissiveIntensity: 0.055,
        specular: new THREE.Color(cor),
        shininess: 105,
      });
      const mesh = new THREE.Mesh(model.geo, material);
      mesh.castShadow = true;
      const edgeGeo = new THREE.EdgesGeometry(model.geo, 12);
      const edgeMaterial = new THREE.LineBasicMaterial({ color: new THREE.Color(cor) });
      const edges = new THREE.LineSegments(edgeGeo, edgeMaterial);
      const group = estilizado ? estilizado.group : new THREE.Group();
      if (!estilizado) {
        group.add(mesh, edges);
        addFaceLabels(model.geo, group, die.sides, cor, escala);
      }
      scene.add(group);

      // Na mesa a massa não muda (`mass: 1`, sempre), mas o dado é
      // FISICAMENTE maior — mais inércia de rotação pra dissipar com o
      // mesmo amortecimento faria a rolagem se arrastar. Compensa aqui.
      const body = new CANNON.Body({
        mass: 1,
        material: diceMaterial,
        linearDamping: mesa ? 0.22 : 0.13,
        angularDamping: mesa ? 0.24 : 0.12,
        allowSleep: true,
        sleepSpeedLimit: 0.14,
        sleepTimeLimit: 0.55,
      });
      // O Cannon gira em torno da origem do corpo. Deslocar o sólido
      // para o lado de 8–10 deixa o centro de massa do lado oposto.
      const centroDaForma = new CANNON.Vec3();
      if (die.sobrecarga && die.sides === 10) {
        centroDaForma.copy(centroDoDadoDeSobrecarga(model, escala));
      }
      body.addShape(model.shape, centroDaForma);
      const column = index % columns;
      const row = Math.floor(index / columns);
      // O jitter de posição soma o textural de sempre com um pouco a
      // mais vindo da força — carregar o lançamento também baralha
      // ONDE ele nasce, não só a velocidade. Já está descontado no
      // `passo`, então não sobrepõe vizinhos.
      const jx = randomBetween(-lancamento.jitterPosicao, lancamento.jitterPosicao);
      const jz = randomBetween(-lancamento.jitterPosicao, lancamento.jitterPosicao);
      body.position.set(
        dentro(origemX + column * passo - meioPunhadoX + jx * escala, arenaHalfX),
        (mesa ? 4.4 : 3.1) + randomBetween(0, 0.8),
        dentro(origemZ + row * passo - meioPunhadoZ + jz * escala, arenaHalfZ),
      );
      body.quaternion.setFromEuler(
        randomBetween(0, Math.PI * 2),
        randomBetween(0, Math.PI * 2),
        randomBetween(0, Math.PI * 2),
      );
      // A posição de largada acima é a do sólido, já com a rotação inicial.
      const deslocamento = body.quaternion.vmult(centroDaForma);
      body.position.vsub(deslocamento, body.position);
      // Direção comum do punhado (sorteada) + um leque pequeno por dado,
      // pra eles se abrirem um pouco ao rolar. A FORÇA só entra como
      // MÓDULO (`lancamento.velocidadeHorizontal`/`velocidadeVertical`),
      // nunca decidindo o ângulo. Quem decide o número final é a face
      // que fica pra cima depois que o corpo dorme (`topFaceValue`,
      // adiante), nunca a força.
      const anguloH = anguloLancamento + randomBetween(-0.22, 0.22);
      const modulo = lancamento.velocidadeHorizontal * randomBetween(0.88, 1.12);
      body.velocity.set(
        Math.cos(anguloH) * modulo,
        lancamento.velocidadeVertical + randomBetween(-0.6, 0.6),
        Math.sin(anguloH) * modulo,
      );
      // Giro inicial menor na mesa: um dado maior guarda mais energia
      // de rotação no mesmo giro (rad/s), e essa energia extra é
      // exatamente o que fazia a rolagem demorar demais pra assentar.
      const giro = lancamento.velocidadeAngularMax * (mesa ? 0.65 : 1);
      body.angularVelocity.set(
        randomBetween(-giro, giro),
        randomBetween(-giro, giro),
        randomBetween(-giro, giro),
      );
      world.addBody(body);
      const sincronizarVisual = () => {
        body.pointToWorldFrame(centroDaForma, deslocamento);
        group.position.set(deslocamento.x, deslocamento.y, deslocamento.z);
        group.quaternion.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
        halo?.seguir(deslocamento.x, deslocamento.y, deslocamento.z);
      };
      return { die, model, group, body, material, edgeGeo, edgeMaterial, estilizado, halo, sincronizarVisual };
    });
    const lerPoses = (): Pose[] => physicalDice.map(({ group: { position: p, quaternion: q } }) => [p.x, p.y, p.z, q.x, q.y, q.z, q.w]);
    const aplicarPoses = (ms: number) => reproducao?.poses(ms).forEach(([x, y, z, qx, qy, qz, qw], i) => {
      const { group, halo } = physicalDice[i];
      group.position.set(x, y, z);
      group.quaternion.set(qx, qy, qz, qw);
      halo?.seguir(x, y, z);
    });
    let msReproducao = reproducao?.inicio ?? 0;

    const resize = () => {
      const width = Math.max(el.clientWidth, 1);
      const nextHeight = Math.max(el.clientHeight, 1);
      renderer.setSize(width, nextHeight, false);
      pixelsPorUnidade = escalaDaTela(width, nextHeight);
      arenaHalfX = width / (2 * pixelsPorUnidade);
      metadeTelaV = nextHeight / (2 * pixelsPorUnidade);
      arenaHalfZ = metadeTelaV / Math.cos(inclinacao);
      camera.left = -arenaHalfX; camera.right = arenaHalfX;
      camera.top = metadeTelaV; camera.bottom = -metadeTelaV;
      camera.updateProjectionMatrix();
      // Margem de 4px absorve a pequena penetração numérica do solver.
      const folga = 4 / pixelsPorUnidade;
      walls[0].position.x = -arenaHalfX + folga;
      walls[1].position.x = arenaHalfX - folga;
      walls[2].position.z = -arenaHalfZ + folga;
      walls[3].position.z = arenaHalfZ - folga;
      walls.forEach((wall) => { wall.aabbNeedsUpdate = true; });
      world.broadphase.dirty = true;
      if (reproducao) aplicarPoses(msReproducao);
      else physicalDice.forEach(({ body, sincronizarVisual }) => {
        body.position.x = dentro(body.position.x, arenaHalfX - folga);
        body.position.z = dentro(body.position.z, arenaHalfZ - folga);
        body.aabbNeedsUpdate = true;
        sincronizarVisual();
      });
      cenario?.ajustar(arenaHalfX, arenaHalfZ);
      floorMesh.scale.set(arenaHalfX / (floorMesh.geometry.parameters.width / 2), arenaHalfZ / (floorMesh.geometry.parameters.height / 2), 1);
      renderer.render(scene, camera);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    const gravador = reproducao ? null : gravarRef.current?.(arenaHalfX, arenaHalfZ, estiloAtivo) ?? null;

    let raf: number;
    let last = performance.now();
    let elapsed = 0;
    let stableFrames = 0;
    let reported = false;
    const loop = (now: number) => {
      // `now` é do início do quadro e pode ser ANTERIOR a `last` quando
      // montar a cena demorou: sem o piso, o relógio andaria para trás.
      const dt = Math.max(0, Math.min((now - last) / 1000, 0.05));
      last = now;
      if (reproducao) {
        // Não passa do que já chegou: um lote atrasado segura o movimento.
        msReproducao = Math.min(msReproducao + dt * 1000, reproducao.duracao);
        aplicarPoses(msReproducao);
        const faces = reproducao.facesSeAcabou(msReproducao, performance.now());
        if (faces) {
          reported = true;
          faces.forEach((valor, i) => physicalDice[i]?.estilizado?.destacar(valor));
          onSettledRef.current(faces.map((value, i) => ({ ...dice[i], value })));
        }
        renderer.render(scene, camera);
        if (!reported) raf = requestAnimationFrame(loop);
        return;
      }
      elapsed += dt;
      world.step(1 / 120, dt, 8);

      physicalDice.forEach(({ sincronizarVisual }) => sincronizarVisual());
      gravador?.quadro(elapsed * 1000, lerPoses);

      const stable = physicalDice.every(({ body }) =>
        body.velocity.lengthSquared() < 0.018 && body.angularVelocity.lengthSquared() < 0.025,
      );
      stableFrames = stable ? stableFrames + 1 : 0;

      if (!reported && (stableFrames > 20 || elapsed > 7)) {
        reported = true;
        physicalDice.forEach(({ body }) => body.sleep());
        const results = physicalDice.map(({ die, model, body }) => ({
          ...die,
          value: topFaceValue(model.faces, body.quaternion, die.sides),
        }));
        // A face lida acende e as outras recuam — desenhado no quadro
        // final, logo abaixo, antes de o laço parar.
        physicalDice.forEach(({ estilizado }, i) => estilizado?.destacar(results[i].value));
        gravador?.parou(elapsed * 1000, lerPoses(), results.map((r) => r.value));
        onSettledRef.current(results);
      }

      renderer.render(scene, camera);
      if (!reported) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    // Escolhido um dado, os outros quase somem; o laço da física já parou.
    let rafApaga = 0;
    const pararDeOuvir = escolha ? aoDecidirDado((escolhido) => {
      if (escolhido === null) return;
      const apagam = physicalDice.filter((_, i) => i !== escolhido).flatMap(({ group, halo }) => {
        const ms: THREE.Material[] = [];
        for (const o of [group, ...(halo ? [halo.mesh] : [])]) o.traverse((x) => {
          const m = (x as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
          if (m) ms.push(...(Array.isArray(m) ? m : [m]));
        });
        return ms.map((m) => ({ m, de: m.opacity }));
      });
      for (const { m } of apagam) { m.transparent = true; m.needsUpdate = true; }
      const comeco = performance.now();
      const apagar = () => {
        const t = Math.min(1, (performance.now() - comeco) / 260);
        for (const { m, de } of apagam) m.opacity = de * (1 - 0.86 * t);
        if (reported) renderer.render(scene, camera);
        if (t < 1) rafApaga = requestAnimationFrame(apagar);
      };
      cancelAnimationFrame(rafApaga);
      apagar();
    }) : null;

    return () => {
      pararDeOuvir?.();
      cancelAnimationFrame(rafApaga);
      cancelAnimationFrame(raf);
      observer.disconnect();
      cenario?.descartar();
      renderer.dispose();
      floorMesh.geometry.dispose();
      floorMaterial.dispose();
      gridMaterials.forEach((material) => material.dispose());
      physicalDice.forEach(({ model, group, material, edgeGeo, edgeMaterial, estilizado, halo }) => {
        estilizado?.descartar();
        halo?.descartar();
        model.geo.dispose();
        material.dispose();
        edgeGeo.dispose();
        edgeMaterial.dispose();
        // Os rótulos estilizados usam texturas compartilhadas e já foram
        // soltos em `estilizado.descartar()`.
        if (!estilizado) group.traverse((child) => {
          if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshBasicMaterial) {
            child.material.map?.dispose();
            child.material.dispose();
            child.geometry.dispose();
          }
        });
      });
      if (el.contains(renderer.domElement)) el.removeChild(renderer.domElement);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accent, diceSignature, height, rollToken, perfil, forca, estilo]);

  return (
    <div
      ref={containerRef}
      className={className}
      data-testid="physics-dice-arena"
      data-perfil={perfil}
      style={{ width: "100%", height: height ?? "100%", position: "relative", overflow: "hidden" }}
    />
  );
}
