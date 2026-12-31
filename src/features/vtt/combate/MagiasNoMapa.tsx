"use client";

/** O que as magias deixam à vista: áreas, marcadores, dispositivos achados e o símbolo ao lado de quem recebe. */

import { type ReactNode, useRef } from "react";
import { Bomb, Camera, CircleX, Eye, Hand, Hexagon, Lightbulb, LockKeyhole, Minus, Monitor, Plus, Zap, type LucideIcon } from "lucide-react";
import type { PontoAxial } from "../dominio/escalaMapa";
import { formatarMetros } from "../dominio/paredes";
import { deMetros, emMetros, metrosEntre } from "./area";
import { usePresos } from "./animacao/ateOImpacto";
import type { Arsenal, Opcao } from "./arsenal";
import { ARPAO_NO_PONTO, CARGA_REMOTA, ESCONDIDA, MINA, VERTENTE_DO_ARSENAL, ehInstalado } from "./arsenalNoMapa";
import { Linha } from "./Cartao";
import { type Bolso, Moldura, conta } from "./CartaoDeAcao";
import { type Dispositivo, type Efeito, type Lugar, type TipoDeDispositivo, aVista, contorno, duracaoDe, ehBarreira, lugarAgora, noMapa, sinaisDosEfeitos } from "./efeitos";
import { segmentos } from "./Colapso";
import type { Queda } from "./estado";
import { IconeDaCondicao, IconeDaMagia, IconeDaOpcao } from "./icones";
import { BARREIRA, magiaDoCombate, textoDe } from "./magias";
import type { Mirada } from "./mira";

type P = { x: number; y: number };
type NaTela = (p: PontoAxial) => P | null;
const AZUL = "#5cc8ff", LARANJA = "#ff9c42", VERMELHO = "#ff6b7d", APAGADO = "#5b7d92";
const DISPOSITIVO: Record<TipoDeDispositivo, LucideIcon> = { camera: Camera, terminal: Monitor, trava: LockKeyhole, luz: Lightbulb, runa: Hexagon };
const TRACEJADAS = ["biotica_colonia_sentinela", "sinaptica_ruido", "material_armadilha"];
const tituloDe = (e: Efeito) => (e.feito ? (e.escolha === 0 ? "Garra de 4 PD" : "Terreno difícil") : magiaDoCombate(e.magia)?.nome ?? "Magia");

const traco = (l: Lugar, naTela: NaTela): string | null => {
  const ps = contorno(l).map((p) => naTela(deMetros(p)));
  return ps.some((p) => !p) ? null : `M${ps.map((p) => `${p!.x.toFixed(1)} ${p!.y.toFixed(1)}`).join("L")}Z`;
};
function Area({ l, naTela, cor = AZUL, cheio = 0.1, linha = 1.8, dash }: { l: Lugar; naTela: NaTela; cor?: string; cheio?: number; linha?: number; dash?: string }) {
  const d = traco(l, naTela);
  return d ? <path d={d} fill={cor} fillOpacity={cheio} stroke={cor} strokeWidth={linha} strokeDasharray={dash} strokeLinejoin="round" /> : null;
}

export interface Marcado { efeitoId?: string; dispositivoId?: string }

export function MagiasNoMapa({ efeitos, desenhadas, dispositivos, donoDe, ve, naTela, lugarDe, nomesDos, sinaisDe, quedaDe, rodada, mirando, mirada, todos, escolhido, circulo, alcance, marcado, onMarcar, onDispositivo }: {
  efeitos: readonly Efeito[]; /** Têm a própria cena no mapa: dispensam o contorno. */ desenhadas: ReadonlySet<string>; dispositivos: readonly Dispositivo[];
  /** Quem conjurou é desta pessoa. */ donoDe: (e: Efeito) => boolean;
  /** Este token está na tela de quem olha. */ ve: (id: string) => boolean;
  naTela: NaTela; lugarDe: (id: string) => { centro: PontoAxial; raio: number } | null; nomesDos: readonly string[]; rodada: number;
  /** Condições, Postura e turno preparado, por cima do token. */ sinaisDe: (id: string) => { chave: string; icone: ReactNode; nome: string }[]; quedaDe: (id: string) => Queda[];
  /** Apontando uma magia: os marcadores saem do caminho, menos os dispositivos quando é um deles que se escolhe. */ mirando: "dispositivo" | "outro" | null;
  mirada: Mirada | null; /** Todos na área testam. */ todos?: boolean; escolhido: string | null; /** Até onde dá para ir ou alcançar. */ circulo: { c: PontoAxial; metros: number } | null; /** Mirando: até onde a magia chega. Só a linha, por cima da escuridão. */ alcance: { c: PontoAxial; metros: number } | null;
  marcado: Marcado | null; onMarcar: (m: Marcado | null) => void; onDispositivo: (d: Dispositivo) => void;
}) {
  // O relógio de quem cai espera o golpe aparecer no mapa; o de quem já estava caído fica.
  const presos = usePresos(), caidos = useRef(new Set<string>());
  // O símbolo da condição entra com a etiqueta dela.
  const semSelo = usePresos("selo"), sinaisVistos = useRef(new Map<string, ReturnType<typeof sinaisDe>>());
  const sinaisAgora = (id: string) => { if (semSelo.has(id)) return sinaisVistos.current.get(id) ?? []; const s = sinaisDe(id); sinaisVistos.current.set(id, s); return s; };
  for (const id of nomesDos) if (!presos.has(id)) { if (quedaDe(id).length) caidos.current.add(id); else caidos.current.delete(id); }
  const areas = noMapa(efeitos).filter((e) => e.magia !== "sinaptica_sonda" && (e.magia !== "sinaptica_marca" || donoDe(e)));
  const pino = (chave: string, c: PontoAxial, icone: ReactNode, nome: string, classe: string, on: boolean, clicar: () => void, passa: boolean) => {
    const q = naTela(c);
    return q && (
      <button key={chave} type="button" className={`u pin ${classe}${on ? " sl" : ""}`} style={{ left: q.x, top: q.y, pointerEvents: passa ? "none" : undefined }} aria-label={nome} onClick={clicar} data-testid={`magia-marcador-${classe}`}>
        <svg className="b" viewBox="-22 -22 44 44" aria-hidden="true"><circle r="13" /></svg>{icone}<span className="nm">{nome}</span>
      </button>
    );
  };
  const etiqueta = (chave: string, c: PontoAxial, desce: number, texto: string, classe: string) => { const q = naTela(c); return q && <span key={chave} className={classe} style={{ left: q.x, top: q.y + desce }}>{texto}</span>; };
  /** Colado num vizinho que já escreveu embaixo: o nome vai para cima. */
  const apertado = (i: number): boolean => {
    const q = naTela(dispositivos[i].c);
    return !!q && dispositivos.some((o, k) => { const v = k < i ? naTela(o.c) : null; return !!v && Math.abs(v.x - q.x) < 170 && Math.abs(v.y - q.y) < 26 && !apertado(k); });
  };
  const auras = efeitos.flatMap((e) => { const l = e.em && ve(e.em) ? lugarAgora(e, (id) => lugarDe(id)?.centro ?? null) : null; return l && !e.lugar && !desenhadas.has(e.id) ? [{ id: e.id, l }] : []; });
  const termo = efeitos.filter((e) => e.magia === "energetica_termografia" && e.em && ve(e.em));
  return (
    <>
      <svg className="cbt-caminho" aria-hidden="true">
        {auras.map(({ id, l }) => <Area key={id} l={l} naTela={naTela} cheio={0.07} dash="5 5" />)}
        {[...areas.map((e) => e.lugar!), ...(mirada?.lugar ? [mirada.lugar] : [])].map((l, i) => { const a = l.forma === "ponto" && l.a && l.b ? [naTela(l.a), naTela(l.b)] : null; return a?.[0] && a[1] && <path key={i} d={`M${a[0].x} ${a[0].y}L${a[1].x} ${a[1].y}`} fill="none" stroke={AZUL} strokeWidth={1.8} strokeDasharray="2 7" strokeLinecap="round" />; })}
        {areas.map((e) => e.lugar!.forma !== "ponto" && !desenhadas.has(e.id) && (
          <Area key={e.id} l={e.lugar!} naTela={naTela} cor={ehBarreira(e) ? "#cfe3ef" : AZUL} cheio={ehBarreira(e) ? (e.lugar!.forma === "domo" ? 0.1 : 0.62) : 0.1}
            linha={e.lugar!.forma === "domo" ? 5 : 1.8} dash={TRACEJADAS.includes(e.magia) && !e.feito ? "5 5" : undefined} />
        ))}
        {termo.map((e) => { const l = lugarDe(e.em!); return l && <Area key={e.id} l={{ c: l.centro, forma: "circulo", tam: 4 }} naTela={naTela} cor={LARANJA} cheio={0.06} linha={1.6} dash="4 5" />; })}
        {circulo && <Area l={{ c: circulo.c, forma: "circulo", tam: circulo.metros }} naTela={naTela} cheio={0.03} linha={1.4} dash="4 6" />}
        {alcance && (() => { const d = traco({ c: alcance.c, forma: "circulo", tam: alcance.metros }, naTela); return d && <path d={d} fill="none" stroke="#00d4ff" strokeWidth={1.6} strokeOpacity={0.7} strokeDasharray="3 8" strokeLinecap="round" data-testid="magia-alcance" />; })()}
        {mirada?.lugar && <Area l={mirada.lugar} naTela={naTela} cor={todos ? (mirada.fora ? APAGADO : VERMELHO) : mirada.fora || mirada.ocupado ? VERMELHO : AZUL} cheio={mirada.lugar.forma === "parede" ? 0.4 : 0.14} linha={2} />}
      </svg>
      {areas.map((e) => pino(e.id, e.lugar!.c, <IconeDaMagia magia={e.magia} tam={16} traco={1.9} />, tituloDe(e), "mgp", marcado?.efeitoId === e.id, () => onMarcar(marcado?.efeitoId === e.id ? null : { efeitoId: e.id }), !!mirando))}
      {areas.map((e) => { const l = e.magia === "sinaptica_marca" ? lugarDe(e.de) : null; return l && etiqueta(`m${e.id}`, e.lugar!.c, 30, formatarMetros(metrosEntre(l.centro, e.lugar!.c)), "met"); })}
      {dispositivos.map((d) => {
        const Icone = DISPOSITIVO[d.tipo];
        return pino(d.id, d.c, <Icone size={16} strokeWidth={1.9} />, d.nome, "dvc", marcado?.dispositivoId === d.id || escolhido === d.id, () => (mirando === "dispositivo" ? onDispositivo(d) : onMarcar(marcado?.dispositivoId === d.id ? null : { dispositivoId: d.id })), mirando === "outro");
      })}
      {dispositivos.map((d, i) => marcado?.dispositivoId !== d.id && etiqueta(`d${d.id}`, d.c, apertado(i) ? -43 : 31, [d.nome, d.estado].filter(Boolean).join(" · "), "met dv"))}
      {nomesDos.map((id) => {
        const nele = efeitos.filter((e) => e.em === id && aVista(e)), sinais = sinaisAgora(id), queda = quedaDe(id), l = (nele.length || sinais.length || queda.length) && ve(id) ? lugarDe(id) : null, q = l && naTela({ q: l.centro.q, r: l.centro.r }), b = l && naTela({ q: l.centro.q + l.raio, r: l.centro.r });
        if (!q || !b) return null;
        const r = Math.hypot(b.x - q.x, b.y - q.y);
        return (
          <span key={id} style={{ display: "contents" }}>
          {(!presos.has(id) || caidos.current.has(id)) && queda.map((x, n) => <span key={x.dim} className="tcl" data-corpo-de={id} style={{ left: q.x, top: q.y + r + 11 + n * 10 }}>{segmentos(x).map((c, i) => <i key={i} className={c || undefined} />)}</span>)}
          <span className="efs" data-corpo-de={id} style={{ left: q.x, top: q.y - r - 13 }}>
            {sinais.map((s) => <span key={s.chave} className="ef">{s.icone}<span className="bal">{s.nome}</span></span>)}
            {sinaisDosEfeitos(nele, rodada).map((s) => <span key={s.id} className="ef"><IconeDaMagia magia={s.magia} tam={12} traco={2} /><span className="bal">{s.dica}</span></span>)}
          </span>
          </span>
        );
      })}
    </>
  );
}

const SEM_BOLSO: Bolso = { saldo: 99, livre: true };

/** O cartão de um marcador: quanto dura, a Durabilidade e como acaba. */
export function CartaoDoEfeito({ ancora, e, rodada, narrador, meu, perto, bolso = SEM_BOLSO, onPd, onAtivar, onDetonar, onMostrar, onEncerrar, onFechar }: {
  /** Carga remota e mina. */ onDetonar?: () => void; /** Está escondida: passa a aparecer para todos. */ onMostrar?: () => void; bolso?: Bolso; ancora: P; e: Efeito; rodada: number; narrador: boolean; meu: boolean; /** Quem está perto o bastante para ter pisado. */ perto: { id: string; nome: string }[];
  onPd: (pd: number) => void; onAtivar: (tokenId: string) => void; onEncerrar: () => void; onFechar: () => void;
}) {
  const m = magiaDoCombate(e.magia)!, objeto = ehInstalado(e.magia), op = objeto ? undefined : m.escolhas?.[e.escolha], manda = narrador || meu, doArsenal = m.vertente === VERTENTE_DO_ARSENAL;
  const sub = [objeto && e.escolha === ESCONDIDA ? "Escondida" : "", e.magia === BARREIRA ? (e.lugar?.forma === "domo" ? "Domo" : "Parede") : e.feito ? "" : op?.nome, e.alvo, e.feito ? "" : duracaoDe(e, rodada)].filter(Boolean).join(" · ");
  const texto = e.feito ? "" : e.magia === BARREIRA ? "Bloqueia passagem e linha de efeito. Dá cobertura a quem está atrás." : textoDe(op?.texto ?? m.resumo ?? m.efeito, e.escolha, { nivel: e.vertente });
  const linhas = [
    ...(narrador && !e.feito && m.pisar?.[e.escolha] ? perto.map((t) => <Linha key={t.id} icone={<IconeDaMagia magia={e.magia} tam={18} traco={1.7} />} nome={`${t.nome} ativou`} sub={`Testa ${m.pisar![e.escolha]}`} pa={null} onClick={() => onAtivar(t.id)} />) : []),
    ...(manda && e.magia === "sinaptica_gatilho" ? [<Linha key="g" icone={<Zap size={18} strokeWidth={1.7} />} nome="A condição aconteceu" sub="O dispositivo executa a função" pa={null} onClick={onEncerrar} />] : []),
    ...(narrador && m.arde ? perto.map((t) => <Linha key={t.id} icone={<IconeDaMagia magia={e.magia} tam={18} traco={1.7} />} nome={`${t.nome} está no fogo`} sub={`Sofre ${m.golpe!.dado} ${m.golpe!.tipo}`} pa={null} onClick={() => onAtivar(t.id)} />) : []),
    ...(manda && onDetonar && (e.magia === CARGA_REMOTA || narrador) ? [<Linha key="d" icone={<Bomb size={18} strokeWidth={1.7} />} nome="Detonar" sub={m.escolhas ? "2 m em volta" : undefined} {...(e.magia === MINA ? { pa: null } : conta(bolso, 1))} onClick={onDetonar} />] : []),
    ...(manda && onMostrar ? [<Linha key="v" icone={<Eye size={18} strokeWidth={1.7} />} nome="Mostrar a todos" pa={null} onClick={onMostrar} />] : []),
    ...(manda ? [<Linha key="x" icone={<CircleX size={18} strokeWidth={1.7} />} nome={e.magia === ARPAO_NO_PONTO ? "Soltar o filamento" : e.feito || doArsenal ? "Tirar do mapa" : "Encerrar a magia"} pa={null} onClick={onEncerrar} />] : []),
  ];
  return (
    <Moldura ancora={ancora} folga={20} abaixo tipo="vc" titulo={doArsenal ? m.nome : tituloDe(e)} sub={sub || undefined} refazer={String(linhas.length)} onFechar={onFechar}>
      {texto && <p className="ntc">{texto.replace(/([^.])$/, "$1.")}</p>}
      {e.pd !== null && manda && (
        <div className="ajm pdm"><span>Durabilidade</span><span className="stp">
          <button type="button" className="u" aria-label="Tirar 1 PD" onClick={() => onPd(e.pd! - 1)}><Minus size={14} strokeWidth={2.2} /></button><b>{e.pd}/{e.pdMax ?? e.pd}</b>
          <button type="button" className="u" aria-label="Somar 1 PD" onClick={() => onPd(Math.min(e.pdMax ?? e.pd!, e.pd! + 1))}><Plus size={14} strokeWidth={2.2} /></button></span></div>
      )}
      {linhas.length > 0 && <div className="ls">{linhas}</div>}
    </Moldura>
  );
}

/** O cartão de um dispositivo que a Sonda mostrou: as magias que servem nele. */
export function CartaoDoDispositivo({ ancora, d, metros, arsenal, bolso = SEM_BOLSO, onUsar, onGastar, onFechar }: {
  ancora: P; d: Dispositivo; metros: number | null; arsenal: Arsenal | null; bolso?: Bolso; onUsar: (o: Opcao) => void; onGastar: () => void; onFechar: () => void;
}) {
  const magias = (arsenal?.magias ?? []).filter((o) => (o.magia?.onde === "dispositivo" && (!o.magia.sensor || d.sensor)) || o.magia?.onde === "sonda");
  return (
    <Moldura ancora={ancora} folga={20} abaixo tipo="vc" titulo={d.nome} sub={[d.estado, metros !== null && formatarMetros(metros)].filter(Boolean).join(" · ")} onFechar={onFechar}>
      <div className="ls">
        {magias.map((o) => (
          <Linha key={o.chave} icone={<IconeDaOpcao o={o} tam={18} traco={1.7} />} nome={o.magia!.onde === "sonda" ? "Sonda: Leitura" : o.nome}
            sub={o.magia!.onde === "sonda" ? "Função, última operação e estado" : o.magia!.resumo ?? (o.magia!.escolhas && !o.magia!.sensor ? o.magia!.escolhas.map((e) => e.nome).join(" ou ") : textoDe(o.magia!.efeito, 0, { nivel: 1 }))}
            {...conta(bolso, o.pa)} mana={o.mana} onClick={() => onUsar(o)} />
        ))}
        {metros !== null && <Linha icone={<Hand size={18} strokeWidth={1.7} />} nome="Interagir" {...conta(bolso, 1)} onClick={onGastar} />}
      </div>
    </Moldura>
  );
}
export const pertoDe = (c: PontoAxial, p: PontoAxial, metros: number) => { const a = emMetros(c), b = emMetros(p); return Math.hypot(a.x - b.x, a.y - b.y) <= metros; };
