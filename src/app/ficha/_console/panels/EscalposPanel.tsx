"use client";

import { Select } from "../../../mesas/[campaignId]/vtt/_dados3d/ResultadoRolagem";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronDown, Cpu, Layers, Search, Trash2, Wrench, X, type LucideProps } from "lucide-react";
import { formatTechnicalContentField, type TechnicalContentItem } from "../../../../lib/content";
import type { InstalledEscalpo } from "../../../../lib/character";
import { ARS_CONTENT_ID, ARS_REGIOES, arsMitMax, type ArsRegiao } from "../../../../lib/character/escalpos";
import { dadosEscalpo, normalizarEscalpo, REGIOES_ESCALPOS, regiaoEscalpo } from "../../../../lib/character/escalpoPresentation";
import { marketEscalpoParents } from "../../../../lib/character/marketEscalpos";
import { itemDescription } from "../../../../lib/character/itemDescription";
import { lerCarteiraRpi, modeloDoRpi, nivelDoModeloRpi, SITUACOES_RPI, type RegistroRpi } from "../../../../lib/character/identity";
import { IconeModa } from "../../../_design/IconeModa";
import { oxanium } from "../../../_design/oxanium";
import { BODY_PATHS } from "../bodySilhouette";
import { EscalposIcon } from "../tabs";
import { useCentroDoConsole } from "../useCentroDoConsole";
import type { ConsoleApi } from "../types";
import { TextoComRegras } from "../TextoComRegras";
import { CabecalhoModulo } from "./CabecalhoModulo";
import { gatilhoMenuHud, MenuContextoHud, type AncoraMenuHud } from "./hud/MenuContextoHud";
import { CartaoListaHud } from "./hud/CartaoListaHud";
import { BarraCatalogoHud } from "./hud/BarraCatalogoHud";
import { EstadoVazioHud } from "./hud/EstadoVazioHud";
import { JanelaMercado } from "./hud/JanelaMercado";
import { FichaItemConteudo, type PecaHud } from "./hud/EquipamentoHud";
import "./hud/hud-base.css";
import { useCamada } from "../../../_design/camadas";
import "./hud/catalogo-magias.css";
import "./hud/escalpos.css";

const COR = "#00d4ff";
const moeda = (n: number) => `Ⱥ ${n.toLocaleString("pt-BR")}`;
const custo = (n: number | null) => n == null ? "—" : n ? `−${n}` : "0";
const ars = (item?: TechnicalContentItem) => item?.slug === ARS_CONTENT_ID;
const nomeInstalacao = (i: InstalledEscalpo, modelo?: TechnicalContentItem) => {
  const base = i.nomeCustomizado || modelo?.nome || i.contentId;
  if (i.contentId !== ARS_CONTENT_ID) return base;
  const regiao = ARS_REGIOES.find(r => r.id === i.regiaoArs);
  return `${base} · ${regiao?.nome ?? "região não informada"}`;
};
const integridadeEscalpo = (item?: TechnicalContentItem) => ars(item) ? 1 : dadosEscalpo(item).integridade;
const nomeDesgaste = (nivel: number) => ["Íntegro", "Danificado", "Inativo"][nivel] ?? "Desconhecido";
function IconeNeurais({ size = 24, ...props }: LucideProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
    <circle cx="7.5" cy="12" r="0.25" />
    <circle cx="10.5" cy="18" r="0.25" />
    <circle cx="12" cy="12.5" r="0.25" />
    <circle cx="4.5" cy="14" r="0.25" />
    <circle cx="13.5" cy="8" r="0.25" />
    <circle cx="16.5" cy="10" r="0.25" />
    <circle cx="14.5" cy="12" r="0.25" />
    <circle cx="14.5" cy="4" r="0.25" />
    <circle cx="8" cy="7.5" r="0.25" />
    <circle cx="9.5" cy="10" r="0.25" />
    <circle cx="14.5" cy="20" r="0.25" />
    <circle cx="11" cy="6.5" r="0.25" />
    <circle cx="12.5" cy="16" r="0.25" />
    <circle cx="18.5" cy="16" r="0.25" />
    <path d="M18.5,16.75a.75.75,0,1,1,.6993-1h1.7763a2.1261,2.1261,0,0,0-.1007-.4253,3.047,3.047,0,0,0,.84-1.0747H17.8281a2.2657,2.2657,0,0,1-1.5908-.6592l-1.1482-1.1482A.7373.7373,0,0,1,14.5,12.75a.75.75,0,0,1,0-1.5.7412.7412,0,0,1,.7237.62l1.3671,1.3671a1.7625,1.7625,0,0,0,1.2373.5127H21.896a2.8783,2.8783,0,0,0-.4762-2.5H18.8281a2.2657,2.2657,0,0,1-1.5908-.6592l-.1482-.1482A.7373.7373,0,0,1,16.5,10.75a.75.75,0,0,1,0-1.5.7412.7412,0,0,1,.7237.62l.3671.3671a1.7625,1.7625,0,0,0,1.2373.5127h2.1283a3.0524,3.0524,0,0,0-.5168-.3666A1.9965,1.9965,0,0,0,19,7c-.0649,0-.1263.0131-.19.0191a3.2,3.2,0,0,0,.1513-.6273l-1.199,1.199a2.2656,2.2656,0,0,1-1.5908.6592H14.1993a.75.75,0,1,1,0-.5h1.9726a1.7625,1.7625,0,0,0,1.2373-.5127l1.5584-1.5584a2.9716,2.9716,0,0,0-.54-1.4289H15.1993a.75.75,0,1,1,0-.5h2.7661A2.9754,2.9754,0,0,0,16,3a2,2,0,0,0-4,0,1.9935,1.9935,0,0,0-1.75-1.9748V2.1714a2.2364,2.2364,0,0,1-.6592,1.5913l-.8281.8281A1.7367,1.7367,0,0,0,8.25,5.8286v.972a.75.75,0,1,1-.5,0v-.972a2.2364,2.2364,0,0,1,.6592-1.5913l.8281-.8281A1.7367,1.7367,0,0,0,9.75,2.1714V1.0252A1.9935,1.9935,0,0,0,8,3,2.974,2.974,0,0,0,5.19,7.0191C5.1263,7.0131,5.0649,7,5,7a1.9876,1.9876,0,0,0-1.55.75h.7216a2.2656,2.2656,0,0,1,1.5908.6592l.8281.8281A1.7625,1.7625,0,0,0,7.8281,9.75h.9726a.75.75,0,1,1,0,.5H7.8281a2.2657,2.2657,0,0,1-1.5908-.6592l-.8281-.8281A1.7625,1.7625,0,0,0,4.1719,8.25H3.1483A1.9907,1.9907,0,0,0,3,9a1.9625,1.9625,0,0,0,.1942.8406l1.3966,1.3967a1.7625,1.7625,0,0,0,1.2373.5127h.9726a.75.75,0,1,1,0,.5H5.8281a2.2657,2.2657,0,0,1-1.5908-.6592L3.2366,10.59A2.9734,2.9734,0,0,0,2,13a2.92,2.92,0,0,0,.1041.75H3.8007a.75.75,0,1,1,0,.5H2.2855a3.0481,3.0481,0,0,0,.84,1.0747A1.9293,1.9293,0,0,0,3.1483,16.75H5.1719a1.7625,1.7625,0,0,0,1.2373-.5127l.8281-.8281A2.2657,2.2657,0,0,1,8.8281,14.75h.3438a1.7625,1.7625,0,0,0,1.2373-.5127l1.1482-1.1482A.737.737,0,0,1,11.25,12.5a.75.75,0,0,1,1.5,0,.741.741,0,0,1-.62.7237l-1.3671,1.3671a2.2656,2.2656,0,0,1-1.5908.6592H8.8281a1.7625,1.7625,0,0,0-1.2373.5127l-.8281.8281a2.2656,2.2656,0,0,1-1.5908.6592H3.45A1.9876,1.9876,0,0,0,5,18a2.9717,2.9717,0,0,0,.1061.75H8.1719a1.7625,1.7625,0,0,0,1.2373-.5127l.3671-.3671a.7412.7412,0,0,1,.7237-.62.75.75,0,0,1,0,1.5.7373.7373,0,0,1-.5891-.3074l-.1482.1482a2.2656,2.2656,0,0,1-1.5908.6592H5.2805A2.9942,2.9942,0,0,0,8,21a2,2,0,0,0,4,0,2,2,0,0,0,4,0,2.9754,2.9754,0,0,0,1.9654-.75H15.1993a.75.75,0,1,1,0-.5h3.2284a2.9727,2.9727,0,0,0,.5471-1.5H17.8281a2.2657,2.2657,0,0,1-1.5908-.6592l-.8281-.8281a1.7625,1.7625,0,0,0-1.2373-.5127h-.9726a.75.75,0,1,1,0-.5h.9726a2.2656,2.2656,0,0,1,1.5908.6592l.8281.8281a1.7625,1.7625,0,0,0,1.2373.5127H19.95a1.9872,1.9872,0,0,0,1.0253-1.5H19.1993A.7452.7452,0,0,1,18.5,16.75ZM11,7.25a.7455.7455,0,0,1-.25-1.4494V4a.25.25,0,0,1,.5,0V5.8006A.7455.7455,0,0,1,11,7.25Z" />
  </svg>;
}

function IconePernas({ size = 24, ...props }: LucideProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
    <path fillRule="evenodd" d="M8 2H16L17 10 14.5 13H9.5L7 10ZM12 5A2.5 2.5 0 1 0 12 10 2.5 2.5 0 0 0 12 5Z" />
    <path d="M9.5 15H14.5L15.5 19H19Q22 19 22 22H8Q6 22 6.5 20Z" />
  </svg>;
}

function IconeInternos({ size = 24, ...props }: LucideProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
    <path fillRule="evenodd" d="M8 2H16V5L21 7Q23 8 22 11L20 21H4L2 11Q1 8 3 7L8 5ZM9 8L6.5 12 9 16H15L17.5 12 15 8ZM10 10H14V14H10Z" />
  </svg>;
}

function IconeIdentidade({ size = 24, ...props }: LucideProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
    <path fillRule="evenodd" d="M2 11A10 10 0 0 1 22 11V15H19.7V11A7.7 7.7 0 0 0 4.3 11V14H2ZM6 11A6 6 0 0 1 18 11V15Q18 19 16.5 22L14.4 21Q15.7 18 15.7 15V11A3.7 3.7 0 1 0 8.3 11V15Q8.3 18 6.3 20L4.6 18.5Q6 17 6 15ZM10 11A2 2 0 1 1 14 11V15Q14 19.7 11.5 23L9.6 21.7Q11.7 18.5 11.7 15V11Z" />
  </svg>;
}

function IconeAuditivos({ size = 24, ...props }: LucideProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
    <path fillRule="evenodd" d="M12 1.5C6.6 1.5 2.5 5.5 2.5 10.7C2.5 13.6 4 16 6.2 17.6V19Q6.2 22.5 9.8 22.5C12.3 22.5 13.8 20.8 14.5 18.5Q14.9 17.2 16.6 16C19.8 13.7 21.5 11.5 21.5 8.9C21.5 4.4 17.5 1.5 12 1.5ZM7.2 7H10V10.3L13 13.3V17.5H10.6V14.3L7.2 10.9ZM14.5 5.5A3.4 3.4 0 1 0 14.5 12.3 3.4 3.4 0 0 0 14.5 5.5Z" />
    <circle cx="14.5" cy="8.9" r="1.5" />
  </svg>;
}

function IconeOpticos({ size = 24, ...props }: LucideProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
    <path fillRule="evenodd" d="M1 12C4.1 7.4 8 5 12 5S19.9 7.4 23 12C19.9 16.6 16 19 12 19S4.1 16.6 1 12ZM11.2 7.1A5 5 0 0 0 7.1 11.2H9.1A3 3 0 0 1 11.2 9.1ZM7.1 12.8A5 5 0 0 0 11.2 16.9V14.9A3 3 0 0 1 9.1 12.8ZM12.8 7.1V9.1A3 3 0 0 1 12.8 14.9V16.9A5 5 0 0 0 12.8 7.1Z" />
  </svg>;
}

function IconeBracos({ size = 24, ...props }: LucideProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
    <path fillRule="evenodd" d="M8 11V4.5A1.5 1.5 0 0 1 11 4.5V9H12.3V2.5A1.5 1.5 0 0 1 15.3 2.5V9H16.6V4A1.5 1.5 0 0 1 19.6 4V10H20.7V7.5A1.4 1.4 0 0 1 23.5 7.5V13.3Q23.5 17 20.1 19H9.8L2 12Q.9 10.8 2 9.7Q3.1 8.6 4.3 9.6L8 12.7ZM9.2 13.7L12.5 17H15V14.6H13.5L10.8 11.9ZM17 12V14.5H20.2V12Z" />
    <path fillRule="evenodd" d="M10 20.5H20V23H10Z" />
  </svg>;
}



const ICONES = { neurais: IconeNeurais, opticos: IconeOpticos, auditivos: IconeAuditivos, de_braco: IconeBracos, internos: IconeInternos, de_perna: IconePernas, de_moda: IconeModa, identidade: IconeIdentidade, proteses: Wrench, outros: Cpu };
const nomeNoSeletor = (r: (typeof REGIOES_ESCALPOS)[number]) => r.id === "de_braco" ? "Braço" : r.id === "de_perna" ? "Perna" : r.nome;
const TITULOS_VAZIOS: Record<keyof typeof ICONES, string> = {
  neurais: "Sem escalpos neurais", opticos: "Sem escalpos ópticos", auditivos: "Sem escalpos auditivos",
  de_braco: "Sem escalpos de braço", internos: "Sem escalpos internos", de_perna: "Sem escalpos de perna",
  de_moda: "Sem escalpos de moda", identidade: "Sem escalpos de identidade", proteses: "Sem escalpos de próteses", outros: "Sem outros escalpos",
};
type Registro = { id: string; nome: string; modelo?: TechnicalContentItem; instancia?: InstalledEscalpo; rpi?: RegistroRpi };
const regiaoRegistro = (r: Registro) => r.rpi ? "identidade" : regiaoEscalpo(r.modelo).id;
const estadoRpi = (rpi: RegistroRpi) => SITUACOES_RPI.find(opcao => opcao.valor === rpi.dados.situacao_rpi);
type EscalposApi = Pick<ConsoleApi, "character" | "derivados" | "catalogo" | "escalpos" | "glossario" | "somenteLeitura" | "alterarRpi">;
const NOS = [
  { id: "neurais", x: 38, y: 48, px: 160, py: 46 },
  { id: "opticos", x: 322, y: 48, px: 164, py: 56 },
  { id: "auditivos", x: 38, y: 173, px: 140, py: 60 },
  { id: "internos", x: 322, y: 173, px: 170, py: 181 },
  { id: "de_braco", x: 38, y: 298, px: 113, py: 212 },
  { id: "de_moda", x: 322, y: 298, px: 223, py: 216 },
  { id: "de_perna", x: 38, y: 423, px: 144, py: 352 },
  { id: "identidade", x: 322, y: 423, px: 214, py: 280 },
];

/** A aba é o corpo do personagem. O catálogo abre na mesma janela de Magias e Mercado. */
export function EscalposPanel({ api }: { api: EscalposApi }) {
  const recorteCorpo = useId();
  const [busca, setBusca] = useState("");
  const [regiao, setRegiao] = useState("todos");
  const [aberto, setAberto] = useState<{ id: string; remover?: boolean } | null>(null);
  const [pendenteAberto, setPendenteAberto] = useState(false);
  const [catalogoRegiao, setCatalogoRegiao] = useState<string | null>(null);
  const [menu, setMenu] = useState<(
    { tipo: "regiao"; id: string; nome: string } | { tipo: "instalacao"; id: string; nome: string }
  ) & { ancora: AncoraMenuHud } | null>(null);
  /* A primeira interação encerra a entrada até a aba ser remontada. */
  const [entradaEncerrada, setEntradaEncerrada] = useState(false);
  const [guia, setGuia] = useState(false);
  const publicados = api.escalpos.catalogo.filter(e => e.status === "published");
  const porSlug = new Map(publicados.map(e => [e.slug, e]));
  const arsComprada = (api.character.inventario ?? []).filter(i => i.itemSlug === ARS_CONTENT_ID).reduce((n, i) => n + i.quantidade, 0);
  const arsInstaladas = (api.character.escalpos_instalados ?? []).filter(i => i.contentId === ARS_CONTENT_ID && i.regiaoArs);
  const arsAtiva = arsInstaladas.some(i => i.arsAtiva);
  const modeloArs = porSlug.get(ARS_CONTENT_ID);
  const registros: Registro[] = (api.character.escalpos_instalados ?? [])
    .filter(i => !nivelDoModeloRpi(i.contentId))
    .map(i => ({ id: i.id, nome: nomeInstalacao(i, porSlug.get(i.contentId)), modelo: porSlug.get(i.contentId), instancia: i }));
  const carteiraRpi = lerCarteiraRpi(api.character);
  const rpis = carteiraRpi.registros.filter(r => !r.arquivado);
  const registrosRpi: Registro[] = rpis.map(rpi => {
    const modelo = porSlug.get(modeloDoRpi(rpi.nivel));
    return { id: rpi.id, nome: modelo?.nome ?? `RPI Forjado (Nível ${rpi.nivel})`, modelo, rpi };
  });
  const registrosDaRegiao = regiao === "identidade" ? [...registrosRpi, ...registros] : registros;
  const visiveis = registrosDaRegiao.filter(e => (regiao === "todos" || regiaoRegistro(e) === regiao)
    && normalizarEscalpo(`${e.nome} ${e.modelo?.descricaoCurta ?? ""} ${e.rpi?.dados.nome_registrado ?? ""}`).includes(normalizarEscalpo(busca.trim())));
  const custos = registros.map(i => integridadeEscalpo(i.modelo));
  const total = custos.every(n => n != null) ? custos.reduce<number>((s, n) => s + (n ?? 0), 0) : null;
  const atual = api.character.recursos_atuais?.integridade, max = api.derivados.integridade_max;
  const ativa = REGIOES_ESCALPOS.find(r => r.id === regiao);
  const IconeVazio = ativa ? ICONES[ativa.id] : EscalposIcon;
  const registro = registrosDaRegiao.find(r => r.id === aberto?.id);
  const registroDoMenu = menu?.tipo === "instalacao" ? registrosDaRegiao.find(r => r.id === menu.id) : undefined;
  const regiaoDoMenu = menu?.tipo === "regiao"
    ? REGIOES_ESCALPOS.find(r => r.id === menu.id)
    : registroDoMenu ? REGIOES_ESCALPOS.find(r => r.id === regiaoRegistro(registroDoMenu)) : undefined;
  const IconeMenu = regiaoDoMenu ? ICONES[regiaoDoMenu.id] : Cpu;
  const abrirMenuDaRegiao = (id: string, nome: string, ancora: AncoraMenuHud) =>
    setMenu({ tipo: "regiao", id, nome, ancora });
  const contar = (id: string) => registros.filter(e => regiaoRegistro(e) === id).length + (id === "identidade" ? rpis.length : 0);
  return <section className="rc-eq-outer" aria-label="Escalpos"><div className="rc-eq-card-outer rc-inv-moldura">
    <CabecalhoModulo id="ID://ESCALPOS" mod="MOD.SCALPS // 08" />
    <div className={`rc-inv hx rc-fundo-modulo rc-fundo-modulo--animado hs hs-motion ${oxanium.variable}`} data-testid="console-escalpos" data-entrada-encerrada={entradaEncerrada || undefined} onPointerDownCapture={() => setEntradaEncerrada(true)} onFocusCapture={() => setEntradaEncerrada(true)} style={{ ["--hs-cor" as string]: COR }}>
      <div className="hs-body-column">
        <div className="hs-body-tools">{regiao !== "todos" && <button type="button" onClick={() => setRegiao("todos")}>Ver todos os escalpos</button>}<button type="button" onClick={() => setGuia(true)} aria-label="Guia de escalpos"><BookOpen size={15} /></button></div>
        <nav className="hs-mobile-systems" aria-label="Sistemas de escalpos">{REGIOES_ESCALPOS.filter(r => NOS.some(n => n.id === r.id) || contar(r.id) > 0).map(r => { const Icon = ICONES[r.id]; return <button type="button" key={r.id} aria-pressed={regiao === r.id} onClick={() => setRegiao(regiao === r.id ? "todos" : r.id)} aria-haspopup="menu"
          {...gatilhoMenuHud<HTMLButtonElement>(ancora => abrirMenuDaRegiao(r.id, nomeNoSeletor(r), ancora))}><Icon size={16} /><span>{nomeNoSeletor(r)}</span></button>; })}</nav>
        <div className="hs-body-stage">
          <svg viewBox="0 0 360 535" role="group" aria-label="Filtrar escalpos por sistema corporal">
            <defs>{BODY_PATHS.map((p, i) => <clipPath key={i} id={`${recorteCorpo}-regiao-${i}`}><path d={p.d} /></clipPath>)}</defs>
            <g className="hs-corpo" aria-hidden="true"><g transform="translate(98 22) scale(.8)">{BODY_PATHS.map((p, i) => {
              const selecionado = ativa?.corpo === p.regiao;
              return <g key={i}>
                <path d={p.d} fill={p.fill} />
                <path d={p.d} fill={COR} fillOpacity={selecionado ? .08 : 0} />
                <path d={p.d} fill="none" clipPath={`url(#${recorteCorpo}-regiao-${i})`} stroke={COR} strokeOpacity={selecionado ? .9 : .1} strokeWidth={selecionado ? 1.6 : 1.2} strokeDasharray="3 3" />
              </g>;
            })}</g></g>
            {NOS.map(n => {
              const r = REGIOES_ESCALPOS.find(r => r.id === n.id)!, Icon = ICONES[r.id], quantidade = contar(r.id), selecionado = regiao === r.id;
              return <g key={r.id} className="hs-node-link" data-ativo={selecionado || undefined} style={{ ["--hs-delay" as string]: `${300 + NOS.indexOf(n) * 70}ms` }}>{r.corpo != null && <><path pathLength="1" d={`M${n.x} ${n.y}H${n.x < 180 ? 76 : 284}L${n.px} ${n.py}`} className="hs-wire" /><circle cx={n.px} cy={n.py} r="2" className="hs-wire-dot" /></>}<g className="hs-node" data-ativo={selecionado || undefined} data-ocupado={quantidade > 0 || undefined} role="button" tabIndex={0} aria-label={`${nomeNoSeletor(r)}: ${quantidade} ${quantidade === 1 ? "escalpo" : "escalpos"}`} aria-pressed={selecionado} aria-haspopup="menu" onClick={() => setRegiao(selecionado ? "todos" : r.id)}
                onContextMenu={gatilhoMenuHud<SVGGElement>(ancora => abrirMenuDaRegiao(r.id, r.nome, ancora)).onContextMenu}
                onKeyDown={e => {
                  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setRegiao(selecionado ? "todos" : r.id); }
                  else gatilhoMenuHud<SVGGElement>(ancora => abrirMenuDaRegiao(r.id, r.nome, ancora)).onKeyDown(e);
                }}>
                <rect x={n.x - 22} y={n.y - 22} width="44" height="44" className="hs-node-box" />
                <Icon x={n.x - 11} y={n.y - 11} width={22} height={22} strokeWidth={1.5} />
                <text x={n.x} y={n.y + 38} textAnchor="middle" className="hs-node-label">{nomeNoSeletor(r)}</text>
                {quantidade > 0 && <g aria-hidden="true"><rect x={n.x + 14} y={n.y - 27} width="18" height="18" className="hs-node-badge" /><text x={n.x + 23} y={n.y - 14} textAnchor="middle" className="hs-node-count">{quantidade}</text></g>}
              </g></g>;
            })}
          </svg>
        </div>
        <div className="hs-body-caption"><h3>{ativa?.nome ?? "Escalpos"}</h3><span className="hx-tag">{regiao === "todos" ? `${registros.length} ${registros.length === 1 ? "escalpo instalado" : "escalpos instalados"}` : regiao === "internos" && arsComprada > 0 ? `${contar(regiao)} instalado(s) · ${arsComprada} aguardando` : `${contar(regiao)} nesta região`}</span></div>
        <div className="hs-bio-stats hx-ch"><div><span className="hx-tag">Ânimo</span><strong>{api.character.atributos.animo}</strong></div><div><span className="hx-tag">Instalados</span><strong>{registros.length}</strong></div><div><span className="hx-tag">Integridade</span><strong>{custo(total)}</strong></div></div>
        <div className="hs-integrity"><span className="hx-tag">Integridade</span><span className="hs-integrity-track" aria-hidden="true"><i style={{ width: `${atual != null && max > 0 ? Math.max(0, Math.min(100, atual / max * 100)) : 0}%` }} /></span><strong>{atual ?? "—"}<small>/{max}</small></strong></div>
        {arsInstaladas.length > 0 && <div className="hs-ars-control"><span>ARS {arsAtiva ? "ativa" : "inativa"} · {arsInstaladas.length} {arsInstaladas.length === 1 ? "região" : "regiões"}</span>{!api.somenteLeitura && <button type="button" onClick={arsAtiva ? api.escalpos.desativarArs : api.escalpos.ativarArs}>{arsAtiva ? "Desativar" : "Ativar · 1 PA"}</button>}</div>}
      </div>
      <div className="hs-installed-column">
        <BarraCatalogoHud className="hs-toolbar" rotuloBusca="Buscar escalpo" busca={busca} onBuscar={setBusca} onAbrirCatalogo={() => setCatalogoRegiao("todos")} />
        {api.escalpos.erro && <p role="alert" className="hs-alert">Catálogo indisponível. Registros preservados.</p>}
        <div className="hs-installed-list hx-semsb">
          {REGIOES_ESCALPOS.map((r, i) => {
            const grupo = visiveis.filter(e => regiaoRegistro(e) === r.id);
            if (!grupo.length) return null;
            return <section key={r.id} className="hs-grupo" style={{ ["--hs-delay" as string]: `${240 + i * 50}ms` }}>
              <div className="hs-section-title"><span /> <h3>{r.nome}</h3><i /><small>{grupo.length}</small></div>
              {grupo.map(e => {
              const d = dadosEscalpo(e.modelo);
              const nivelRpi = e.rpi?.nivel;
              const estado = e.rpi ? estadoRpi(e.rpi)?.rotulo ?? "Situação não registrada" : nomeDesgaste(e.instancia?.desgaste ?? 0);
              return <CartaoListaHud key={e.id} className="hs-implant" ariaLabel={`Ver ${e.nome}`}
                nome={<>{e.rpi?.dados.nome_registrado || e.nome}{e.rpi && carteiraRpi.ativoId === e.id && <span className="hs-rpi-ativo">Ativo</span>}</>}
                subtitulo={`${e.modelo?.raridadeLabel ?? e.modelo?.raridade ?? "Modelo indisponível"} · ${estado}`} cor={COR}
                onClick={() => setAberto({ id: e.id })}
                {...(!api.somenteLeitura ? gatilhoMenuHud<HTMLButtonElement>(ancora =>
                  setMenu({ tipo: "instalacao", id: e.id, nome: e.nome, ancora })) : {})}
                metricas={nivelRpi ? [{ valor: nivelRpi, unidade: "nível", cor: COR }] : [
                  { valor: custo(integridadeEscalpo(e.modelo)), unidade: "INT", cor: "#00d4ff" },
                  { valor: e.instancia?.regiaoArs ? e.instancia.arsMitAtual ?? arsMitMax(e.instancia.regiaoArs) : d.modulos ?? "—", unidade: e.instancia?.regiaoArs ? "MIT" : "módulos", cor: "#ff8a1f" },
                ]} />;
            })}</section>;
          })}
          {arsComprada > 0 && (regiao === "todos" || regiao === "internos") && (!busca || normalizarEscalpo("armadura reativa subdérmica ars").includes(normalizarEscalpo(busca))) && <section className="hs-grupo"><div className="hs-section-title"><span /><h3>Internos · aguardando instalação</h3><i /><small>{arsComprada}</small></div><CartaoListaHud className="hs-implant" ariaLabel="Instalar ARS comprada" nome="Armadura Reativa Subdérmica (ARS)" subtitulo={`${arsComprada} ${arsComprada === 1 ? "unidade comprada" : "unidades compradas"} · ${modeloArs ? "escolher região" : "catálogo indisponível"}`} cor={COR} onClick={() => { if (modeloArs) setPendenteAberto(true); }} metricas={[{ valor: "−1", unidade: "INT/região", cor: "#00d4ff" }]} /></section>}
          {!visiveis.length && !(arsComprada > 0 && (regiao === "todos" || regiao === "internos") && (!busca || normalizarEscalpo("armadura reativa subdérmica ars").includes(normalizarEscalpo(busca)))) && (
            <EstadoVazioHud icone={<IconeVazio />} cor={COR}
              titulo={busca ? "Nada encontrado" : ativa ? TITULOS_VAZIOS[ativa.id] : "Sem escalpos"}
              descricao={busca ? `Nenhum escalpo corresponde a “${busca}”.` : "Explore os escalpos no catálogo. Depois do procedimento com o biomecânico, registre a instalação."}
            >
              {(busca || regiao !== "todos") && (
                <button type="button" onClick={() => { setBusca(""); setRegiao("todos"); }} className="hs-text-button">Ver todos os escalpos <ArrowRight size={13} /></button>
              )}
            </EstadoVazioHud>
          )}
        </div>
      </div>
    </div>
    {registro && <JanelaEscalpo titulo={registro.nome} onFechar={() => setAberto(null)}><FichaItemConteudo p={pecaEscalpo(registro, api)} voltar={() => setAberto(null)} /><AcoesEscalpo key={registro.id} registro={registro} api={api} confirmarAoAbrir={aberto?.remover} onConcluir={() => setAberto(null)} /></JanelaEscalpo>}
    {pendenteAberto && modeloArs && <JanelaEscalpo titulo="ARS comprada" onFechar={() => setPendenteAberto(false)}><FichaItemConteudo p={pecaEscalpo({ id: ARS_CONTENT_ID, nome: modeloArs.nome, modelo: modeloArs }, api)} voltar={() => setPendenteAberto(false)} /><AcoesEscalpo registro={{ id: ARS_CONTENT_ID, nome: modeloArs.nome, modelo: modeloArs }} api={api} onConcluir={() => setPendenteAberto(false)} /></JanelaEscalpo>}
    {menu && (menu.tipo === "regiao" || (registroDoMenu && !api.somenteLeitura)) && (
      <MenuContextoHud ancora={menu.ancora} titulo={menu.nome} cor={COR} icone={<IconeMenu size={18} />}
        detalhes={<span>{menu.tipo === "regiao" ? "Região do corpo" : regiaoDoMenu?.nome ?? "Escalpo instalado"}</span>}
        principal={menu.tipo === "regiao"
          ? { rotulo: "Abrir catálogo", agir: () => setCatalogoRegiao(menu.id) }
          : { rotulo: "Ver item", agir: () => setAberto({ id: menu.id }) }}
        onFechar={() => setMenu(null)}
        itens={menu.tipo === "instalacao"
          ? [{ rotulo: registroDoMenu?.rpi ? "Remover RPI…" : "Remover instalação…", icone: <Trash2 aria-hidden />, perigo: true, agir: () => setAberto({ id: menu.id, remover: true }) }]
          : []}
      />
    )}
    {catalogoRegiao !== null && <JanelaMercado titulo="Catálogo de escalpos" onFechar={() => setCatalogoRegiao(null)}>{fechar =>
      <CatalogoEscalpos api={api} regiaoInicial={catalogoRegiao} onFechar={fechar} />
    }</JanelaMercado>}
    {guia && <JanelaEscalpo titulo="Guia de escalpos" onFechar={() => setGuia(false)}><div className="hs-guide"><button type="button" className="hx-ch-hex hx-fechar" aria-label="Fechar" onClick={() => setGuia(false)}><X size={15} /></button><h2>Escalpos</h2><p>Corpo, máquina e runas. A Integridade, definida pelo Ânimo, mede a capacidade de suportar os escalpos.</p><h3>Instalação</h3><p>Exige um biomecânico e normalmente leva 1 hora. O serviço já está incluído quando oferecido pela clínica. Caso contrário, a referência é 20% do preço.</p><h3>Módulos</h3><p>Ocupam espaços próprios no escalpo e normalmente não reduzem a Integridade. Possuir um módulo não significa que esteja instalado.</p><h3>Desgaste</h3><p><b>1 · Danificado:</b> funções especiais e módulos ficam inativos; funções naturais permanecem.</p><p><b>2 · Inativo:</b> deixa de funcionar completamente, inclusive como substituto de uma parte natural.</p><h3>Reparo</h3><p>Cada ponto exige um biomecânico: normalmente 1 hora e cerca de 10% do preço. Descansos não removem Desgaste. Gás arcano e manutenção cotidiana fazem parte da rotina.</p></div></JanelaEscalpo>}
  </div></section>;
}

function pecaEscalpo(registro: Registro, api: EscalposApi): PecaHud {
  const { modelo, instancia } = registro, dados = dadosEscalpo(modelo);
  const rpi = registro.rpi;
  const r = rpi ? REGIOES_ESCALPOS.find(r => r.id === "identidade")! : regiaoEscalpo(modelo);
  const Icon = ICONES[r.id];
  const requisitos = formatTechnicalContentField(modelo?.requisitos);
  const modulos = modelo ? [...api.catalogo.values()].filter(m => m.categoria === "modulo_escalpo" && marketEscalpoParents(m, api.catalogo).includes(modelo.slug)) : [];
  return {
    id: registro.id, nome: registro.nome, categoria: "escalpo", categoriaRotulo: r.nome, corTema: COR, vertente: "nenhuma", raridade: modelo?.raridadeLabel ?? modelo?.raridade, onde: "equipado", espacos: dados.espacos ?? 0,
    identificacao: <span className="hs-ficha-badge"><span>{rpi ? "Registrado" : instancia ? "Instalado" : "Catálogo"}</span><b>{custo(integridadeEscalpo(modelo))} <small>INT</small></b></span>,
    icone: <Icon size={52} strokeWidth={1.2} color={COR} style={{ filter: `drop-shadow(0 0 12px ${COR})` }} />,
    linhas: [
      { rotulo: "Integridade", valor: integridadeEscalpo(modelo) == null ? "Não informada" : integridadeEscalpo(modelo) === 0 ? "Sem redução" : `${custo(integridadeEscalpo(modelo))} ao instalar` },
      ...(instancia?.regiaoArs ? [{ rotulo: "Região", valor: ARS_REGIOES.find(r => r.id === instancia.regiaoArs)?.nome ?? instancia.regiaoArs }, { rotulo: "MIT", valor: `${instancia.arsMitAtual ?? arsMitMax(instancia.regiaoArs)}/${arsMitMax(instancia.regiaoArs)}` }, { rotulo: "Estado", valor: instancia.arsAtiva ? "Ativa" : "Inativa" }] : []),
      ...(rpi ? [
        { rotulo: "Situação", valor: estadoRpi(rpi)?.rotulo ?? "Não registrada" },
        ...([
          ["Nome registrado", rpi.dados.nome_registrado], ["Ocupação", rpi.dados.ocupacao],
          ["Origem", rpi.dados.origem], ["Sinalizado por", rpi.dados.sinalizado_por],
          ["Alcance do registro", rpi.dados.alcance_registro], ["Credenciais", rpi.dados.credenciais],
        ] as const).flatMap(([rotulo, valor]) => valor?.trim() ? [{ rotulo, valor }] : []),
      ] : []),
      ...(instancia && !rpi ? [{ rotulo: "Desgaste", valor: `${instancia.desgaste ?? 0}/2 · ${nomeDesgaste(instancia.desgaste ?? 0)}` }] : []),
      ...(dados.modulos == null ? [] : [{ rotulo: "Módulos", valor: `${dados.modulos} ${dados.modulos === 1 ? "espaço" : "espaços"}` }]),
      ...(modelo?.preco == null ? [] : [{ rotulo: "Preço base", valor: moeda(modelo.preco) }]),
      ...dados.linhas.map(([k,v]) => ({ rotulo: k, valor: String(v) })),
      ...(requisitos ? [{ rotulo: "Requisitos", valor: requisitos }] : []),
    ],
    descricao: <><TextoComRegras texto={dados.descricao || modelo?.descricaoCurta || "Modelo indisponível. O registro de instalação está preservado."} glossario={api.glossario} />
      {rpi && rpi.historico.length > 0 && <details className="hs-rpi-historico"><summary>Histórico do RPI</summary>
        <ul>{[...rpi.historico].reverse().map(({ quando, evento }, i) => <li key={i}>
          {quando && <time dateTime={quando}>{quando.slice(0, 10).split("-").reverse().join("/")}</time>} {evento}
        </li>)}</ul>
      </details>}
      {modulos.length > 0 && <section className="hs-modules"><h3>Módulos compatíveis <small>{modulos.length}</small></h3>{modulos.map(m => {
        const quantidade = (api.character.inventario ?? []).filter(i => i.itemSlug === m.slug).reduce((s,i) => s + i.quantidade, 0);
        return <details key={m.slug}><summary><Layers size={14} /><span>{m.nome}{quantidade > 0 && <small>{quantidade} no inventário</small>}</span><ChevronDown size={13} /></summary><div><TextoComRegras texto={itemDescription(m)} glossario={api.glossario} /><p className="hs-module-price">{m.preco == null ? "Preço não informado" : moeda(m.preco)}</p></div></details>;
      })}<p className="hs-muted">Opções do catálogo; confirme os módulos instalados com o narrador.</p></section>}
    </>,
  };
}

function SeletorEstado<T extends string | number>({ titulo, opcoes, atual, onChange }: {
  titulo: string;
  opcoes: readonly { valor: T; rotulo: string }[];
  atual: string | number | undefined;
  onChange: (valor: T) => void;
}) {
  const grupo = useId();
  return <fieldset className="hs-wear">
    <legend>{titulo}</legend>
    <div className="hs-wear-options">
      {opcoes.map(({ valor, rotulo }, indice) => (
        <label key={valor} className="hs-wear-option" data-nivel={indice}>
          <input type="radio" name={grupo} value={valor} checked={atual === valor}
            onChange={() => onChange(valor)} />
          <span className="hs-wear-cell">
            {typeof valor === "number" && <span className="hs-wear-level">{valor}</span>}{" "}{rotulo}
          </span>
        </label>
      ))}
    </div>
  </fieldset>;
}

function AcoesRpi({ rpi, api, onConcluir, confirmarAoAbrir }: {
  rpi: RegistroRpi; api: EscalposApi; onConcluir: () => void; confirmarAoAbrir: boolean;
}) {
  const [confirmando, setConfirmando] = useState(confirmarAoAbrir);
  const [substitutoId, setSubstitutoId] = useState("");
  const carteira = lerCarteiraRpi(api.character);
  const ativo = carteira.ativoId === rpi.id;
  const alternativas = carteira.registros.filter(r => !r.arquivado && r.id !== rpi.id);
  const alterar = api.alterarRpi;
  if (!alterar) return null;
  return <footer className="hs-actions" data-instalado>
    <SeletorEstado titulo="Situação do RPI" opcoes={SITUACOES_RPI} atual={rpi.dados.situacao_rpi}
      onChange={situacao_rpi => alterar({ tipo: "editar", id: rpi.id, dados: { situacao_rpi } })} />
    {confirmando ? <>
      <p>Arquivar este RPI? O histórico continua no Dossiê.</p>
      {ativo && <Select label="RPI que ficará ativo" value={substitutoId}
        options={[
          { id: "", rotulo: "Sem RPI ativo" },
          ...alternativas.map((r, i) => ({ id: r.id, rotulo: `${r.dados.nome_registrado || `RPI ${i + 1}`} · Nível ${r.nivel}` })),
        ]}
        listaClassName="hs-rpi-lista"
        onChange={setSubstitutoId} />}
      <div>
        <button type="button" className="hs-back" onClick={() => setConfirmando(false)}><ArrowLeft size={14} /> Voltar</button>
        <button type="button" className="hs-remove hs-remove-confirm" onClick={() => {
          alterar({ tipo: "arquivar", id: rpi.id, substitutoId: ativo ? substitutoId || undefined : undefined });
          onConcluir();
        }}>Confirmar remoção</button>
      </div>
    </> : <div className="hs-rpi-acoes">
      {ativo ? <span className="hs-rpi-ativo">RPI ativo</span> : <button type="button" className="cm-aprender" onClick={() => alterar({ tipo: "ativar", id: rpi.id })}>Ativar RPI</button>}
      <button type="button" className="hs-remove" onClick={() => setConfirmando(true)}><Trash2 size={14} /> Remover RPI</button>
    </div>}
  </footer>;
}

function AcoesEscalpo({ registro, api, onConcluir, confirmarAoAbrir = false }: {
  registro: Registro; api: EscalposApi; onConcluir: () => void; confirmarAoAbrir?: boolean;
}) {
  const [confirmando, setConfirmando] = useState(confirmarAoAbrir);
  const [regiaoArs, setRegiaoArs] = useState<ArsRegiao | "">("");
  if (api.somenteLeitura) return null;
  if (registro.rpi) return <AcoesRpi rpi={registro.rpi} api={api} onConcluir={onConcluir} confirmarAoAbrir={confirmarAoAbrir} />;
  if (!registro.instancia && !registro.modelo) return null;
  const remover = !!registro.instancia;
  const escolherArs = !remover && ars(registro.modelo);
  const registrarRpi = !remover && !!nivelDoModeloRpi(registro.modelo?.slug);
  const ocupadas = new Set((api.character.escalpos_instalados ?? []).filter(i => i.contentId === ARS_CONTENT_ID).map(i => i.regiaoArs));
  const selecionada = ARS_REGIOES.find(r => r.id === regiaoArs);
  const arsNaMochila = escolherArs && (api.character.inventario ?? []).some(i => i.itemSlug === ARS_CONTENT_ID && i.quantidade > 0);
  const instancia = registro.instancia;
  return <footer className="hs-actions" data-instalado={remover || undefined}>
    {instancia && (
      <SeletorEstado titulo="Desgaste" atual={instancia.desgaste ?? 0}
        opcoes={([0, 1, 2] as const).map(valor => ({ valor, rotulo: nomeDesgaste(valor) }))}
        onChange={nivel => api.escalpos.definirDesgaste(instancia.id, nivel)} />
    )}
    {confirmando ? <>
      <p>{remover ? "Remover o registro e seus modificadores automáticos?" : registrarRpi ? "Adicionar à carteira um RPI já obtido durante o jogo?" : `O procedimento já foi realizado? ${selecionada ? `${selecionada.nome}: ${selecionada.mit} MIT, 1 espaço e −1 Integridade. ` : ""}${arsNaMochila ? "Uma ARS já comprada será retirada da mochila. " : "O registro não compra o escalpo nem retira itens do inventário. "}A Integridade atual não é ajustada automaticamente.`}</p>
      {escolherArs && <label className="hs-region-label">Região da ARS<select aria-label="Região da ARS" value={regiaoArs} onChange={e => setRegiaoArs(e.target.value as ArsRegiao | "")}><option value="">Selecione uma região</option>{ARS_REGIOES.map(r => <option key={r.id} value={r.id} disabled={ocupadas.has(r.id)}>{r.nome} · {r.mit} MIT · Ⱥ 1.500{ocupadas.has(r.id) ? " · instalada" : ""}</option>)}</select></label>}
      {escolherArs && ocupadas.size >= ARS_REGIOES.length && <p>Todas as regiões já estão registradas.</p>}
      <div><button type="button" className="hs-back" onClick={() => setConfirmando(false)}><ArrowLeft size={14} /> Voltar</button><button type="button" className={remover ? "hs-remove hs-remove-confirm" : "cm-aprender"} disabled={escolherArs && (!regiaoArs || ocupadas.has(regiaoArs))} onClick={() => { if (instancia) api.escalpos.remover(instancia.id); else api.escalpos.instalar(registro.modelo!.slug, escolherArs ? regiaoArs as ArsRegiao : undefined); onConcluir(); setConfirmando(false); }}>{remover ? "Confirmar remoção" : registrarRpi ? "Confirmar registro" : "Confirmar instalação"}</button></div>
    </>
    : <button type="button" className={remover ? "hs-remove" : "cm-aprender"} onClick={() => setConfirmando(true)}>{remover ? <Trash2 size={14} /> : <Wrench size={14} />}{remover ? "Remover instalação" : registrarRpi ? "Registrar RPI" : "Registrar instalação"}</button>}
  </footer>;
}

/** Mesma casca, grade, filtros e ficha lateral do catálogo de Magias. */
function CatalogoEscalpos({ api, onFechar, regiaoInicial }: { api: EscalposApi; onFechar: () => void; regiaoInicial: string }) {
  const [regiao, setRegiao] = useState(regiaoInicial), [busca, setBusca] = useState("");
  const [selecionado, setSelecionado] = useState<string | null>(null), [detalhe, setDetalhe] = useState(false);
  const catalogo = api.escalpos.catalogo.filter(e => e.status === "published");
  const visiveis = catalogo.filter(e => (regiao === "todos" || regiaoEscalpo(e).id === regiao) && normalizarEscalpo(`${e.nome} ${e.descricaoCurta ?? ""}`).includes(normalizarEscalpo(busca.trim())));
  const alvo = visiveis.find(e => e.slug === selecionado) ?? visiveis[0];
  const instalados = api.character.escalpos_instalados ?? [];
  const escolherRegiao = (id: string) => { setRegiao(id); setSelecionado(null); setDetalhe(false); };
  const registro = alvo ? { id: alvo.slug, nome: alvo.nome, modelo: alvo } : null;
  return <div className={`hx cm-janela hs-catalog ${oxanium.variable}`} data-detalhe={detalhe || undefined} style={{ ["--cm-cor" as string]: COR, ["--cm-item-cor" as string]: COR }}>
    <header className="cm-cabecalho"><div><span className="hx-mono cm-sobretitulo">// Arquivo de escalpos</span><h2 className="hx-display">Catálogo de escalpos<span>.</span></h2></div><button type="button" className="hx-fechar-quad cm-fechar" aria-label="Fechar catálogo de escalpos" onClick={onFechar}><X size={16} /></button></header>
    <div className="cm-corpo"><nav className="cm-vertentes" aria-label="Categorias de escalpos"><button type="button" className="cm-vertente" aria-pressed={regiao === "todos"} onClick={() => escolherRegiao("todos")}><span className="cm-fio" /><Cpu size={18} /><span>Todos</span><small>{catalogo.length}</small></button>{REGIOES_ESCALPOS.filter(r => catalogo.some(e => regiaoEscalpo(e).id === r.id)).map(r => { const Icon = ICONES[r.id]; return <button type="button" key={r.id} className="cm-vertente" aria-pressed={regiao === r.id} onClick={() => escolherRegiao(r.id)}><span className="cm-fio" /><Icon size={18} /><span>{r.nome}</span><small>{catalogo.filter(e => regiaoEscalpo(e).id === r.id).length}</small></button>; })}</nav>
      <div className="cm-catalogo"><div className="cm-busca-faixa"><label className="cm-busca"><Search size={15} /><input type="search" aria-label="Buscar escalpo no catálogo" placeholder="Buscar escalpo ou efeito…" value={busca} onChange={e => { setBusca(e.target.value); setDetalhe(false); }} /></label></div><div className="cm-lista">{REGIOES_ESCALPOS.map(r => { const grupo = visiveis.filter(e => regiaoEscalpo(e).id === r.id), Icon = ICONES[r.id]; if (!grupo.length) return null; return <section key={r.id}><div className="cm-secao"><Icon size={16} /><span className="hx-display">{r.nome}</span><small>{grupo.length}</small><span className="cm-traco" /></div><div className="cm-grade">{grupo.map(e => <button type="button" key={e.slug} className="cm-carta" aria-label={`Ver ${e.nome}`} aria-pressed={alvo?.slug === e.slug} onClick={() => { setSelecionado(e.slug); setDetalhe(true); }}><span className="cm-carta-arte"><Icon size={32} strokeWidth={1.3} /></span><span className="cm-carta-info"><strong className="hx-display">{e.nome}</strong><span className="cm-carta-meta">{custo(integridadeEscalpo(e))} INT <span>{ars(e) ? `${instalados.filter(i => i.contentId === e.slug && i.regiaoArs).length}/4 regiões` : instalados.some(i => i.contentId === e.slug) ? <><Check size={12} /> Instalado</> : e.preco == null ? "—" : moeda(e.preco)}</span></span></span></button>)}</div></section>; })}{!visiveis.length && <p className="cm-vazio">{api.escalpos.erro ? "Catálogo indisponível." : "Nenhum escalpo corresponde à busca."}</p>}</div></div>
      <aside className="cm-detalhe" aria-label="Detalhes do escalpo">{registro ? <><div className="cm-detalhe-voltar"><button type="button" onClick={() => setDetalhe(false)}>← Voltar ao catálogo</button></div><FichaItemConteudo key={registro.id} p={pecaEscalpo(registro, api)} /><AcoesEscalpo key={`acao:${registro.id}`} registro={registro} api={api} onConcluir={() => { /* Mantém o catálogo aberto, como ao aprender magias. */ }} /></> : <p className="cm-vazio">Selecione um escalpo para consultar seus detalhes.</p>}</aside>
    </div>
  </div>;
}

/** Ficha chanfrada compartilhada com Equipamento e Inventário; Escape e foco ficam no dossiê. */
function JanelaEscalpo({ titulo, onFechar, children }: { titulo: string; onFechar: () => void; children: ReactNode }) {
  const centro = useCentroDoConsole();
  const ref = useRef<HTMLDivElement>(null), fecharRef = useRef(onFechar);
  fecharRef.current = onFechar;
  useEffect(() => {
    const origem = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    ref.current?.querySelector<HTMLButtonElement>("button")?.focus();
    return () => { origem?.focus(); };
  }, []);
  // Esc e Tab pela pilha de camadas. O Códex aberto de um termo do dossiê
  // é a camada de cima e recebe o Esc antes.
  useCamada({ aberta: true, fechar: () => fecharRef.current(), raiz: ref, modal: true });
  return createPortal(
    <div className={`hx hs-backdrop ${oxanium.variable}`} onMouseDown={e => { if (e.target === e.currentTarget) onFechar(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={titulo} className="hs-dialog hx-edge hx-ch hx-pop"
        style={centro ? { position: "absolute", left: centro.x, top: centro.y, translate: "-50% -50%" } : undefined}>
        <div className="hs-dialog-inner hx-ch">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
