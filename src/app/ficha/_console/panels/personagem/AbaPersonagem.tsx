"use client";

/**
 * Aba Personagem — porte 1:1 da prancheta R3. Identidade à esquerda
 * (retrato, condições, rank, nome, RPI, atributos, deslocamento,
 * fixados); leitura à direita (vitais, Colapso, Ações, Ruptura e
 * Perícias). As ações abrem as janelas de `personagem/*`.
 */

import { useEffect, useRef, useState, type CSSProperties, type DragEvent, type ReactNode, type MouseEvent } from "react";
import {
  Activity, Camera, Dices, Footprints, Gauge, LoaderCircle, Plus, RotateCcw, ShieldCheck, ShieldPlus, Skull,
  Minus, Trash2, X, Zap, Sparkles, Package, Sword, FlaskConical, Star, type LucideIcon,
  Upload,
} from "lucide-react";
import { oxanium } from "../../../../_design/oxanium";
import { readCharacterIdentity } from "../../../../../lib/character/identity";
import { progression, readClassPlay } from "../../../../../lib/character/classManagement";
import { MAX_OVERLOAD_SURGES_PER_DAY, pisoPeNegativo, type CharacterAttributes } from "../../../../../lib/character";
import { LIMITE_PERICIA_POR_RANKING_V12, type RankingV12 } from "../../../../../lib/rulesetV12";
import { useDicaPortal } from "../../../../mesas/[campaignId]/vtt/_painel/ui/DicaPortal";
import type { ConsoleApi, ConsolePin, ConsolePinTipo } from "../../types";
import { visualDaCondicao } from "../condicoesVisual";
import { COR_COLAPSO } from "./RetornoJanela";
import { MonitorVitais, type CanalVital } from "./MonitorVitais";
import { useFichaCompacta } from "../../useFichaCompacta";
import "./personagem.css";
import "./aba.css";

const ATRIBUTOS: { id: keyof CharacterAttributes; nome: string; letra: string }[] = [
  { id: "corpo", nome: "Corpo", letra: "C" },
  { id: "mente", nome: "Mente", letra: "M" },
  { id: "animo", nome: "Ânimo", letra: "A" },
];
const corDe = (id: string) => `var(--pf-${id}, var(--hx-cy))`;
const ICONE_PIN: Record<ConsolePinTipo, LucideIcon> = { magia: Sparkles, item: Package, arma: Sword, consumivel: FlaskConical, talento: Star, habilidade: Zap, acao: Zap };
const RPI: Record<string, [string, string]> = { integro: ["Íntegro", "var(--hx-ok)"], sinalizado: ["Sinalizado", "var(--pf-alerta)"], comprometido: ["Comprometido", "var(--hx-perigo)"] };
const corIntegridade = (v: number) => `var(--pf-int-${v >= 7 ? 7 : v >= 5 ? 5 : v >= 3 ? 3 : v === 2 ? 2 : v === 1 ? 1 : 0})`;

/** Balão opaco do VTT num elemento qualquer. */
function ComDica({ texto, lado, children }: { texto: ReactNode; lado?: "acima" | "abaixo" | "direita"; children: (alvo: ReturnType<typeof useDicaPortal>["alvo"]) => ReactNode }) {
  const { alvo, dica } = useDicaPortal(texto, { lado });
  return <>{children(alvo)}{dica}</>;
}

/** Nome: encolhe conforme o tamanho (50→32 px; no celular 40→24) e, no piso, quebra linha. */
function CampoNome({ nome, editavel, onGravar, compacta }: { nome: string; editavel: boolean; onGravar: (n: string) => void; compacta?: boolean }) {
  const [piso, teto, largura] = compacta ? [24, 40, 214] : [32, 50, 208];
  const [txt, setTxt] = useState(nome);
  const cancelou = useRef(false);
  useEffect(() => { setTxt(nome); }, [nome]);
  const limpo = txt.trim(), len = Math.max(1, limpo.length), tam = Math.max(piso, Math.min(teto, Math.floor(largura / (len * 0.64))));
  const linhas = limpo.split(/\s+/).reduce((acc, pal) => {
    const w = pal.length * 0.64 * tam, esp = 0.3 * tam;
    if (acc.w && acc.w + esp + w <= largura) acc.w += esp + w; else { acc.n += acc.w ? 1 : 0; acc.w = Math.min(w, largura); }
    return acc;
  }, { n: 1, w: 0 }).n;
  return (
    <h1 className="pf-nome-h">
      {editavel ? (
        <textarea className="pf-nome" aria-label="Nome da personagem" maxLength={40} rows={linhas} style={{ fontSize: tam }} value={txt}
          onChange={(e) => setTxt(e.target.value.replace(/\n/g, ""))}
          onBlur={() => { const n = txt.trim(); if (!cancelou.current && n && n !== nome) onGravar(n); else setTxt(nome); cancelou.current = false; }}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cancelou.current = e.key === "Escape"; e.currentTarget.blur(); } }} />
      ) : <span className="pf-nome" style={{ fontSize: tam }}>{nome}</span>}
    </h1>
  );
}

function SlotFixado({ pin, onAbrir }: { pin?: ConsolePin; onAbrir: (p: ConsolePin) => void }) {
  if (!pin) return <ComDica texto="Espaço livre">{(alvo) => <span className="pf-fix-slot" tabIndex={0} aria-label="Espaço livre" {...alvo}><Plus size={10} strokeWidth={2} /></span>}</ComDica>;
  const Icone = ICONE_PIN[pin.tipo] ?? Zap;
  return <ComDica texto={pin.nome}>{(alvo) => <button type="button" className="pf-fix-slot" aria-label={pin.nome} onClick={() => onAbrir(pin)} {...alvo}><Icone size={14} strokeWidth={2} /></button>}</ComDica>;
}

function LinhaPericia({ api, p, evolucao, limite, onRolar }: {
  api: ConsoleApi;
  p: { id: string; nome: string; atributo_primario: string; valor_maximo?: number; valor_minimo?: number; descricao_curta?: string; atributos_alternativos?: { atributo: string; contexto: string }[] };
  evolucao: boolean;
  limite?: number;
  onRolar: (periciaId: string, atributoId?: keyof CharacterAttributes) => void;
}) {
  const valor = api.character.pericias[p.id] ?? 0;
  const atrs = [p.atributo_primario, ...(p.atributos_alternativos ?? []).map((a) => a.atributo).filter((a) => a !== p.atributo_primario)]
    .filter((a): a is keyof CharacterAttributes => a === "corpo" || a === "mente" || a === "animo");
  const letra = (id: string) => ATRIBUTOS.find((a) => a.id === id)?.letra ?? id[0]?.toUpperCase();
  const nomeAtr = (id: string) => ATRIBUTOS.find((a) => a.id === id)?.nome ?? id;
  const v = (id: keyof CharacterAttributes) => api.character.atributos[id] ?? 0;
  const lh = { "--lh": corDe(p.atributo_primario) } as CSSProperties;

  if (evolucao) {
    const max = Math.min(p.valor_maximo ?? 5, limite ?? 5), min = p.valor_minimo ?? 0;
    return (
      <div className="pf-per" data-evol="" style={lh}>
        <span className="pf-per-nome">{p.nome}</span>
        <span className="pf-passo-mini" style={{ marginTop: 0 }}>
          <button type="button" aria-label={`Reduzir ${p.nome}`} disabled={valor <= min} onClick={() => api.editarPericia(p.id, valor - 1)}><Minus size={10} strokeWidth={2.5} /></button>
          <span>{valor}</span>
          <button type="button" aria-label={`Aumentar ${p.nome}`} disabled={valor >= max} onClick={() => api.editarPericia(p.id, valor + 1)}><Plus size={10} strokeWidth={2.5} /></button>
        </span>
      </div>
    );
  }
  return (
    <>
      <button type="button" className="pf-per" style={lh} aria-label={`Rolar ${p.nome}: d10 + ${v(atrs[0] ?? "corpo")} do atributo + ${valor}`}
        onClick={() => onRolar(p.id)}>
        <span className="pf-per-nome">{p.nome}</span>
        <span className="pf-per-atrs">
          {atrs.map((a, k) => (
            <span key={a} className="pf-atr" data-a={a} data-k={k} data-alt={k ? "" : undefined} style={{ "--c": corDe(a) } as CSSProperties}
              onClick={(e) => { e.stopPropagation(); onRolar(p.id, a); }}>
              <span>{letra(a)}</span><span>+{v(a)}</span>
            </span>
          ))}
        </span>
        <span className="pf-val" data-tem={valor > 0 ? "" : undefined}>
          <span className="pf-base">{valor}</span>
          {atrs.map((a, k) => <span key={a} className="pf-tot" data-k={k} style={{ "--c": corDe(a) } as CSSProperties}>{valor + v(a)}</span>)}
        </span>
      </button>
    </>
  );
}

export function AbaPersonagem({
  api, avatarUrl, avatarErro, onFecharAvatarErro, onAvatarAbrir, onAvatarRemover, avatarOcupado,
  onRolarAtributo, onRolarPericia, onEscolherSurto, onRolarDefesa, onEditarRecurso, onTesteDecisivo,
  onAdicionarCondicao, onDetalhesCondicao, onAbrirPin,
}: {
  api: ConsoleApi;
  avatarUrl: string | null;
  avatarErro: string | null;
  onFecharAvatarErro: () => void;
  onAvatarAbrir: (arquivo?: File) => void;
  onAvatarRemover?: () => void;
  avatarOcupado?: boolean;
  onRolarAtributo: (id: keyof CharacterAttributes) => void;
  onRolarPericia: (id: string, atributoId?: keyof CharacterAttributes) => void;
  onEscolherSurto: () => void;
  onRolarDefesa: () => void;
  onEditarRecurso: (id: "pv" | "pe" | "mana", valor: number) => void;
  onTesteDecisivo: () => void;
  onAdicionarCondicao: () => void;
  onDetalhesCondicao: (id: string) => void;
  onAbrirPin: (p: ConsolePin) => void;
}) {
  const { character, derivados } = api;
  const leitura = !!api.somenteLeitura;
  const ed = !leitura;
  const evolucao = api.modo === "evolucao";
  const telaCompacta = useFichaCompacta();
  /* A janela do Console é redimensionável: abaixo da largura em que as
     duas colunas cabem, a aba usa a mesma coluna única do celular. */
  const [estreita, setEstreita] = useState(false);
  const [raiz, setRaiz] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    const pai = raiz?.parentElement;
    if (!pai) return;
    const ro = new ResizeObserver(([e]) => setEstreita(e.contentRect.width < 780));
    ro.observe(pai);
    return () => ro.disconnect();
  }, [raiz]);
  const compacta = telaCompacta || estreita;
  const [confirmaRem, setConfirmaRem] = useState(false);
  const [soltando, setSoltando] = useState(false);
  useEffect(() => { setConfirmaRem(false); }, [avatarUrl]);

  // ── identidade
  const dossie = readCharacterIdentity(character);
  const codinomeTxt = dossie.codinome || (character as { trajetoria?: { codinome?: string } }).trajetoria?.codinome || "";
  const ranking = (character as { progressao?: { ranking?: RankingV12 } }).progressao?.ranking ?? null;
  const [rpiTxt, rpiCor] = RPI[dossie.situacao_rpi ?? "integro"] ?? RPI.integro;
  const nivelRpi = ["1", "2", "3"].includes(dossie.nivel_rpi ?? "") ? dossie.nivel_rpi : null;
  const estados = (character.condicoes_ativas ?? []).filter((c) => c.ativa);
  const pins = api.pins;
  const fixTotal = pins.length <= 4 ? 4 : Math.ceil(pins.length / 4) * 4;

  // ── recursos
  const integridade = character.recursos_atuais?.integridade ?? derivados.integridade_max;
  const paMax = derivados.pa_max + (progression(character)?.classe_id === "cacador" ? readClassPlay(character).resource : 0);
  const pa = Math.max(0, paMax - (character.estado_jogo?.pa_gastos ?? 0));
  const reacMax = derivados.reacoes_por_rodada ?? 0;
  const reac = Math.max(0, reacMax - (character.estado_jogo?.reacoes_usadas ?? 0));
  const sob = character.sobrecarga_usada_dia ?? 0;
  const sobLim = api.limiteSobrecarga ?? MAX_OVERLOAD_SURGES_PER_DAY;
  const limitePericia = ranking ? LIMITE_PERICIA_POR_RANKING_V12[ranking] : undefined;

  const canais: CanalVital[] = [
    { id: "pv", sigla: "PV", cod: "BIO.CH01", cor: "var(--pf-pv)", atual: character.recursos_atuais?.pv ?? derivados.pv_max, max: derivados.pv_max, piso: 0, avisa: true },
    { id: "pe", sigla: "PE", cod: "PSI.CH02", cor: "var(--pf-pe)", atual: character.recursos_atuais?.pe ?? derivados.pe_max, max: derivados.pe_max, piso: pisoPeNegativo(derivados.pe_max), avisa: true },
    { id: "mana", sigla: "Mana", cod: "ARC.CH03", cor: "var(--hx-cy)", atual: character.recursos_atuais?.mana ?? derivados.mana_max, max: derivados.mana_max, piso: 0, avisa: false },
  ];

  // ── Colapso
  const c = character.colapso;
  const coll = c?.ativo && (c.tipo === "pv" || c.tipo === "pe") ? (() => {
    const mental = c.tipo === "pe", seg = Math.max(0, Math.min(3, c.segmentos ?? 0)), cheio = seg >= 3, fim = !!c.desfecho;
    return { mental, seg, cheio, fim, estab: !!c.estabilizado, cor: COR_COLAPSO[mental ? "pe" : "pv"] };
  })() : null;

  // Ações, PA e Reações: clicar num losango cheio gasta até ele; num vazio, recupera até ele.
  const dias = (total: number, disponivel: number, rot: string, ajustar: (delta: number) => void) =>
    Array.from({ length: total }, (_, i) => {
      const cheio = i < disponivel;
      return (
        <button key={i} type="button" className="pf-dia" data-gasto={cheio ? undefined : ""} disabled={leitura}
          aria-label={`${rot} ${i + 1} de ${total}: ${cheio ? "disponível" : "gasto"}`}
          onClick={() => ajustar(cheio ? disponivel - i : -(i + 1 - disponivel))} />
      );
    });

  // Clicar na linha (fora dos losangos) recupera tudo.
  const recuperarTudo = (falta: number, ajustar: (delta: number) => void) => (e: MouseEvent) => {
    if (!leitura && falta > 0 && !(e.target as Element).closest(".pf-dia")) ajustar(-falta);
  };

  const soltar = ed ? {
    onDragOver: (e: DragEvent) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setSoltando(true); } },
    onDragLeave: () => setSoltando(false),
    onDrop: (e: DragEvent) => { e.preventDefault(); setSoltando(false); const f = e.dataTransfer.files?.[0]; if (f) onAvatarAbrir(f); },
  } : {};

  const silhueta = <span className="pf-sem-retrato">Sem retrato</span>;
  const retrato = avatarUrl
    ? <div className="pf-retrato"><img src={avatarUrl} alt="Retrato do personagem" /></div>
    : ed
      ? <button type="button" className="pf-retrato" data-vazio="" aria-label="Enviar retrato do personagem" disabled={avatarOcupado} onClick={() => onAvatarAbrir()}>
          {silhueta}
          <span className="pf-ret-cta"><Upload size={16} strokeWidth={2} aria-hidden="true" /><b>Enviar retrato</b></span>
        </button>
      : <div className="pf-retrato" data-vazio="" data-leitura="">{silhueta}</div>;

  const controlesAvatar = ed && (
    <div className="pf-av-ctl" data-fixo={confirmaRem || avatarOcupado ? "" : undefined}>
      {avatarUrl && !confirmaRem && (
        <ComDica texto="Trocar avatar" lado="abaixo">{(alvo) => (
          <button type="button" className="pf-av-btn" aria-label="Trocar avatar do personagem" disabled={avatarOcupado} onClick={() => onAvatarAbrir()} {...alvo}><Camera size={14} strokeWidth={2} /></button>
        )}</ComDica>
      )}
      {avatarUrl && onAvatarRemover && !confirmaRem && (
        <ComDica texto="Remover avatar" lado="abaixo">{(alvo) => (
          <button type="button" className="pf-av-btn pf-av-btn--perigo" aria-label="Remover avatar do personagem" disabled={avatarOcupado} onClick={() => setConfirmaRem(true)} {...alvo}><Trash2 size={14} strokeWidth={2} /></button>
        )}</ComDica>
      )}
      {avatarOcupado && <span className="pf-av-env" role="status"><LoaderCircle size={12} strokeWidth={2} />Enviando…</span>}
      {confirmaRem && !avatarOcupado && (
        <div className="pf-av-conf">
          <span>Remover retrato?</span>
          <button type="button" className="pf-cbtn pf-cbtn--mini" style={{ "--k": "var(--hx-perigo)" } as CSSProperties} onClick={() => { setConfirmaRem(false); onAvatarRemover?.(); }}>Remover</button>
          <button type="button" className="pf-cbtn pf-cbtn--sec pf-cbtn--mini" onClick={() => setConfirmaRem(false)}>Cancelar</button>
        </div>
      )}
    </div>
  );
  const erroAvatar = ed && avatarErro && (
    <p className="pf-av-erro" role="alert"><span>{avatarErro}</span><button type="button" aria-label="Dispensar aviso" onClick={onFecharAvatarErro}><X size={12} strokeWidth={2} /></button></p>
  );

  const condicoes = (
    <>
      {estados.map((e) => {
        const vis = visualDaCondicao(e.conditionId);
        const max = e.nivelMaximo ?? api.condicoesDisponiveis.find((x) => x.slug === e.conditionId)?.nivel_maximo ?? 1;
        const nivel = e.nivel ?? 1;
        return (
          <span key={e.id} className="pf-cond" style={{ "--c": vis.cor } as CSSProperties}>
            <span className="pf-cond-in">
              <button type="button" className="pf-cond-abrir" aria-label={`Ver condição ${e.nome}`} onClick={() => onDetalhesCondicao(e.id)}>
                <vis.Icone size={15} strokeWidth={2} aria-hidden="true" />
                <b>{e.nome}</b>
                {max > 1 && <span className="pf-cond-niv" aria-label={`nível ${nivel} de ${max}`}>{Array.from({ length: max }, (_, i) => <i key={i} data-cheio={i < nivel ? "" : undefined} />)}</span>}
              </button>
              {ed && (
                <ComDica texto="Remover">{(alvo) => (
                  <button type="button" className="pf-cond-x" aria-label={`Remover condição ${e.nome}`} onClick={() => api.removerCondicao(e.id)} {...alvo}><X size={11} strokeWidth={2} /></button>
                )}</ComDica>
              )}
            </span>
          </span>
        );
      })}
      {estados.length === 0 && !ed && <p className="pf-sem-cond">Sem condições ativas</p>}
      {estados.length === 0 && ed && (
        <button type="button" className="pf-add-vazio" aria-label="Adicionar condição" onClick={onAdicionarCondicao}><Plus size={12} strokeWidth={2} /><span>Sem condições</span><small>Adicionar</small></button>
      )}
      {estados.length > 0 && ed && (
        <ComDica texto="Adicionar condição" lado="direita">{(alvo) => (
          <button type="button" className="pf-cond-mais" aria-label="Adicionar condição" onClick={onAdicionarCondicao} {...alvo}><Plus size={11} strokeWidth={2} /></button>
        )}</ComDica>
      )}
    </>
  );

  const codinome = (
    <span className="pf-cod">
      <ComDica texto={ranking ? "Rank do agente" : "Ranking não definido"}>{(alvo) => (
        <span className="pf-rank" data-vazio={ranking ? undefined : ""} tabIndex={0} {...alvo}><span>Rank</span><b>{ranking ?? "—"}</b></span>
      )}</ComDica>
      {codinomeTxt && <span>{codinomeTxt}</span>}
    </span>
  );
  const nome = <CampoNome nome={character.nome} editavel={ed} onGravar={api.editarNome} compacta={compacta} />;
  const rpi = <span className="pf-t pf-rpi" style={{ color: rpiCor }}><i />{nivelRpi ? `RPI nível ${nivelRpi}: ${rpiTxt}` : "Sem RPI ativo"}</span>;
  const atributos = (
    <div className="pf-atrs">
      {ATRIBUTOS.map((a) => {
        const valor = character.atributos[a.id];
        const k = { "--k": corDe(a.id) } as CSSProperties;
        if (evolucao && ed) {
          const def = api.regras?.atributos.find((x) => x.id === a.id);
          const min = def?.valor_minimo ?? 1, max = def?.valor_maximo ?? 5;
          return (
            <div key={a.id} className="pf-atrb" style={k}>
              <span className="pf-t">{a.nome}</span>
              <span className="pf-passo-mini">
                <button type="button" aria-label={`Reduzir ${a.nome}`} disabled={valor <= min} onClick={() => api.editarAtributo(a.id, valor - 1)}><Minus size={10} strokeWidth={2.5} /></button>
                <span>{valor}</span>
                <button type="button" aria-label={`Aumentar ${a.nome}`} disabled={valor >= max} onClick={() => api.editarAtributo(a.id, valor + 1)}><Plus size={10} strokeWidth={2.5} /></button>
              </span>
            </div>
          );
        }
        return (
          <button key={a.id} type="button" className="pf-atrb" style={k} aria-label={`Rolar ${a.nome}: d10 + ${valor}`} disabled={leitura} onClick={() => onRolarAtributo(a.id)}>
            <span className="pf-t">{a.nome}</span><b>{valor}</b>
          </button>
        );
      })}
    </div>
  );
  const metros = (
    <span>
      <ComDica texto="Andar">{(alvo) => <b tabIndex={0} aria-label={`${derivados.andar_m} metros, andar`} {...alvo}>{derivados.andar_m}m</b>}</ComDica>{" "}
      <ComDica texto="Correr">{(alvo) => <small tabIndex={0} aria-label={`${derivados.correr_m} metros, correr`} {...alvo}>· {derivados.correr_m}m</small>}</ComDica>
    </span>
  );
  const fixados = (
    <div className="pf-fix">
      <span className="pf-t">Fixados <span>{pins.length}/{fixTotal}</span></span>
      <div className="pf-fix-grade">
        {Array.from({ length: fixTotal }, (_, i) => <SlotFixado key={pins[i]?.id ?? `v${i}`} pin={pins[i]} onAbrir={onAbrirPin} />)}
      </div>
    </div>
  );

  const vitais = (
    <div>
      <div className="pf-cab"><b /><h3>Vitais</h3><i /></div>
      <MonitorVitais canais={canais} editavel={ed} compacta={compacta} onDefinir={onEditarRecurso} />
      {coll && (
        <section className="pf-coll" data-fim={coll.fim ? "" : undefined} style={{ "--k": coll.cor } as CSSProperties} aria-label={`Colapso ${coll.mental ? "mental" : "físico"}`}>
          <div>
            <span className="pf-coll-nome">
              <Activity size={13} strokeWidth={2} aria-hidden="true" />Colapso {coll.mental ? "mental" : "físico"}
              {ed && coll.estab && !coll.fim && (
                <button type="button" className="pf-cbtn pf-cbtn--sec" title="Retomar o avanço do Colapso" onClick={api.retomarColapso}><RotateCcw size={13} strokeWidth={2} />Retomar</button>
              )}
            </span>
            {!coll.estab && coll.cheio && !coll.fim && <span className="pf-coll-det" role="status">Teste decisivo a cada fim de rodada</span>}
          </div>
          <div>
            <div className="pf-coll-segtxt"><span>Segmentos</span><span>{coll.seg} / 3</span></div>
            <div className="pf-cseg">
              {[0, 1, 2].map((i) => {
                const rot = i < coll.seg ? `Segmento ${i + 1} atingido` : `Avançar Colapso para o segmento ${i + 1}`;
                return <button key={i} type="button" data-cheio={i < coll.seg ? "" : undefined} disabled={leitura || i !== coll.seg || coll.estab || coll.fim}
                  aria-label={rot} title={rot} onClick={api.avancarColapso} />;
              })}
            </div>
          </div>
          <div className="pf-coll-acoes">
            {ed && coll.cheio && !coll.estab && !coll.fim && (
              <button type="button" className="pf-cbtn" title="Fazer o teste decisivo do 3º segmento" onClick={onTesteDecisivo}><Dices size={13} strokeWidth={2} />Fazer teste</button>
            )}
            {ed && !coll.estab && !coll.fim && (
              <button type="button" className={coll.cheio ? "pf-cbtn pf-cbtn--sec" : "pf-cbtn"} title="Estabilizar Colapso — interrompe o avanço, não cura" onClick={api.estabilizarColapso}><ShieldPlus size={13} strokeWidth={2} />Estabilizar</button>
            )}
            {coll.fim && <span className="pf-coll-fim" role="status"><Skull size={13} strokeWidth={2} />{c?.desfecho === "coma" ? "Em coma" : "Morto"}</span>}
            {coll.estab && !coll.fim && <span className="pf-coll-estab"><ShieldCheck size={13} strokeWidth={2} />Estabilizado</span>}
          </div>
        </section>
      )}
    </div>
  );

  const amb = { "--lh": "var(--hx-amb)" } as CSSProperties;
  const acoes = (
    <div className="pf-col">
      <div className="pf-cab"><b /><h3>Ações</h3><i /></div>
      <div className="pf-linha pf-linha--recupera" onClick={recuperarTudo(paMax - pa, api.ajustarPa)}>
        <Zap size={14} strokeWidth={2} aria-hidden="true" /><button type="button" className="pf-rot" aria-label="Recuperar todos os PA" disabled={leitura}>PA</button>
        <span className="pf-dias">{dias(paMax, pa, "PA", (delta) => api.ajustarPa(delta))}</span>
        <span><b>{pa}</b><small>/{paMax}</small></span>
      </div>
      <div className="pf-linha pf-linha--recupera" onClick={recuperarTudo(reacMax - reac, api.ajustarReacoes)}>
        <RotateCcw size={14} strokeWidth={2} aria-hidden="true" /><button type="button" className="pf-rot" aria-label="Recuperar todas as Reações" disabled={leitura}>Reações</button>
        <span className="pf-dias">{dias(reacMax, reac, "Reação", (delta) => api.ajustarReacoes(delta))}</span>
        <span><b>{reac}</b><small>/{reacMax}</small></span>
      </div>
      <button type="button" className="pf-cat" disabled={leitura} onClick={onRolarDefesa}>Rolar defesa</button>
    </div>
  );
  const ruptura = (
    <div className="pf-col" style={amb}>
      <div className="pf-cab" style={{ "--k": "var(--hx-amb)" } as CSSProperties}><b /><h3>Ruptura</h3><i /></div>
      <div>
        {compacta && (
          <div className="pf-linha" style={amb}>
            <Footprints size={14} strokeWidth={2} aria-hidden="true" /><span className="pf-rot">Deslocamento</span>{metros}
          </div>
        )}
        <div className="pf-linha" style={amb}>
          <Activity size={14} strokeWidth={2} aria-hidden="true" /><span className="pf-rot">Integridade</span>
          <span className="pf-pval">
            {ed && <button type="button" className="pf-mini" aria-label="Reduzir Integridade" disabled={integridade <= 0} onClick={() => api.editarIntegridade(integridade - 1)}><Minus size={10} strokeWidth={2.5} /></button>}
            <span><b style={{ color: corIntegridade(integridade) }}>{integridade}</b><small>/{derivados.integridade_max}</small></span>
            {ed && <button type="button" className="pf-mini" aria-label="Aumentar Integridade" disabled={integridade >= derivados.integridade_max} onClick={() => api.editarIntegridade(integridade + 1)}><Plus size={10} strokeWidth={2.5} /></button>}
          </span>
        </div>
        <div className="pf-linha" style={amb}>
          <Gauge size={14} strokeWidth={2} aria-hidden="true" /><span className="pf-rot">Sobrecarga</span>
          <span className="pf-pval">
            {ed && <button type="button" className="pf-mini" aria-label="Reduzir Sobrecarga" disabled={sob <= 0} onClick={api.removerSobrecarga}><Minus size={10} strokeWidth={2.5} /></button>}
            <span><b style={{ color: "var(--hx-amb)" }}>{sob}</b><small>/{sobLim}</small></span>
            {ed && <button type="button" className="pf-mini" aria-label="Aumentar Sobrecarga" onClick={api.adicionarSobrecarga}><Plus size={10} strokeWidth={2.5} /></button>}
          </span>
        </div>
      </div>
      <button type="button" className="pf-cat pf-cat--surto" disabled={leitura} onClick={onEscolherSurto}>Surto de sobrecarga</button>
    </div>
  );
  const pericias = (
    <div className="pf-pers">
      <div className="pf-cab"><b /><h3>Perícias</h3><i />{evolucao && <small>Ajustando</small>}</div>
      <div className="pf-pers-grade">
        {[...(api.regras?.pericias ?? [])].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")).map((p) => (
          <LinhaPericia key={p.id} api={api} p={p} evolucao={evolucao && ed} limite={limitePericia} onRolar={onRolarPericia} />
        ))}
      </div>
    </div>
  );
  const erroFicha = api.erro && <p className="pf-erro-ficha" role="alert">{api.erro}</p>;

  // Celular (prancheta F-R3m): uma coluna; identidade em cartão, Deslocamento entra em Ruptura.
  if (compacta) {
    return (
      <div ref={setRaiz} className={`hx ${oxanium.variable} pf pf-aba rc-fundo-modulo`} data-compacta="" data-janela={estreita && !telaCompacta ? "" : undefined}>
        {erroFicha}
        <section className="pf-id" data-soltando={soltando ? "" : undefined} {...soltar}>
          <div className="pf-m-ava">{retrato}{controlesAvatar}</div>
          {codinome}
          {nome}
          {atributos}
          {rpi}
          {erroAvatar}
        </section>
        {vitais}
        <section className="pf-m-cond">
          <div className="pf-cab"><b /><h3>Condições</h3><i /></div>
          <div className="pf-conds">{condicoes}</div>
        </section>
        <div className="pf-m-grade">{acoes}{ruptura}</div>
        {pericias}
        {fixados}
      </div>
    );
  }

  return (
    <div ref={setRaiz} className={`hx ${oxanium.variable} pf pf-aba rc-fundo-modulo`}>
      <section className="pf-id" data-soltando={soltando ? "" : undefined} {...soltar}>
        {retrato}
        {controlesAvatar}
        {erroAvatar}
        <div className="pf-conds">{condicoes}</div>
        <div>{codinome}{nome}{rpi}{atributos}</div>
        <div className="pf-desl">
          <Footprints size={14} strokeWidth={2} aria-hidden="true" />
          <span>Deslocamento</span>
          {metros}
        </div>
        {fixados}
      </section>
      <section className="pf-leitura">
        {erroFicha}
        {vitais}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 32 }}>{acoes}{ruptura}</div>
        {pericias}
      </section>
    </div>
  );
}
