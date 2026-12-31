"use client";

/**
 * PAINEL "ROLAR DADOS" DO CONSOLE.
 *
 * É a ferramenta do VTT, não uma parecida: a casca
 * (`MolduraRolagem`), as primitivas (`Select`, `Stepper`, `CampoCD`,
 * `RollButton`, `SeletorVisibilidade`) e as peças de resultado
 * (`DadosRolados`, `FaixaResultado`) vêm todas de
 * `_dados3d/ResultadoRolagem.tsx`, o mesmo módulo que
 * `_dados3d/RoladorDados.tsx` usa. O que muda é só de onde vem a ficha
 * e quem resolve a regra.
 *
 * O clique num atributo, numa perícia ou numa defesa não rola mais
 * sozinho: ABRE este painel já preenchido. Quem rola é o botão — e até
 * lá dá pra trocar a perícia (inclusive num teste que começou como
 * atributo puro), mexer nos modificadores, pôr uma CD e escolher quem
 * enxerga o resultado.
 *
 * DADOS 3D: rolam NA MESA, exatamente como na ferramenta — o painel
 * pede (`useRolarNaMesa`) e espera as faces que os corpos rígidos
 * mostrarem quando pararem. Nunca um número sorteado antes com uma
 * animação por cima, e nunca uma bandeja dentro da própria janela: o
 * provedor da mesa envolve a campanha inteira (`CampaignShell`), então
 * o Console alcança o mesmo palco de onde estiver aberto.
 *
 * Não é modal: sem backdrop, sem trava. O Console segue clicável por
 * baixo, e clicar noutra perícia troca o que está preenchido aqui.
 *
 * A DEFESA gasta a Reação no momento de ROLAR, nunca ao abrir: abrir o
 * painel e desistir não pode consumir recurso. A penalidade cumulativa
 * (quando não há Reação sobrando) entra somada ao modificador da mesma
 * rolagem, e o aviso aparece junto do resultado.
 */

import { useVisibilidadeInicialDaRolagem } from "@/features/campanhas/sessao/useAjustesDaMesa";
import { useFichaCompacta } from "../useFichaCompacta";
import { useCamada } from "@/hooks/camadas";
import { useCallback, useEffect, useRef, useState } from "react";
import { limiteSobrecarga, type CharacterAttributes } from "@/lib/character";
import { CD_DO_COLAPSO, DADO_DO_ULTIMO_TESTE, type TipoDeColapso } from "@/lib/character/collapse";
import { d4DoProximoPonto } from "@/lib/character/sobrecargaCobranca";
import type { RupturaRollResult } from "@/lib/dice/types";
import { FACES_DO_TESTE } from "@/lib/dice/types";
import { classificarMargem } from "@/lib/dice/rollRuptura";
import { progression, readClassPlay } from "@/lib/character/classManagement";
import type { TableLogVisibility } from "@/lib/table";
import type { PhysicsDieSpec } from "@/features/vtt/dados3d/ArenaDados";
import { useRolarNaMesa } from "@/features/vtt/dados3d/ContextoMesaDados";
import { forcaDoUltimoToque } from "@/features/vtt/dados3d/toque";
import { lerContextoRolagemAction } from "@/features/vtt/painel/acoes/rolagemPainel";
import { ACCENTS, RESULTS, type ResultKey } from "@/features/vtt/dados3d/ResultadoRolagem";
import { CorpoTesteF, type EstadoTesteF, type RolagemF } from "@/features/vtt/dados3d/RoladorDados";
import type { FichaRolagem } from "@/features/vtt/painel/acoes/rolagemPainel";
import { Dices, X } from "lucide-react";
import "@/features/vtt/tema/janelas-f.css";
import "@/features/vtt/tema/janela-dados.css";
import type { ConsoleApi } from "../types";
import { useCentroDoConsole } from "../useCentroDoConsole";
import { useConsoleEmPagina, useConsoleForaDaMesa } from "../ConsoleCloseContext";
import { DEFESAS, requisitoDaDefesa, TIPOS_DEFESA, type TipoDefesa } from "./AuxModals";
import { COR_COLAPSO } from "./personagem/RetornoJanela";
import { visibilidadeNoTeste, type MarcaVisibilidade } from "@/lib/vtt/visibilidade";
import { VisibilidadeNaRolagem } from "@/features/vtt/shell/VisibilidadeToken";
import { corDoAtributo, RolagemJanela, sinal, type ParteFormula } from "./personagem/RolagemJanela";

/** A cor do Dado de Sobrecarga, a mesma do rolador da mesa. */
const COR_SOBRECARGA = "#ff8a1f";

const SEM_PERICIA = "";

/** O que o clique no Console pediu — o estado inicial do painel. */
export type PrefillRolagem =
  | { tipo: "atributo"; atributoId: keyof CharacterAttributes }
  /** `atributoId`: atributo alternativo escolhido na linha da perícia. */
  | { tipo: "pericia"; periciaId: string; atributoId?: keyof CharacterAttributes }
  /** `ultimo`: com o marcador cheio, só um 10 no dado serve. */
  | { tipo: "colapso"; recurso: TipoDeColapso; atributoId: keyof CharacterAttributes; ultimo: boolean }
  /**
   * `acao` é o NOME da ação defensiva escolhida — "Aparar",
   * "Esquivar", "Bloquear", "Resistir". Sem ele a rolagem chega na
   * mesa como a perícia que ela usa por baixo, e "Aparar" vira um
   * "teste de Luta" igual a qualquer outro: o feed perde exatamente a
   * informação pela qual a pessoa clicou.
   */
  | { tipo: "defesa"; periciaId: string; acao: string }
  /** Ação da aba Ações (Agarrar, Investigar, Sondar…): o feed mostra o nome da ação, não só a perícia. */
  | { tipo: "acao"; periciaId: string; acao: string; custoPa?: number }
  /** Ataque com a arma empunhada, fora do mapa. Com dois modos (corpo a corpo e arremesso), a janela pergunta qual. */
  | { tipo: "ataque"; acao: string; periciaId: string; modos: ModoDeAtaque[] };

export type ModoDeAtaque = { id: string; nome: string; periciaId: string; dano: string | null; aDistancia: boolean };

export function PainelRolagem({ api, prefill, onFechar, acaoToken, direto }: {
  api: ConsoleApi;
  prefill: PrefillRolagem;
  onFechar: () => void;
  /** Menu do botão direito: rola assim que monta, sem abrir a janela. */
  direto?: { visibilidade: TableLogVisibility };
  acaoToken?: {
    nome: string;
    visibilidade: "public" | "gm";
    penalidadeAlcance?: number;
    /** –1 da Rajada, quando a distância ou a arma não dispensa. */
    penalidadeRajada?: number;
    /** Rola sozinha com esta força (0–1), sem abrir a janela: o Confirmar já foi o gesto de rolar. */
    forca?: number;
    /** Janela aberta pelo ajuste: cobra PA e munição na hora de rolar. Lançar erro cancela a rolagem. */
    antesDeRolar?: () => Promise<void>;
    /** Disparo ou arremesso (névoa pesa); `false` = corpo a corpo. */
    aDistancia?: boolean;
    /**
     * Ataque CONTESTADO (com alvo): chamado com a rolagem pronta, para
     * abrir o cartão de ataque no chat (`declararAtaqueAction`). As faces
     * são as mesmas que acabaram de ser gravadas na rolagem.
     */
    onRolado?: (entrada: { atributoId: string; periciaId: string | null; modificador: number; dados: number[] }) => void;
  };
}) {
  const mesa = api.mesa;
  // "Narrador" no seletor de visibilidade só existe pra quem é
  // narrador — e quem sabe isso é o servidor, a mesma fonte que a
  // ferramenta do VTT consulta. Sem mesa, nem se pergunta.
  const [ehNarrador, setEhNarrador] = useState(false);
  const [identidade, setIdentidade] = useState<{ nome: string; avatarUrl: string | null; tipo: "jogador" | "pn" } | null>(null);
  useEffect(() => {
    if (!mesa) return;
    let vivo = true;
    lerContextoRolagemAction(mesa.campaignId, mesa.characterId)
      .then((r) => {
        if (!vivo || !r.ok || !r.dados) return;
        setEhNarrador(!!r.dados.ehNarrador);
        const eu = r.dados.personagens?.find((p) => p.id === mesa.characterId);
        if (eu) setIdentidade({ nome: eu.nome, avatarUrl: eu.avatarUrl ?? null, tipo: eu.tipo === "pn" ? "pn" : "jogador" });
      })
      .catch(() => { /* sem resposta, segue sem a opção de narrador */ });
    return () => { vivo = false; };
  }, [mesa]);
  const atributos = api.regras?.atributos ?? [];
  const pericias = api.regras?.pericias ?? [];

  const testeColapso = prefill.tipo === "colapso", ultimoTeste = prefill.tipo === "colapso" && prefill.ultimo;
  const [modoId, setModoId] = useState(prefill.tipo === "ataque" ? prefill.modos[0]?.id : undefined);
  const modoDeAtaque = prefill.tipo === "ataque" ? prefill.modos.find((m) => m.id === modoId) ?? null : null;
  const atributoInicial: keyof CharacterAttributes =
    prefill.tipo === "atributo" || prefill.tipo === "colapso" ? prefill.atributoId
      : prefill.tipo === "pericia" && prefill.atributoId ? prefill.atributoId : api.atributoDaPericia(prefill.periciaId);
  const periciaInicial = prefill.tipo === "atributo" || prefill.tipo === "colapso" ? SEM_PERICIA : prefill.periciaId;

  const [atributoId, setAtributoId] = useState<string>(atributoInicial);
  const [periciaId, setPericiaId] = useState<string>(periciaInicial);
  const [mods, setMods] = useState(0);
  const [cdInput, setCdInput] = useState("");
  const visibilidadeInicial = useVisibilidadeInicialDaRolagem();
  const [visibilidade, setVisibilidade] = useState<TableLogVisibility>(acaoToken?.visibilidade ?? direto?.visibilidade ?? visibilidadeInicial);
  const [carga, setCarga] = useState(0);
  const [rolando, setRolando] = useState(false);
  const [landed, setLanded] = useState(false);
  const [resultado, setResultado] = useState<RupturaRollResult | null>(null);
  /** O Dado Normal falhou e o de Sobrecarga passa: a pessoa escolhe. */
  const [troca, setTroca] = useState<{ normal: number; sobrecarga: number } | null>(null);
  const [brecha, setBrecha] = useState(false);
  const [erroRolagem, setErroRolagem] = useState<string | null>(null);
  const [defesa, setDefesa] = useState<{ usouReacao: boolean; penalidade: number; defesasSemReacao: number } | null>(null);
  // Tipo de defesa escolhido DENTRO da janela (prancheta R3): trocar
  // muda a perícia e o atributo do teste.
  const [defesaTipo, setDefesaTipo] = useState<TipoDefesa | null>(
    prefill.tipo === "defesa" ? TIPOS_DEFESA.find((t) => DEFESAS[t].nome === prefill.acao) ?? "esquivar" : null,
  );
  const nomeDefesa = defesaTipo ? DEFESAS[defesaTipo].nome : prefill.tipo === "defesa" ? prefill.acao : "";

  const rolarNaMesa = useRolarNaMesa();
  const centro = useCentroDoConsole();
  const posicao = centro
    ? { position: "absolute" as const, left: centro.x, top: centro.y, transform: "translate(-50%, -50%)", maxHeight: "100%" }
    : { position: "absolute" as const, inset: 0, display: "grid", placeItems: "center", padding: 24 };

  const valorAtributo = api.character.atributos[atributoId as keyof CharacterAttributes] ?? 0;
  /* O teste rola UM d10 (cap. 13), também no Colapso. */
  const facesDoTeste = FACES_DO_TESTE;
  const nomeAtributo = (id: string) => atributos.find((a) => a.id === id)?.nome ?? id;
  const quantidadeDados = 1;
  /* Magista (Vertente com nível ou magia aprendida) rola junto o Dado de
     Sobrecarga, outro d10 laranja (cap. 13) — como no rolador da mesa.
     O resultado sai do Normal; o de Sobrecarga vai para o log (cap. 18). */
  const magista = Object.values(api.character.niveis_vertente ?? {}).some((n) => typeof n === "number" && n > 0)
    || (api.character.magias_aprendidas?.length ?? 0) > 0;
  const rolaSobrecarga = magista;
  const podeRolar = !rolando && !!rolarNaMesa && !((testeColapso || acaoToken) && (resultado || troca));
  const podeBrecha = !!api.classe?.testeComBrecha && !!mesa && !testeColapso && !acaoToken &&
    prefill.tipo !== "defesa" && progression(api.character)?.classe_id === "infiltrador" &&
    readClassPlay(api.character).resource > 0;

  // Visibilidade marcada no token: já vem na conta, um clique tira.
  const [semMarca, setSemMarca] = useState<ReadonlySet<MarcaVisibilidade>>(new Set());
  const linhasVisibilidade = testeColapso || prefill.tipo === "defesa" ? [] : visibilidadeNoTeste(
    api.visibilidadeDoToken ?? [],
    { periciaId: periciaId === SEM_PERICIA ? null : periciaId, aDistancia: acaoToken?.aDistancia ?? modoDeAtaque?.aDistancia },
    api.character.escalpos_instalados,
  );
  const modVisibilidade = linhasVisibilidade.reduce((s, l) => s + (semMarca.has(l.marca) ? 0 : l.valor ?? 0), 0);

  const penalidadeDoAtaque = (acaoToken?.penalidadeAlcance ?? 0) + (acaoToken?.penalidadeRajada ?? 0);

  const passaNoColapso = (d: number) => (ultimoTeste ? d === DADO_DO_ULTIMO_TESTE : d + valorAtributo >= CD_DO_COLAPSO);
  const mostrarColapso = (d: number) => {
    const total = ultimoTeste ? d : d + valorAtributo, cd = ultimoTeste ? DADO_DO_ULTIMO_TESTE : CD_DO_COLAPSO, margem = total - cd;
    setResultado({
      atributoId, atributoNome: nomeAtributo(atributoId), atributoValor: ultimoTeste ? 0 : valorAtributo,
      periciaValor: 0, modificador: 0, dados: [d], dadoEscolhido: d, total, cd, sucesso: margem >= 0, margem, classificacaoMargem: classificarMargem(margem),
    });
  };
  const limite = limiteSobrecarga(api.character), usada = api.character.sobrecarga_usada_dia ?? 0, d4DaTroca = d4DoProximoPonto(api.character, limite);
  const escolherDado = async (usar: boolean) => {
    if (!troca || prefill.tipo !== "colapso" || rolando || !rolarNaMesa) return;
    setRolando(true);
    const d4 = usar && d4DaTroca ? (await rolarNaMesa(Array.from({ length: d4DaTroca }, (_, i): PhysicsDieSpec => ({ id: `integridade-${i}`, sides: 4, sobrecarga: true, accent: COR_SOBRECARGA, corpo: "brasa" })), COR_SOBRECARGA, 0.4, visibilidade)).map((d) => d.value) : [];
    const dado = usar ? troca.sobrecarga : troca.normal;
    api.aplicarTesteDeColapso(prefill.recurso, dado, usar ? d4 : undefined);
    mostrarColapso(dado);
    setTroca(null);
    setRolando(false);
  };

  const doRoll = useCallback(async (forca: number) => {
    if (rolando || !rolarNaMesa || (acaoToken && resultado)) return;
    setRolando(true);
    setLanded(false);
    setResultado(null);
    setErroRolagem(null);
    if (acaoToken?.antesDeRolar) {
      try { await acaoToken.antesDeRolar(); }
      catch (e) {
        setErroRolagem(e instanceof Error ? e.message : "Não foi possível executar a ação.");
        setRolando(false);
        return;
      }
    }

    // A física primeiro: as faces do teste são as que os corpos
    // mostrarem quando pararem — nunca sorteadas antes.
    const pedido: PhysicsDieSpec[] = Array.from({ length: quantidadeDados }, (_, i) => ({ id: `teste-${i}`, sides: facesDoTeste }));
    if (rolaSobrecarga) pedido.push({ id: "sobrecarga-0", sides: FACES_DO_TESTE, sobrecarga: true, accent: COR_SOBRECARGA, corpo: "brasa" });
    const fisicos = await rolarNaMesa(pedido, "#00d4ff", forca, visibilidade);
    const dados = fisicos.filter((d) => d.id.startsWith("teste-")).map((d) => d.value);
    const dadoSobrecarga = fisicos.find((d) => d.id === "sobrecarga-0")?.value ?? null;

    if (testeColapso) {
      // Quem registra no chat é o próprio Colapso, não `rolagem_pericia`.
      const [normal] = dados;
      if (dadoSobrecarga !== null && !passaNoColapso(normal) && passaNoColapso(dadoSobrecarga)) setTroca({ normal, sobrecarga: dadoSobrecarga });
      else { api.aplicarTesteDeColapso(prefill.recurso, normal); mostrarColapso(normal); }
      setRolando(false);
      setLanded(true);
      setTimeout(() => setLanded(false), 500);
      return;
    }

    // A Reação da defesa é gasta AQUI, junto da rolagem que ela paga.
    const info = prefill.tipo === "defesa" ? api.prepararDefesa() : null;
    // O PA da ação também: só sai quando a rolagem acontece.
    if (prefill.tipo === "acao" && prefill.custoPa) api.ajustarPa(prefill.custoPa);
    setDefesa(info);

    const cdNum = cdInput.trim() === "" ? null : Number.parseInt(cdInput, 10);
    const pedidoTeste: Parameters<ConsoleApi["rolarTeste"]>[0] = {
      atributoId: atributoId as keyof CharacterAttributes,
      periciaId: periciaId === SEM_PERICIA ? null : periciaId,
      modificador: mods + modVisibilidade + (info?.penalidade ?? 0) + penalidadeDoAtaque,
      cd: cdNum != null && Number.isFinite(cdNum) ? cdNum : null,
      dados,
      dadoSobrecarga,
      visibilidade,
      intencao: acaoToken ? { tipo: "ATAQUE", nome: acaoToken.nome } : prefill.tipo === "defesa"
        ? { tipo: "DEFESA", nome: nomeDefesa }
        : prefill.tipo === "ataque" ? { tipo: "ATAQUE", nome: prefill.acao }
        : prefill.tipo === "acao" ? { tipo: "AÇÃO", nome: prefill.acao } : null,
      // Ataque contestado: os dados vão para o cartão do ataque, não
      // para um cartão de rolagem à parte.
      publicar: acaoToken?.onRolado ? false : undefined,
    };
    const usarBrecha = brecha && podeBrecha && api.classe?.testeComBrecha;
    if (usarBrecha) {
      const resposta = await usarBrecha({ ...pedidoTeste, dados });
      if (resposta.erro) {
        setErroRolagem(resposta.erro);
        setRolando(false);
        return;
      }
      setBrecha(false);
    }
    const r = api.rolarTeste(usarBrecha
      ? { ...pedidoTeste, modificador: pedidoTeste.modificador + 1, publicar: false }
      : pedidoTeste);

    setResultado(r);
    acaoToken?.onRolado?.({
      atributoId,
      periciaId: periciaId === SEM_PERICIA ? null : periciaId,
      modificador: mods + modVisibilidade + (info?.penalidade ?? 0),
      dados: r.dados,
    });
    setRolando(false);
    setLanded(true);
    setTimeout(() => setLanded(false), 500);
  }, [api, atributoId, brecha, cdInput, facesDoTeste, mods, modVisibilidade, periciaId, podeBrecha, prefill, quantidadeDados, rolando, rolarNaMesa, testeColapso, visibilidade, acaoToken, penalidadeDoAtaque, resultado, nomeDefesa, rolaSobrecarga]);

  // Sem mesa para os dados caírem, a janela aparece como sempre.
  const automatica = (acaoToken?.forca != null || !!direto) && !!rolarNaMesa;
  const jaRolou = useRef(false);
  useEffect(() => {
    if (!automatica || jaRolou.current) return;
    jaRolou.current = true;
    void doRoll(acaoToken?.forca ?? forcaDoUltimoToque());
  }, [automatica, acaoToken, doRoll]);

  /* Rolagem de uma AÇÃO DO TOKEN (depois de confirmar o ataque) fecha
     só pelo X: fechar no clique fora derrubava a rolagem quando a pessoa
     trocava de aba (chat, Console) no meio do ataque. */
  const janelaRef = useRef<HTMLDivElement>(null);
  /* Ficha compacta (celular): a rolagem vira folha modal — Esc fecha e o
     Tab fica dentro dela, porque o Console por baixo está coberto. */
  const compacta = useFichaCompacta();
  // Rolagens da aba Personagem usam a janela da prancheta R3 (com a
  // própria camada); ações do token e da aba Ações seguem na vitrine F.
  // Todas as rolagens do Console usam a janela da prancheta R3 — ações do token e da aba Ações também.
  const estiloFicha = true;
  useCamada({ aberta: compacta && !estiloFicha, fechar: onFechar, raiz: janelaRef, modal: true });
  // Na janela da ficha, a rolagem resolvida volta para a mesa (cartão
  // no chat e dados 3D) e a janela se fecha — como na prancheta. A
  // ficha em outra aba faz o mesmo: o resultado aparece na mesa. Só
  // sobre Personagens (ou sem mesa) ela fica, mostrando o resultado.
  const emPagina = useConsoleEmPagina();
  const foraDaMesa = useConsoleForaDaMesa() && !(emPagina && mesa);
  useEffect(() => {
    if (!estiloFicha || testeColapso || foraDaMesa || !resultado) return;
    const t = setTimeout(onFechar, 400);
    return () => clearTimeout(t);
  }, [estiloFicha, testeColapso, foraDaMesa, resultado, onFechar]);

  // Fora da mesa não há chat ao lado: a rolagem direta termina na janela, com o resultado.
  if (automatica && !(direto && foraDaMesa && resultado)) return null;

  // Linha de modo da janela: só o teste de Colapso usa.
  const modo = "teste de colapso";

  // A vitrine F (a mesma da ferramenta Rolar Dados da mesa) lê o teste
  // neste formato; a regra continua sendo a do Console (`api.rolarTeste`).
  const ficha: FichaRolagem = {
    characterId: mesa?.characterId ?? "",
    nome: api.character.nome,
    atributos: atributos.map((a) => ({ id: a.id, nome: a.nome, valor: api.character.atributos[a.id as keyof CharacterAttributes] ?? 0 })),
    pericias: pericias.map((p) => ({ id: p.id, nome: p.nome, valor: api.character.pericias[p.id] ?? 0 })),
  } as FichaRolagem;
  const periciaSel = periciaId === SEM_PERICIA ? null : ficha.pericias.find((p) => p.id === periciaId) ?? null;
  const roll: RolagemF | null = resultado ? {
    dados: resultado.dados,
    maiorDado: resultado.dadoEscolhido,
    faces: facesDoTeste,
    // No último teste de Colapso, só o dado conta.
    atributo: ultimoTeste ? null : { nome: resultado.atributoNome, valor: resultado.atributoValor },
    pericia: resultado.periciaNome ?? null,
    periciaValor: resultado.periciaValor,
    modificador: resultado.modificador,
    total: resultado.total,
    cd: resultado.cd ?? null,
    oponente: resultado.oponente?.resultado ?? null,
    sucesso: resultado.sucesso ?? null,
    classificacao: (resultado.classificacaoMargem as ResultKey | undefined) ?? null,
  } : null;
  const estado: EstadoTesteF = {
    ficha, atributoId, setAtributoId, periciaId, setPericiaId,
    atributo: ficha.atributos.find((a) => a.id === atributoId) ?? null,
    pericia: periciaSel,
    mods, setMods, cdInput, setCdInput, roll, doRoll, rolling: rolando, landed, carga, setCarga,
    erro: erroRolagem, podeRolar, quantidadeDados, faces: facesDoTeste,
  };
  const rotulo = rolando ? "Rolando…" : testeColapso && resultado ? "Resultado aplicado" : resultado ? "Rolar de novo" : `Rolar ${quantidadeDados}d${facesDoTeste}`;
  const nota = acaoToken
    ? `${acaoToken.nome}${acaoToken.penalidadeAlcance ? ` · alcance ${acaoToken.penalidadeAlcance}` : ""}`
    : carga > 0 ? `Força ${Math.round(carga * 100)}%${carga >= 0.995 ? " · máxima" : ""}` : "Segure pra carregar força";

  if (estiloFicha) {
    const pericia = periciaId === SEM_PERICIA ? null : pericias.find((x) => x.id === periciaId) ?? null;
    const atributoDef = atributos.find((a) => a.id === atributoId) as ({ descricao_longa?: string; descricao_curta?: string } & (typeof atributos)[number]) | undefined;
    const valorPericia = pericia ? api.character.pericias[pericia.id] ?? 0 : 0;
    const reacoesMax = api.derivados.reacoes_por_rodada ?? 0;
    const restantes = Math.max(0, reacoesMax - (api.character.estado_jogo?.reacoes_usadas ?? 0));
    const penalidade = defesaTipo && restantes === 0 ? (api.character.estado_jogo?.defesas_sem_reacao ?? 0) + 1 : 0;
    const total = valorAtributo + valorPericia + modVisibilidade + mods + penalidadeDoAtaque - penalidade;
    const cdNum = cdInput.trim() === "" ? null : Number.parseInt(cdInput, 10);
    const cd = cdNum != null && Number.isFinite(cdNum) && cdNum > 0 ? cdNum : null;
    const corColapso = prefill.tipo === "colapso" ? prefill.recurso : "pv";
    const cor = testeColapso ? COR_COLAPSO[corColapso] : corDoAtributo(atributoId);
    const escolherDefesa = (t: TipoDefesa, per?: string) => {
      const id = per ?? DEFESAS[t].pericias[0];
      setDefesaTipo(t);
      setPericiaId(id);
      setAtributoId(api.atributoDaPericia(id));
    };
    const partes: ParteFormula[] = [
      { rotulo: "Dado", valor: `1d${FACES_DO_TESTE}` },
      { rotulo: nomeAtributo(atributoId), valor: sinal(valorAtributo), cor },
      ...(pericia ? [{ rotulo: pericia.nome, valor: sinal(valorPericia) }] : []),
      ...(penalidade ? [{ rotulo: "Sem reação", valor: String(penalidade), cor: "var(--hx-perigo)", menos: true }] : []),
      ...(modVisibilidade ? [{ rotulo: "Visibilidade", valor: String(Math.abs(modVisibilidade)), menos: modVisibilidade < 0 }] : []),
      ...(acaoToken?.penalidadeAlcance ? [{ rotulo: "Alcance", valor: String(Math.abs(acaoToken.penalidadeAlcance)), menos: true }] : []),
      ...(acaoToken?.penalidadeRajada ? [{ rotulo: "Rajada", valor: String(Math.abs(acaoToken.penalidadeRajada)), menos: true }] : []),
      ...(mods ? [{ rotulo: "Mod.", valor: String(Math.abs(mods)), menos: mods < 0 }] : []),
    ];
    // Atributos que valem para a perícia: o principal e os alternativos da regra.
    const primario = pericia ? api.atributoDaPericia(pericia.id) : null;
    const alternativos = pericia ? (pericia as { atributos_alternativos?: { atributo: string }[] }).atributos_alternativos ?? [] : [];
    const opcoesAtributo = primario ? [primario as string, ...alternativos.map((a) => a.atributo).filter((a) => a !== primario)] : [];
    const rotulo = testeColapso ? (corColapso === "pe" ? "Colapso mental" : "Colapso físico")
      : defesaTipo ? (pericia?.nome ?? "") : pericia ? "Teste de perícia" : "Teste de atributo";
    const requisito = defesaTipo ? requisitoDaDefesa(defesaTipo, api) : null;
    const maior = resultado ? resultado.dadoEscolhido : 0;
    const faixa = resultado?.classificacaoMargem ? RESULTS[resultado.classificacaoMargem as ResultKey] : null;
    return (
      <RolagemJanela
        titulo={testeColapso ? (ultimoTeste ? "Último teste" : "Teste de Colapso") : acaoToken ? acaoToken.nome : (prefill.tipo === "acao" || prefill.tipo === "ataque") && prefill.acao ? prefill.acao : defesaTipo ? nomeDefesa : pericia?.nome ?? nomeAtributo(atributoId)}
        cor={cor}
        sub={[<span key="a" className="pf-tag" style={{ color: cor }}>{nomeAtributo(atributoId)}</span>, <span key="r" className="pf-tag hx-dim">{acaoToken || prefill.tipo === "acao" || prefill.tipo === "ataque" ? (pericia?.nome ?? rotulo) : rotulo}</span>, ...(acaoToken?.penalidadeAlcance ? [<span key="al" className="pf-tag hx-dim">alcance {acaoToken.penalidadeAlcance}</span>] : []), ...(modoDeAtaque?.dano ? [<span key="d" className="pf-tag hx-dim">Dano {modoDeAtaque.dano}</span>] : [])]}
        onFechar={onFechar}
        colapso={testeColapso ? {
          dados: ultimoTeste ? `1d${FACES_DO_TESTE}` : `1d${FACES_DO_TESTE} ${sinal(valorAtributo)}`,
          alvo: ultimoTeste ? { rotulo: "No dado", valor: DADO_DO_ULTIMO_TESTE } : { rotulo: "CD", valor: CD_DO_COLAPSO },
          descricao: ultimoTeste ? `O marcador está cheio. Um 10 no dado garante mais uma rodada; qualquer outro resultado é ${corColapso === "pe" ? "coma profundo" : "morte"}.`
            : `Com ${CD_DO_COLAPSO} ou mais, resiste mais uma rodada. Abaixo disso, o marcador avança 1 segmento.`,
          resultado: resultado ? {
            dado: resultado.dadoEscolhido, total: ultimoTeste ? null : resultado.total, ok: !!resultado.sucesso,
            texto: resultado.sucesso ? "Resiste mais uma rodada" : !ultimoTeste ? "O marcador avança 1" : corColapso === "pe" ? "Coma profundo" : "Morte",
          } : undefined,
          troca: troca ? {
            ...troca, ocupada: rolando, onEscolher: (usar) => void escolherDado(usar),
            preco: [`Sobrecarga ${usada} → ${usada + 1} de ${limite}`, usada < limite && usada + 1 >= limite && api.character.ruptura_desde_descanso !== true && "Ruptura", d4DaTroca > 0 && `–${d4DaTroca}d4 de Integridade`].filter(Boolean).join(" · "),
          } : undefined,
        } : undefined}
        formula={testeColapso ? undefined : { partes, total: sinal(total) }}
        resultado={resultado && !testeColapso && foraDaMesa ? {
          dados: resultado.dados, maior, total: resultado.total,
          cor: (faixa?.accent ?? ACCENTS.cyan).hex, texto: faixa?.label,
        } : undefined}
        defesas={defesaTipo ? TIPOS_DEFESA.map((t) => ({
          id: t, nome: DEFESAS[t].nome, sel: defesaTipo === t,
          dica: DEFESAS[t].pericias.map((x) => pericias.find((y) => y.id === x)?.nome ?? x).join(" / "),
          escolher: () => escolherDefesa(t),
        })) : undefined}
        modos={prefill.tipo === "ataque" && prefill.modos.length > 1 ? prefill.modos.map((m) => ({
          id: m.id, nome: m.nome, sel: m.id === modoId,
          escolher: () => { setModoId(m.id); setPericiaId(m.periciaId); setAtributoId(api.atributoDaPericia(m.periciaId)); },
        })) : undefined}
        resistir={defesaTipo === "resistir" ? DEFESAS.resistir.pericias.map((x) => ({
          id: x, nome: pericias.find((y) => y.id === x)?.nome ?? x, valor: api.character.pericias[x] ?? 0,
          sel: periciaId === x, escolher: () => escolherDefesa("resistir", x),
        })) : undefined}
        atributos={defesaTipo ? undefined : opcoesAtributo.map((id) => ({
          id, nome: nomeAtributo(id), valor: api.character.atributos[id as keyof CharacterAttributes] ?? 0,
          sel: atributoId === id, escolher: () => setAtributoId(id),
        }))}
        reacao={defesaTipo ? (restantes > 0
          ? { texto: `${restantes}/${reacoesMax} · gasta 1`, sem: false }
          : { texto: `Sem Reação · −${penalidade} no teste`, sem: true }) : undefined}
        visibilidadeDoToken={linhasVisibilidade.length > 0 && (
          <VisibilidadeNaRolagem linhas={linhasVisibilidade} fora={semMarca} onAlternar={(m) => setSemMarca((s) => {
            const n = new Set(s);
            if (!n.delete(m)) n.add(m);
            return n;
          })} />
        )}
        mods={mods} setMods={setMods}
        cd={cd} setCd={(n) => setCdInput(n == null ? "" : String(n))}
        visibilidade={mesa ? { valor: visibilidade, ehNarrador, mudar: setVisibilidade } : undefined}
        avisos={[
          ...(primario && atributoId !== primario ? ["Atributo alternativo: uso conforme a ficção e o foco da ação."] : []),
          ...(requisito ? [requisito] : []),
        ]}
        contra={defesaTipo ? { contra: DEFESAS[defesaTipo].contra, critico: DEFESAS[defesaTipo].critico } : undefined}
        descricao={(pericia as { descricao_longa?: string; descricao_curta?: string } | null)?.descricao_longa
          ?? pericia?.descricao_curta ?? (pericia ? undefined : atributoDef?.descricao_longa ?? atributoDef?.descricao_curta)}
        extra={podeBrecha ? (
          <label className="pf-aviso">
            <input type="checkbox" checked={brecha} disabled={rolando} onChange={(e) => setBrecha(e.target.checked)} />
            Gastar 1 Brecha neste teste de infiltração (+1)
          </label>
        ) : undefined}
        erro={erroRolagem}
        rolar={{
          pode: podeRolar,
          detalhe: testeColapso ? (ultimoTeste ? `1d${FACES_DO_TESTE} · 10 no dado` : `1d${FACES_DO_TESTE}${sinal(valorAtributo)} · CD ${CD_DO_COLAPSO}`) : `1d${FACES_DO_TESTE}${sinal(total)}${cd ? ` · CD ${cd}` : ""}`,
          onRoll: (forca) => void doRoll(forca),
          onCarga: setCarga,
        }}
      />
    );
  }

  return (
    <div style={CAMADA} data-testid="console-rolagem-camada">
      {/* Sem Console pra centralizar (ação do token), `posicao` é a TELA
          INTEIRA (`inset: 0` + grid centrado) — com `pointer-events:
          auto` ali, a caixa engolia todo clique no mapa. Quem ocupa a
          tela deixa passar; só a janela em si recebe clique. */}
      <div style={{ ...posicao, pointerEvents: centro ? "auto" : "none" }}>
      <div ref={janelaRef} style={{ pointerEvents: "auto" }}>
      {/* A moldura da janela Rolar Dados da mesa (linha F), sem o arrasto: aqui ela vive presa ao Console.
          `rv-moldura-rolagem` traz os tokens da mesa (fontes, acento), que fora do `.rv-mesa` não chegam. */}
      <section className="rv-moldura-rolagem rv-fp rv-fp--f rv-dados-painel" role="dialog" aria-label="Rolar dados" data-testid="console-painel-rolagem"
        style={{ position: "relative", left: "auto", top: "auto", ["--jf-acento" as string]: "#00d4ff" }}>
        <header className="rv-fp-cab">
          <span className="rv-fp-cab-icone" aria-hidden="true"><Dices size={16} /></span>
          <span className="rv-fp-cab-txt">
            <span className="rv-fp-titulo">Rolar Dados</span>
            {/* Como na ferramenta da mesa, sem linha de estado — exceto quando ela muda a regra. */}
            {testeColapso && <span className="rv-fp-modo">{modo}</span>}
          </span>
          <button type="button" className="rv-fp-fechar" aria-label="Fechar rolagem" onClick={onFechar}><X size={15} /></button>
        </header>
        <div className="rv-dados-corpo jf-corpo rup-scroll">
          <CorpoTesteF
            s={estado}
            identidade={identidade && mesa ? { id: mesa.characterId, ...identidade } : null}
            visibilidade={mesa ? visibilidade : undefined}
            onVisibilidade={mesa ? setVisibilidade : undefined}
            ehNarrador={ehNarrador}
            rotulo={rotulo}
            nota={nota}
            travado={testeColapso}
            extra={podeBrecha ? (
              <label className="rv-rf-aviso">
                <input type="checkbox" checked={brecha} disabled={rolando} onChange={(e) => setBrecha(e.target.checked)} />
                {" "}Gastar 1 Brecha neste teste de infiltração (+1)
              </label>
            ) : defesa && !defesa.usouReacao ? (
              <p role="status" className="rv-rf-aviso">
                Sem Reação disponível — {defesa.defesasSemReacao}ª defesa sem Reação nesta rodada, penalidade cumulativa
                de <strong>{defesa.penalidade}</strong> já aplicada.
              </p>
            ) : undefined}
          />
        </div>
      </section>
      </div>
      </div>
    </div>
  );
}

/**
 * SEM BACKDROP — é uma janela flutuante, não um modal.
 *
 * A ferramenta do VTT nunca escureceu o mapa nem bloqueou o clique
 * atrás dela, e esta é a mesma ferramenta: com a rolagem aberta dá pra
 * continuar mexendo no Console (marcar uma condição, gastar um PA,
 * clicar noutra perícia) sem fechar nada. A camada existe só pra
 * POSICIONAR a janela em coordenada de tela; `pointer-events: none`
 * garante que ela não intercepte nada — só a própria janela recebe
 * clique (`pointer-events: auto`, logo acima).
 *
 * Por consequência, fechar é pelo X. Não existe "clicar fora": fora
 * dela a pessoa está clicando no Console, e isso tem que funcionar.
 */
const CAMADA: React.CSSProperties = {
  position: "fixed", inset: 0, zIndex: 520,
  pointerEvents: "none",
};
