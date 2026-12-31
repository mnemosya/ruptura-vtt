"use client";

/**
 * JANELA PARTICIPANTES — porte da prancheta "B · Janela" (narrador) e
 * "B2 · Jogador" do canvas "Aba Participantes — redesign".
 *
 * Só janela: abre pelo Menu da mesa e absorveu "Jogadores e convites".
 * Três colunas: filtros, grade de cards (um por conta da mesa, com o
 * personagem que ela joga) e o detalhe de quem está selecionado — que
 * vira o formulário de convite quando o narrador convida.
 *
 * Estados que a janela nunca mistura:
 *   · presença: só afirma "Na mesa"/"Ausente" com o canal sincronizado
 *     (`participantesModelo.ts`); fora disso, um grupo só e um aviso;
 *   · ações que apagam (remover jogador, revogar convite) esperam os
 *     5 s do "Desfazer" antes de ir ao servidor; fechar a janela
 *     confirma na hora o que estava esperando;
 *   · trocar jogador vai ao servidor na hora, e o Desfazer devolve.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Copy, Crosshair, Link2, MessageSquare, RotateCw, UserPlus, Users, X } from "lucide-react";
import { useCamada } from "@/hooks/camadas";
import { useCampaignSession } from "@/features/campanhas/sessao/CampaignRealtimeProvider";
import { estadoPresenca, presencaDisponivel, ordenarParticipantes, type EstadoPresenca } from "@/features/vtt/painel/participantesModelo";
import {
  enviarSussurroAction,
  lerPersonagensDaMesaAction,
  trocarJogadorAction,
  type PersonagemDaMesa,
} from "@/features/vtt/painel/acoes/participantesJanela";
import {
  criarConviteAction,
  enviarConviteAction,
  lerJogadoresConvitesAction,
  lerLinkConviteAction,
  removerParticipanteAction,
  revogarConviteAction,
  type ConviteAdmin,
} from "@/features/vtt/painel/acoes/administracaoPainel";
import { iniciaisDe } from "@/features/vtt/painel/chatModelo";
import { AvatarUsuario } from "@/components/ui/AvatarUsuario";
import "../organizador/organizador.css";
import "./participantes.css";

const SAIDA_MS = 160;
const DESFAZER_MS = 5000;
const AVISO_MS = 2600;
const ARMADO_MS = 4000;

type Filtro = "todos" | "mesa" | "ausentes" | "convites";
type Pendente = { tipo: "remover"; userId: string; nome: string } | { tipo: "revogar"; id: string };
type Toast = { txt: string; erro?: boolean; desfazer?: () => void; n: number };

const PRESENCA_CARD: Record<EstadoPresenca, { txt: string | null; cor: string; ponto: string }> = {
  online: { txt: "Online", cor: "var(--og-ok)", ponto: "var(--og-ok)" },
  offline: { txt: "Ausente", cor: "var(--og-apagado)", ponto: "var(--og-faint)" },
  conectando: { txt: "Conectando", cor: "var(--og-am)", ponto: "var(--og-am)" },
  indisponivel: { txt: null, cor: "var(--og-apagado)", ponto: "transparent" },
};

function nomeDoConvite(c: ConviteAdmin) {
  return c.label ?? c.email ?? (c.kind === "email" ? "Convite por e-mail" : "Convite por link");
}

export function JanelaParticipantes({
  campaignId,
  onFechar: fecharDeVez,
  onAbrirFicha,
  tokenDoPersonagem,
  onFocarToken,
  fixture,
}: {
  campaignId: string;
  onFechar: () => void;
  onAbrirFicha?: (characterId: string) => void;
  /** Token do personagem na cena aberta, quando ele está nela e é visível para quem olha. */
  tokenDoPersonagem?: (characterId: string) => string | null;
  onFocarToken?: (tokenId: string) => void;
  /** Dados prontos, só para a galeria em `/dev/estilos` — nunca usado pela mesa real. */
  fixture?: { personagens: PersonagemDaMesa[]; convites: ConviteAdmin[] };
}) {
  const { roster, onlineUserIds, presenceSyncStatus, reloadMembers, sessionError, isNarrator: narr, viewer } = useCampaignSession();
  const eu = viewer.userId;

  // ── Abrir / fechar (mesma coreografia do Organizador) ──
  const [montado, setMontado] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const saida = useRef<ReturnType<typeof setTimeout> | null>(null);
  const janela = useRef<HTMLDivElement>(null);

  // ── Dados ──
  const [personagens, setPersonagens] = useState<PersonagemDaMesa[] | null>(null);
  const [erroPersonagens, setErroPersonagens] = useState<string | null>(null);
  const [convites, setConvites] = useState<ConviteAdmin[] | null>(null);
  const [erroConvites, setErroConvites] = useState<string | null>(null);

  // ── Interface ──
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [sel, setSel] = useState<string | null>(null);
  const [charIdx, setCharIdx] = useState(0);
  const [modo, setModo] = useState<"pessoa" | "convidar">("pessoa");
  const [suss, setSuss] = useState(false);
  const [texto, setTexto] = useState("");
  const [trocar, setTrocar] = useState(false);
  const [remArmado, setRemArmado] = useState(false);
  const [revArmado, setRevArmado] = useState<string | null>(null);
  const [aba, setAba] = useState<"email" | "link">("email");
  const [email, setEmail] = useState("");
  const [rotulo, setRotulo] = useState("");
  const [gerado, setGerado] = useState<{ link: string; aviso: boolean } | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [conviteCopiado, setConviteCopiado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [pendente, setPendente] = useState<Pendente | null>(null);

  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const relogio = (chave: string, ms: number, fn: () => void) => {
    clearTimeout(timers.current[chave]);
    timers.current[chave] = setTimeout(fn, ms);
  };
  useEffect(() => () => { for (const t of Object.values(timers.current)) clearTimeout(t); }, []);

  const avisar = useCallback((txt: string, extra?: { erro?: boolean; desfazer?: () => void }) => {
    setToast({ txt, ...extra, n: Date.now() });
    clearTimeout(timers.current.toast);
    timers.current.toast = setTimeout(() => setToast(null), extra?.desfazer ? DESFAZER_MS : AVISO_MS);
  }, []);

  const carregarPersonagens = useCallback(async () => {
    if (fixture) { setPersonagens(fixture.personagens); return; }
    const r = await lerPersonagensDaMesaAction(campaignId);
    if (r.ok && r.dados) { setPersonagens(r.dados); setErroPersonagens(null); }
    else setErroPersonagens(r.erro ?? "Falha ao ler os personagens da mesa.");
  }, [campaignId, fixture]);

  const carregarConvites = useCallback(async () => {
    if (!narr) return;
    if (fixture) { setConvites(fixture.convites); return; }
    const r = await lerJogadoresConvitesAction(campaignId);
    if (r.ok && r.dados) { setConvites(r.dados.convites); setErroConvites(null); }
    else setErroConvites(r.erro ?? "Falha ao ler os convites.");
  }, [campaignId, narr, fixture]);

  const recarregar = useCallback(() => {
    reloadMembers();
    void carregarPersonagens();
    void carregarConvites();
  }, [reloadMembers, carregarPersonagens, carregarConvites]);

  useEffect(() => { setMontado(true); recarregar(); }, [recarregar]);
  useEffect(() => {
    window.addEventListener("focus", recarregar);
    return () => window.removeEventListener("focus", recarregar);
  }, [recarregar]);

  // ── Ações que esperam o Desfazer ──
  const pendenteRef = useRef<Pendente | null>(null);
  pendenteRef.current = pendente;

  const confirmarPendente = useCallback(async (p: Pendente) => {
    clearTimeout(timers.current.pendente);
    setPendente((atual) => (atual === p ? null : atual));
    const r = p.tipo === "remover"
      ? await removerParticipanteAction(campaignId, p.userId)
      : await revogarConviteAction(campaignId, p.id);
    if (!r.ok) avisar(r.erro ?? "A operação foi recusada.", { erro: true });
    if (p.tipo === "remover") { reloadMembers(); void carregarPersonagens(); }
    else void carregarConvites();
  }, [campaignId, avisar, reloadMembers, carregarPersonagens, carregarConvites]);

  const adiar = useCallback((p: Pendente, txt: string) => {
    // Uma de cada vez: a anterior vai ao servidor antes de a nova esperar.
    if (pendenteRef.current) void confirmarPendente(pendenteRef.current);
    setPendente(p);
    clearTimeout(timers.current.pendente);
    timers.current.pendente = setTimeout(() => void confirmarPendente(p), DESFAZER_MS);
    avisar(txt, {
      desfazer: () => {
        clearTimeout(timers.current.pendente);
        setPendente(null);
        setToast(null);
      },
    });
  }, [avisar, confirmarPendente]);

  // Fechou a janela com algo esperando: confirma agora, não descarta.
  useEffect(() => () => { if (pendenteRef.current) void confirmarPendente(pendenteRef.current); }, [confirmarPendente]);

  const onFechar = useCallback(() => {
    if (saida.current) return;
    const reduz = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setSaindo(true);
    saida.current = setTimeout(fecharDeVez, reduz ? 1 : SAIDA_MS);
  }, [fecharDeVez]);
  useEffect(() => () => { if (saida.current) clearTimeout(saida.current); }, []);

  // Esc fecha primeiro o que está aberto dentro da janela.
  useCamada({
    aberta: montado,
    fechar: trocar ? () => setTrocar(false) : suss ? () => setSuss(false) : modo === "convidar" ? () => setModo("pessoa") : onFechar,
    raiz: janela,
    modal: true,
  });

  // ── Derivados ──
  const sync = presencaDisponivel(presenceSyncStatus);
  const pessoas = useMemo(
    () => ordenarParticipantes(roster).filter((p) => !(pendente?.tipo === "remover" && pendente.userId === p.userId)),
    [roster, pendente],
  );
  const personagensDe = useMemo(() => {
    const m = new Map<string, PersonagemDaMesa[]>();
    for (const c of personagens ?? []) for (const k of c.controladores) (m.get(k.userId) ?? m.set(k.userId, []).get(k.userId)!).push(c);
    return m;
  }, [personagens]);
  const presencaDe = (userId: string) => estadoPresenca(presenceSyncStatus, onlineUserIds, userId);
  const naMesa = pessoas.filter((p) => presencaDe(p.userId) === "online");
  const ausentes = pessoas.filter((p) => presencaDe(p.userId) === "offline");
  const convitesAtivos = useMemo(
    () => (narr ? (convites ?? []).filter((c) => c.ativo && !c.ativadoEm && !(pendente?.tipo === "revogar" && pendente.id === c.id)) : []),
    [narr, convites, pendente],
  );

  const pessoa = pessoas.find((p) => p.userId === sel) ?? null;
  useEffect(() => { if (sel && !pessoas.some((p) => p.userId === sel)) setSel(null); }, [sel, pessoas]);

  const selecionar = (userId: string) => {
    setSel(userId); setCharIdx(0); setModo("pessoa"); setSuss(false); setTrocar(false); setRemArmado(false);
  };

  async function copiarConvite(v: ConviteAdmin) {
    if (ocupado) return;
    setOcupado(`copiar:${v.id}`);
    const pedido = lerLinkConviteAction(campaignId, v.id, window.location.origin);
    try {
      // A cópia começa ainda no clique: o Safari recusa se esperar o servidor antes.
      const texto = pedido.then((r) => {
        if (!r.dados) throw new Error("sem link");
        return new Blob([r.dados.link], { type: "text/plain" });
      });
      texto.catch(() => undefined);
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": texto })]);
      setConviteCopiado(v.id);
      relogio("conviteCopiado", 2000, () => setConviteCopiado(null));
      avisar("Link copiado.");
    } catch {
      const r = await pedido.catch(() => null);
      avisar(r?.erro ?? "Não foi possível copiar o link.", { erro: true });
    } finally {
      setOcupado(null);
    }
  }

  // ── Cards ──
  const card = (p: (typeof pessoas)[number]) => {
    const chars = personagensDe.get(p.userId) ?? [];
    const c = chars[0];
    const pres = presencaDe(p.userId);
    const pc = PRESENCA_CARD[pres];
    const fora = pres === "offline";
    const ehEu = p.userId === eu;
    const on = modo === "pessoa" && sel === p.userId;
    const narrador = p.role === "narrator";
    const nome = narrador || !c ? p.displayName : c.nome;
    const meta = narrador
      ? (ehEu ? "Você" : "Conduz a mesa")
      : !c
        ? (personagens ? "Sem personagem" : "Jogador")
        : [ehEu ? "Você" : p.displayName, c.classe].filter(Boolean).join(" · ");
    const tom = fora ? "fora" : narrador ? "am" : undefined;
    const retrato = !narrador && c?.avatarUrl ? c.avatarUrl : null;
    // Card da PESSOA (narrador, ou jogador sem personagem): o rosto é o da conta.
    const contaNoCard = narrador || (!c && !!personagens);
    const selo = narrador ? "Narrador" : pc.txt;
    return (
      <button key={p.userId} type="button" className="pt-card" aria-pressed={on} data-fora={fora || undefined}
        onClick={() => selecionar(p.userId)} data-testid="participantes-card">
        <span className="pt-arte" data-tom={tom} data-vazio={!narrador && !c ? "" : undefined}>
          {retrato
            ? <img src={retrato} alt="" draggable={false} />
            : contaNoCard
              ? <AvatarUsuario userId={p.userId} fallback={<span className="pt-mono" aria-hidden="true">{iniciaisDe(nome)}</span>} />
              : <span className="pt-mono" aria-hidden="true">{iniciaisDe(nome)}</span>}
          {selo && (
            <span className="pt-selo" style={{ "--pt-cor": narrador ? "var(--og-am)" : pc.cor, "--pt-ponto": pc.ponto } as React.CSSProperties}>
              <b />{selo}
            </span>
          )}
          {on && <span className="pt-canto" aria-hidden="true" />}
          {chars.length > 1 && <span className="pt-extra">+{chars.length - 1} personagem</span>}
        </span>
        <span className="pt-rodape">
          <span className="pt-nome">{nome}</span>
          <span className="pt-meta">{meta}</span>
        </span>
      </button>
    );
  };

  const conviteCard = (v: ConviteAdmin) => {
    const armado = revArmado === v.id;
    return (
      <div key={v.id} className="pt-convite" data-testid="participantes-convite">
        <span className="pt-arte">
          <Link2 size={30} strokeWidth={1.6} aria-hidden="true" />
          <span className="pt-selo">Convite</span>
          <span className="pt-convite-acoes">
            {armado ? (
              <button type="button" className="botao botao--vermelho botao--outline botao--p botao--sobre" data-on=""
                onClick={() => { setRevArmado(null); adiar({ tipo: "revogar", id: v.id }, "Convite revogado."); }}>
                Revogar?
              </button>
            ) : (<>
              <button type="button" className="pt-q" aria-label={`Copiar link de ${nomeDoConvite(v)}`} title="Copiar link"
                disabled={ocupado === `copiar:${v.id}`} onClick={() => void copiarConvite(v)} data-testid="participantes-convite-copiar">
                {conviteCopiado === v.id ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
              </button>
              <button type="button" className="pt-q" title="Revogar" aria-label={`Revogar ${nomeDoConvite(v)}`}
                onClick={() => { setRevArmado(v.id); relogio("rev", ARMADO_MS, () => setRevArmado(null)); }}>
                <X size={13} aria-hidden="true" />
              </button>
            </>)}
          </span>
        </span>
        <span className="pt-rodape">
          <span className="pt-nome">{nomeDoConvite(v)}</span>
          <span className="pt-meta">{v.kind === "email" ? "E-mail" : "Link"} · aguardando</span>
        </span>
      </div>
    );
  };

  const abrirConvidar = () => { setModo("convidar"); setGerado(null); setCopiado(false); setSuss(false); setTrocar(false); };

  type Grupo = { titulo: string; cor: string; itens: React.ReactNode[]; convidar?: boolean };
  const grupos: Grupo[] = [];
  if (sync) {
    if ((filtro === "todos" || filtro === "mesa") && naMesa.length) grupos.push({ titulo: "Na mesa", cor: "var(--og-ok)", itens: naMesa.map(card) });
    if ((filtro === "todos" || filtro === "ausentes") && ausentes.length) grupos.push({ titulo: "Ausentes", cor: "var(--og-faint)", itens: ausentes.map(card) });
  } else if (filtro === "todos" || filtro === "mesa" || filtro === "ausentes") {
    grupos.push({ titulo: "Participantes", cor: "var(--og-cy)", itens: pessoas.map(card) });
  }
  if (narr && (filtro === "todos" || filtro === "convites")) {
    grupos.push({ titulo: "Convites", cor: "var(--og-cy)", itens: convitesAtivos.map(conviteCard), convidar: true });
  }

  const filtros: { id: Filtro; rotulo: string; n: number; ponto: string; tracejado?: boolean; mostra: boolean }[] = [
    { id: "todos", rotulo: "Todos", n: pessoas.length + convitesAtivos.length, ponto: "var(--og-gelo)", mostra: true },
    { id: "mesa", rotulo: "Na mesa", n: naMesa.length, ponto: "var(--og-ok)", mostra: sync },
    { id: "ausentes", rotulo: "Ausentes", n: ausentes.length, ponto: "var(--og-faint)", mostra: sync },
    { id: "convites", rotulo: "Convites", n: convitesAtivos.length, ponto: "transparent", tracejado: true, mostra: narr },
  ];
  // Filtro que sumiu (a presença caiu): volta para Todos.
  useEffect(() => {
    if (!sync && (filtro === "mesa" || filtro === "ausentes")) setFiltro("todos");
  }, [sync, filtro]);

  // ── Ações do detalhe ──
  async function enviarSussurro() {
    if (!pessoa || !texto.trim() || ocupado) return;
    setOcupado("suss");
    const r = await enviarSussurroAction(campaignId, pessoa.userId, texto);
    setOcupado(null);
    if (!r.ok) { avisar(r.erro ?? "Falha ao enviar o sussurro.", { erro: true }); return; }
    setSuss(false); setTexto("");
    avisar(`Sussurro enviado para ${pessoa.role === "narrator" ? "o narrador" : pessoa.displayName}.`);
  }

  async function trocarPara(c: PersonagemDaMesa, de: string, para: { userId: string; displayName: string }) {
    if (ocupado) return;
    const permissao = c.controladores.find((k) => k.userId === de)?.permissao ?? "editar";
    setOcupado("trocar"); setTrocar(false);
    const r = await trocarJogadorAction(campaignId, c.id, de, para.userId, permissao);
    setOcupado(null);
    if (!r.ok) { avisar(r.erro ?? "Falha ao trocar o jogador.", { erro: true }); return; }
    await carregarPersonagens();
    setSel(para.userId); setCharIdx(0);
    avisar(`${c.nome} agora é de ${para.displayName}.`, {
      desfazer: async () => {
        setToast(null);
        const volta = await trocarJogadorAction(campaignId, c.id, para.userId, de, permissao);
        if (!volta.ok) { avisar(volta.erro ?? "Não foi possível desfazer.", { erro: true }); return; }
        await carregarPersonagens();
        setSel(de); setCharIdx(0);
      },
    });
  }

  async function enviarConvite() {
    const para = email.trim();
    if (!/.+@.+\..+/.test(para) || ocupado) return;
    setOcupado("email");
    const r = await enviarConviteAction(campaignId, para, "", false);
    setOcupado(null);
    if (!r.ok || !r.dados) { avisar(r.erro ?? "Falha ao enviar o convite.", { erro: true }); return; }
    setEmail("");
    void carregarConvites();
    if (r.dados.enviado) { setGerado(null); avisar(`Convite enviado para ${para}.`); }
    else { setGerado({ link: r.dados.link, aviso: true }); setCopiado(false); }
  }

  async function gerarLink() {
    if (ocupado) return;
    setOcupado("link");
    const r = await criarConviteAction(campaignId, rotulo, window.location.origin);
    setOcupado(null);
    if (!r.ok || !r.dados) { avisar(r.erro ?? "Falha ao gerar o link.", { erro: true }); return; }
    setRotulo(""); setGerado({ link: r.dados.link, aviso: false }); setCopiado(false);
    void carregarConvites();
  }

  async function copiarGerado() {
    if (!gerado) return;
    try {
      await navigator.clipboard.writeText(gerado.link);
      setCopiado(true);
      relogio("copiado", 2000, () => setCopiado(false));
    } catch {
      avisar("Não foi possível copiar. Selecione o link e copie.", { erro: true });
    }
  }

  // ── Detalhe ──
  function renderDetalhe() {
    if (!pessoa) {
      return (
        <div className="pt-det-vazio">
          <Users size={24} strokeWidth={1.6} aria-hidden="true" />
          <span>Escolha alguém na grade</span>
        </div>
      );
    }
    const chars = personagensDe.get(pessoa.userId) ?? [];
    const idx = Math.min(charIdx, Math.max(0, chars.length - 1));
    const c = chars[idx];
    const ehEu = pessoa.userId === eu;
    const narrador = pessoa.role === "narrator";
    const pres = presencaDe(pessoa.userId);
    const pc = PRESENCA_CARD[pres];
    const fora = pres === "offline";
    const alvo = c && !narrador ? c.nome : pessoa.displayName;
    const podeFicha = !!c && !!onAbrirFicha && (narr || c.controladores.some((k) => k.userId === eu));
    const token = c && tokenDoPersonagem ? tokenDoPersonagem(c.id) : null;
    const podeSussurrar = !ehEu;
    const podeLocalizar = !!token && !!onFocarToken;
    const gestao = narr && !narrador;
    const destinos = pessoas.filter((x) => x.userId !== pessoa.userId && !(c?.controladores.some((k) => k.userId === x.userId)));
    const frase = narrador
      ? (ehEu ? "Você conduz esta mesa." : "Conduz esta mesa.")
      : c
        ? (ehEu ? "Seu personagem." : `Jogado por ${pessoa.displayName}.`)
        : personagens
          ? `${ehEu ? "Você" : pessoa.displayName} ainda não tem personagem.`
          : "";
    const tom = fora ? "fora" : narrador ? "am" : undefined;
    const retrato = !narrador && c?.avatarUrl ? c.avatarUrl : null;

    return (
      <>
        <div className="pt-det-arte" data-tom={tom}
          style={{ background: fora
            ? "repeating-linear-gradient(135deg, rgba(127,149,179,.04) 0 2px, transparent 2px 9px), #0a1822"
            : narrador
              ? "repeating-linear-gradient(135deg, rgba(255,138,31,.06) 0 2px, transparent 2px 9px), linear-gradient(160deg, #2a1a0c, #120d08)"
              : "repeating-linear-gradient(135deg, rgba(0,212,255,.05) 0 2px, transparent 2px 9px), linear-gradient(160deg, #0c2a38, #081925)" }}>
          {retrato
            ? <img src={retrato} alt="" draggable={false} />
            : narrador || (!c && personagens)
              ? <AvatarUsuario key={pessoa.userId} userId={pessoa.userId} fallback={<span className="pt-det-mono" aria-hidden="true">{iniciaisDe(alvo)}</span>} />
              : <span className="pt-det-mono" aria-hidden="true">{iniciaisDe(alvo)}</span>}
          <span className="pt-det-titulo">
            <span className="pt-det-tag">
              {narrador ? "Narrador" : c?.classe ?? "Jogador"} · <span style={{ "--pt-cor": pc.cor } as React.CSSProperties}>{pc.txt ?? "Presença indisponível"}</span>
            </span>
            <span className="pt-det-nome">{alvo}</span>
          </span>
        </div>
        <div className="pt-det-corpo">
          {frase && <p className="pt-frase">{frase}</p>}
          {chars.length > 1 && (
            <div className="pt-chips" role="group" aria-label="Personagens">
              {chars.map((k, i) => (
                <button key={k.id} type="button" className="pt-chip" aria-pressed={i === idx}
                  onClick={() => { setCharIdx(i); setTrocar(false); }}>{k.nome}</button>
              ))}
            </div>
          )}
          <dl className="pt-kv">
            <dt>Conexão</dt>
            <dd style={{ "--pt-cor": pc.cor } as React.CSSProperties}>{pc.txt ?? "Indisponível"}</dd>
            <dt>{narrador ? "Conta" : "Jogador"}</dt>
            <dd>{ehEu ? `${pessoa.displayName} (você)` : pessoa.displayName}</dd>
            {!narrador && (<>
              <dt>Personagens</dt>
              <dd>{personagens ? (chars.length ? chars.map((k) => k.nome).join(", ") : "—") : "…"}</dd>
            </>)}
          </dl>

          {podeFicha && (
            <button type="button" className="botao botao--solid botao--largo" onClick={() => { onAbrirFicha?.(c.id); onFechar(); }} data-testid="participantes-abrir-ficha">
              Abrir ficha
            </button>
          )}
          {(podeSussurrar || podeLocalizar) && (
            <div className="pt-linha">
              {podeSussurrar && (
                <button type="button" className="botao botao--neutro botao--m" aria-pressed={suss}
                  onClick={() => { setSuss((v) => !v); setTrocar(false); }} data-testid="participantes-sussurrar">
                  <MessageSquare size={13} aria-hidden="true" />Sussurrar
                </button>
              )}
              {podeLocalizar && (
                <button type="button" className="botao botao--neutro botao--m"
                  onClick={() => { onFocarToken?.(token!); avisar(`Mapa centralizado em ${alvo}.`); }}>
                  <Crosshair size={13} aria-hidden="true" />Localizar
                </button>
              )}
            </div>
          )}

          {suss && podeSussurrar && (
            <form className="pt-comp" onSubmit={(e) => { e.preventDefault(); void enviarSussurro(); }}>
              <span className="og-tag">Sussurro para {narrador ? "o narrador" : pessoa.displayName}</span>
              <textarea className="pt-campo" autoFocus maxLength={2000} placeholder="Só essa pessoa e você veem."
                value={texto} onChange={(e) => setTexto(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void enviarSussurro(); } }}
                data-testid="participantes-sussurro-texto" />
              <div>
                <button type="button" className="botao botao--neutro botao--outline botao--m" onClick={() => setSuss(false)}>Cancelar</button>
                <button type="submit" className="botao botao--solid botao--m" disabled={!texto.trim() || ocupado === "suss"}>
                  {ocupado === "suss" ? "Enviando…" : "Enviar"}
                </button>
              </div>
            </form>
          )}

          {gestao && (
            <div className="pt-gestao">
              <div className="pt-gestao-cab"><span className="og-tag">Gestão</span><i /></div>
              <div className="pt-gestao-botoes">
                {c && destinos.length > 0 && (
                  <button type="button" className="botao botao--neutro botao--m" aria-expanded={trocar} aria-haspopup="menu"
                    disabled={ocupado === "trocar"} onClick={() => { setTrocar((v) => !v); setSuss(false); }}>
                    Trocar jogador
                  </button>
                )}
                <button type="button" className="botao botao--vermelho botao--outline botao--m" data-on={remArmado || undefined}
                  onClick={() => {
                    if (!remArmado) { setRemArmado(true); relogio("rem", ARMADO_MS, () => setRemArmado(false)); return; }
                    setRemArmado(false);
                    adiar({ tipo: "remover", userId: pessoa.userId, nome: pessoa.displayName }, `${pessoa.displayName} saiu da mesa.`);
                  }} data-testid="participantes-remover">
                  {remArmado ? "Confirmar?" : "Remover"}
                </button>
                {trocar && c && (
                  <div className="pt-menu" role="menu">
                    <span className="og-tag">Passar {c.nome} para</span>
                    {destinos.map((x) => (
                      <button key={x.userId} type="button" role="menuitem" className="pt-opc" data-narrador={x.role === "narrator" || undefined}
                        onClick={() => void trocarPara(c, pessoa.userId, x)}>
                        <b />{x.role === "narrator" ? `${x.displayName} (narrador)` : x.displayName}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </>
    );
  }

  const emailOk = /.+@.+\..+/.test(email.trim());
  const temItens = grupos.some((g) => g.itens.length || g.convidar);
  const erro = sessionError ?? erroPersonagens ?? erroConvites;

  if (!montado) return null;
  return createPortal(
    <div className="og-fundo rc-cursor-scope" data-saindo={saindo || undefined}
      onClick={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
      <div ref={janela} className="og og-ch pt" role="dialog" aria-modal="true" aria-label="Participantes"
        tabIndex={-1} data-testid="painel-janela-participantes">
        <div className="og-casco og-ch">
          <div className="og-janela-cab">
            <div className="og-marca">
              <div className="og-tag">// Mesa da campanha</div>
              <h2>Participantes<span>.</span></h2>
            </div>
            <div className="pt-stats">
              <div className="pt-stat" data-ok={sync || undefined} data-sem={!sync || undefined}>
                <span>Na mesa</span><span>{sync ? `${naMesa.length}/${pessoas.length}` : "—"}</span>
              </div>
              {narr && (
                <div className="pt-stat"><span>Convites</span><span>{convites ? convitesAtivos.length : "—"}</span></div>
              )}
              <button type="button" className="og-quad" aria-label="Fechar" onClick={onFechar}>
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="pt-corpo">
            <nav className="og-trilha" aria-label="Filtrar participantes">
              <span className="og-tag">Filtrar</span>
              {filtros.filter((f) => f.mostra).map((f) => (
                <button key={f.id} type="button" className="og-cat" aria-current={filtro === f.id}
                  onClick={() => setFiltro(f.id)}>
                  <b className="pt-ponto" data-tracejado={f.tracejado || undefined} style={{ "--pt-ponto": f.ponto } as React.CSSProperties} />
                  <span>{f.rotulo}</span>
                  <span>{f.n}</span>
                </button>
              ))}
            </nav>

            <main className="pt-grade og-rol">
              {!sync && (
                <div className="pt-aviso" role="status">
                  <b /><span>{presenceSyncStatus === "connecting" ? "Conectando à presença" : "Presença indisponível"}</span>
                </div>
              )}
              {erro && (
                <div className="pt-aviso" data-erro="" role="alert">
                  <b /><span>{erro}</span>
                  <button type="button" className="botao botao--neutro botao--ghost botao--p" onClick={recarregar}><RotateCw size={12} aria-hidden="true" /> Tentar de novo</button>
                </div>
              )}
              {grupos.map((g) => (
                <section key={g.titulo}>
                  <div className="og-grupo">
                    <b style={{ background: g.cor }} />
                    <span>{g.titulo}</span>
                    <em>{g.itens.length}</em>
                    <i />
                  </div>
                  <div className="pt-cards">
                    {g.itens}
                    {g.convidar && (
                      <button type="button" className="pt-convidar-card" aria-pressed={modo === "convidar"} onClick={abrirConvidar}
                        data-testid="participantes-convidar">
                        <UserPlus size={26} strokeWidth={1.6} aria-hidden="true" />
                        Convidar jogador
                      </button>
                    )}
                  </div>
                </section>
              ))}
              {!temItens && (
                <div className="og-vz"><div className="og-vz-t">Ninguém aqui</div></div>
              )}
            </main>

            <aside className="pt-det og-rol" aria-label="Detalhe">
              {modo === "convidar" && narr ? (
                <div className="pt-conv">
                  <div className="pt-conv-cab">
                    <div><span className="og-tag">Convidar</span><h3>Novo jogador</h3></div>
                    <button type="button" className="og-quad og-p" aria-label="Fechar convite" onClick={() => setModo("pessoa")}>
                      <X size={14} aria-hidden="true" />
                    </button>
                  </div>
                  <div className="pt-abas" role="tablist" aria-label="Forma de convite">
                    <button type="button" role="tab" className="pt-aba" aria-selected={aba === "email"} onClick={() => { setAba("email"); setGerado(null); }}>Por e-mail</button>
                    <button type="button" role="tab" className="pt-aba" aria-selected={aba === "link"} onClick={() => { setAba("link"); setGerado(null); }}>Por link</button>
                  </div>
                  {aba === "email" ? (
                    <form className="pt-form" onSubmit={(e) => { e.preventDefault(); void enviarConvite(); }}>
                      <label>E-mail do jogador
                        <input className="pt-campo" type="email" autoComplete="email" maxLength={254} placeholder="nome@exemplo.com"
                          value={email} onChange={(e) => setEmail(e.target.value)} disabled={ocupado === "email"}
                          data-testid="participantes-convite-email" />
                      </label>
                      <button type="submit" className="botao botao--solid botao--largo" disabled={!emailOk || ocupado === "email"}>
                        {ocupado === "email" ? "Enviando…" : "Enviar convite"}
                      </button>
                    </form>
                  ) : (
                    <form className="pt-form" onSubmit={(e) => { e.preventDefault(); void gerarLink(); }}>
                      <label>Rótulo (opcional)
                        <input className="pt-campo" maxLength={80} placeholder="Ex.: grupo da terça"
                          value={rotulo} onChange={(e) => setRotulo(e.target.value)} disabled={ocupado === "link"} />
                      </label>
                      <button type="submit" className="botao botao--solid botao--largo" disabled={ocupado === "link"}>
                        {ocupado === "link" ? "Gerando…" : "Gerar link"}
                      </button>
                    </form>
                  )}
                  {gerado && (
                    <>
                      {gerado.aviso && <p className="pt-nota">O convite foi criado, mas o e-mail não saiu. Mande o link.</p>}
                      <div className="pt-gerado" data-aviso={gerado.aviso || undefined}>
                        <span>{gerado.link}</span>
                        <button type="button" className="botao botao--neutro botao--p" onClick={() => void copiarGerado()}>
                          {copiado ? <><Check size={12} aria-hidden="true" />Copiado</> : "Copiar"}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                renderDetalhe()
              )}
            </aside>
          </div>

          {toast && (
            <div key={toast.n} className="pt-toast" data-erro={toast.erro || undefined} role="status">
              <span>{toast.txt}</span>
              {toast.desfazer && <button type="button" onClick={toast.desfazer}>Desfazer</button>}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
