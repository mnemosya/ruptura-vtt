"use client";

/**
 * O Desafio de Acesso fora da mesa, com os mesmos casos das pranchetas
 * e o banco trocado por uma conta local. Serve para comparar com elas e
 * para jogar sem campanha: `?tela=jogador|cartao|lista|narrador|portas`, `&caso=0..3`.
 */

import { useRef, useState } from "react";
import {
  aplicarNoDesafio, desafioDoModelo, type DesafioAcesso, type DesafioGravado, fotoDoDesafio, MODELOS_DE_PORTA, tentativasPorAcao, type ModeloDeDesafio,
} from "@/features/vtt/dominio/desafioAcesso";
import type { EstadoPorta } from "@/features/vtt/dominio/paredes";
import { CamadaPortas } from "@/features/vtt/mapa/CamadaPortas";
import { CartaoPortaTrancada, JanelaAcessar } from "@/features/vtt/shell/desafio/JanelaAcessar";
import { CartaoContramedida, JanelaNarrador, ListaDeModelos } from "@/features/vtt/shell/desafio/JanelaNarrador";

const PORTA = { x: 505, y: 398 };
const OP = { id: "mar", nome: "Maru", sigla: "MAR" };
const CASOS: { m: ModeloDeDesafio; codigo: number[] }[] = [
  { m: MODELOS_DE_PORTA[3], codigo: [3, 5] },
  { m: { nome: "", mecanica: false, dados: [6, 6, 6], leitura: "confirmacao", tolerancia: 2, contramedida: "bloquear", texto: "Bloqueia a interface de intrusão até liberação autorizada e aciona a segurança responsável pelo terminal." }, codigo: [2, 5, 4] },
  { m: MODELOS_DE_PORTA[0], codigo: [3, 2] },
  { m: { nome: "", mecanica: true, dados: [6, 10], leitura: "direcional", tolerancia: 1, contramedida: "emperrar", texto: "Bloqueia a abertura até liberação autorizada e aciona um alarme." }, codigo: [4, 7] },
];

/** O que o banco manda ao jogador: sem o Código, e sem as posições na Confirmação. */
const paraJogador = (d: DesafioAcesso): DesafioAcesso => ({
  ...d, narrador: null, contramedida: d.narrador?.visivel || d.tolerancia === 0 ? d.contramedida : null,
  leituras: d.leituras.map((l) => (d.leitura === "direcional" ? l : { ...l, d: undefined })),
});

/** As portas do mapa: sem desafio, e com Tolerância cheia, no meio, em 0 e com 6 segmentos. */
const PORTAS = ([["trancada", 0, 0], ["trancada", 3, 3], ["trancada", 3, 1], ["trancada", 2, 0], ["trancada", 6, 4], ["fechada", 3, 3], ["aberta", 0, 0]] as [EstadoPorta, number, number][])
  .map(([estado, max, tol], i) => ({ id: `p${i}`, estado, max, tol, centro: { q: i * 1.6 - 5, r: -(i * 1.6 - 5) / 2 } }));

export function FolhasAcesso({ tela, caso }: { tela: string; caso: number }) {
  const { m, codigo } = CASOS[caso] ?? CASOS[0];
  const [d, setD] = useState<DesafioAcesso | null>(() => (tela === "lista" ? null : aplicarNoDesafio(null, "porta", { ...desafioDoModelo(m), codigo })));
  const [estado, setEstado] = useState<EstadoPorta>("trancada");
  const [auxilios, setAuxilios] = useState(0);
  const [riscos, setRiscos] = useState<ReadonlySet<string>>(new Set());
  const [vista, setVista] = useState(tela);
  const [marcador, setMarcador] = useState(false);
  const pilha = useRef<{ g: DesafioGravado | null; estado: EstadoPorta }[]>([]);
  const nivel = m.mecanica ? 4 : 3, max = tentativasPorAcao(nivel, auxilios);

  const mudar = (p: Partial<DesafioGravado> | null, op?: { estado?: EstadoPorta; desfazivel?: boolean }) => {
    if (op?.desfazivel) pilha.current.push({ g: d ? fotoDoDesafio(d) : null, estado });
    setD(p ? aplicarNoDesafio(d, "porta", p) : null);
    if (op?.estado) setEstado(op.estado);
  };
  const desfazer = () => {
    const f = pilha.current.pop();
    if (!f) return;
    setD(f.g ? aplicarNoDesafio(null, "porta", f.g) : null); setEstado(f.estado); setMarcador(!!f.g?.marcadorId);
    if (vista === "lista") setVista("narrador");
  };
  const tentar = async (v: number[]) => {
    if (!d) return false;
    const g = fotoDoDesafio(d), certo = v.join() === g.codigo.join(), feitas = (d.acoes[OP.id]?.feitas ?? 0) + 1, teto = d.acoes[OP.id]?.max ?? max;
    const depois = Math.max(0, d.tolerancia - 1), fim = !certo && feitas >= teto;
    const l = { v, op: OP, n: 0, ...(fim ? { f: { antes: d.tolerancia, depois } } : {}) };
    setD(aplicarNoDesafio(d, "porta", {
      leituras: [...g.leituras, l], superado: certo, tolerancia: fim ? depois : d.tolerancia,
      acoes: certo || fim ? {} : { [OP.id]: { feitas, max: teto } },
    }));
    if (certo) setEstado("fechada");
    return true;
  };
  const nada = () => {};

  return (
    <div className="rv-mesa" style={{ display: "block", background: "#02080d", position: "fixed", inset: 0 }}>
      <main className="rv-palco" style={{ position: "absolute", inset: "0 56px 96px 0", overflow: "hidden", background: "#02080d" }}>
        {vista === "portas" && (
          <svg viewBox="-330 -120 660 240" width={990} height={360} style={{ position: "absolute", left: 60, top: 120 }}>
            <CamadaPortas narrador={false} zoom={1} tam={36}
              portas={PORTAS.map((p) => ({ abertura: { id: p.id, estado: p.estado }, centro: p.centro })) as unknown as Parameters<typeof CamadaPortas>[0]["portas"]}
              desafios={new Map(PORTAS.filter((p) => p.max).map((p) => [p.id, aplicarNoDesafio(null, p.id, { ...desafioDoModelo(m), toleranciaMax: p.max, tolerancia: p.tol })]))}
              onUsar={async () => ({ ok: true })} onMenu={nada} onAcessar={() => "Fora de alcance"} onArrastar={nada} />
          </svg>
        )}
        {vista === "cartao" && d && (
          <CartaoPortaTrancada desafio={paraJogador(d)} porta={PORTA} operador={{ nivel, temKit: true }} auxilios={auxilios} onAuxilios={setAuxilios}
            onAcessar={() => setVista("jogador")} onFechar={nada} />
        )}
        {vista === "jogador" && d && (
          <JanelaAcessar desafio={paraJogador(d)} trancada={estado === "trancada"} porta={PORTA} token={OP} tentativas={max}
            riscos={riscos} onRiscos={setRiscos} onTentar={tentar}
            onEncerrar={async () => {
              const g = fotoDoDesafio(d), depois = Math.max(0, d.tolerancia - 1);
              g.leituras = g.leituras.map((l, i) => (i === g.leituras.length - 1 ? { ...l, f: { antes: d.tolerancia, depois } } : l));
              setD(aplicarNoDesafio(d, "porta", { leituras: g.leituras, tolerancia: depois, acoes: {} }));
            }} onAbrir={nada} onFechar={nada} />
        )}
        {vista === "lista" && (
          <ListaDeModelos desafio={d} porta={PORTA} temDesfazer={pilha.current.length > 0}
            onEscolher={(g, doZero) => { mudar(g, { estado: "trancada", desfazivel: !!d }); setVista(doZero ? "zero" : "narrador"); }}
            onVoltar={() => setVista("narrador")} onTirar={() => mudar(null, { desfazivel: true })} onDesfazer={desfazer} onFechar={nada} />
        )}
        {(vista === "narrador" || vista === "zero") && d && (
          <JanelaNarrador key={vista} desafio={d} estado={estado} porta={PORTA} temMarcador={marcador} temDesfazer={pilha.current.length > 0} comecaAjustando={vista === "zero"}
            onGravar={mudar} onMarcador={() => { mudar({ marcadorId: "m" }, { desfazivel: true }); setMarcador(true); }} onDesfazer={desfazer}
            onPronto={() => { pilha.current = []; setD({ ...d }); }} onTrocarModelo={() => setVista("lista")} onTirar={() => mudar(null, { desfazivel: true })} onAbrir={() => setEstado("aberta")} onFechar={() => setVista("contramedida")} />
        )}
        {vista === "contramedida" && d && (
          <CartaoContramedida desafio={d} porta={PORTA} temMarcador={marcador} onGravar={mudar} onMarcador={() => setMarcador(true)} onVer={() => setVista("narrador")} onFechar={nada} />
        )}
        {/* Quem joga, visto da tela do narrador. */}
        {vista === "narrador" && <button type="button" data-testid="simular" style={{ position: "absolute", left: 8, bottom: 8 }} onClick={() => void tentar(
          JSON.parse(document.body.dataset.tentar ?? "[1,1]") as number[])}>tenta</button>}
      </main>
    </div>
  );
}
