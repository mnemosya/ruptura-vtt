"use client";

/**
 * ROLADOR DE DADOS — controles no visual literal do design em
 * `chat % dice tray/src/components/dice.tsx`, MAS a física não mora
 * mais aqui dentro. Antes cada pool (teste, conjunto livre) montava
 * sua própria `PhysicsDiceArena` numa caixinha do painel — a bandeja
 * do estudo de origem. A mesa real segue o Foundry: rolar joga os
 * dados sobre o PALCO inteiro (`MesaDadosOverlay`, montado uma vez por
 * mesa), e este componente só pede a rolagem via `useRolarNaMesa` e
 * espera o resultado. Enquanto a física roda lá fora, o ícone chato
 * (`PolyDie`) do conjunto pulsa aqui — é só o retrato do pedido, não
 * mais o palco dele.
 *
 * Como o projeto não usa Tailwind, cada utilitário do arquivo original
 * virou estilo inline com o MESMO valor — tamanho, tracking, cor e peso
 * são os do design, não uma aproximação.
 *
 * ROLAGEM DE VERDADE (não mais maquete): os atributos e perícias vêm da
 * FICHA do personagem, lidos no servidor (`_painel/acoes/rolagemPainel`),
 * a regra é a do sistema (`lib/dice` — 1d10 + atributo + perícia + mod,
 * contra CD ou contestado, e as seis faixas de margem; cap. 13), e o
 * resultado é GRAVADO no `table_logs`
 * como `rolagem_pericia`/`rolagem_expressao` — o mesmo tipo que a aba
 * Rolagens do Console grava e que o Chat da mesa já sabe desenhar.
 *
 * O que este rolador NÃO faz, de propósito: talentos que mexem na
 * rolagem (dado de gatilho, promoção de margem, tokens de aliado) e a
 * automação de condições continuam no Console — aqui é o teste puro.
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Eye, Lock, Minus, Plus, Users } from "lucide-react";
import { createPortal } from "react-dom";
import { PolyDie } from "./PolyDie";
import {
  ACCENTS, BODY, CampoCD, DISPLAY, aoPassarMouse, DadosRolados, FaixaResultado, FaixaSoma, GroupLabel, INK, INK_DIM, INK_FAINT, MONO,
  RESULTS, RollButton, Select, SeletorVisibilidade, Stack, Stepper, VISIBILIDADES,
  type Accent, type ResultKey,
} from "./ResultadoRolagem";
import type { PhysicsDieSpec } from "./ArenaDados";
import { useRolarNaMesa } from "./ContextoMesaDados";
import { CARGA_MAX_MS } from "./lancamento";
import { Chevron, Dice } from "./icones";
import {
  lerContextoRolagemAction,
  registrarRolagemLivreAction,
  registrarRolagemPericiaAction,
  type ContextoRolagem,
  type FichaRolagem,
} from "../_painel/acoes/rolagemPainel";
import type { TableLogVisibility } from "../../../../../lib/table";
import { FACES_DO_TESTE } from "../../../../../lib/dice/types";
import { useDicaPortal } from "../_painel/ui/DicaPortal";
import "./rolador-e.css";
import { ehEnter } from "../../../../_design/teclado";

/* Tokens do design, faixas de margem e as peças de RESULTADO moram em
   `ResultadoRolagem.tsx` — o Console do Personagem desenha o resultado
   dele com as MESMAS, e uma cópia aqui viraria duas versões da mesma
   faixa pra divergirem com o tempo. */

const LOOSE = [4, 6, 8, 10, 12, 20, 100];

/** Como o conjunto livre conta: somando tudo, ou pegando o maior ou o menor. */
type CountMode = "sum" | "high" | "low";

function ModeToggle({ value, onChange }: { value: CountMode; onChange: (m: CountMode) => void }) {
  const opts: { k: CountMode; label: string }[] = [
    { k: "sum", label: "Somar" },
    { k: "high", label: "Maior" },
    { k: "low", label: "Menor" },
  ];
  return (
    <div className="rv-dados-modo" style={{ display: "inline-flex", borderRadius: 0, border: "1px solid var(--fj-fundo-7, #1c2b45)" }}>
      {opts.map((o) => {
        const on = o.k === value;
        return (
          <button key={o.k} type="button" onClick={() => onChange(o.k)} aria-pressed={on}
            style={{
              padding: "6px 10px", border: 0, cursor: "pointer",
              fontFamily: DISPLAY, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.14em",
              color: on ? ACCENTS.arcane.hex : "#6f83a3", background: on ? ACCENTS.arcane.soft : "transparent",
            }}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ---- conjunto livre ---------------------------------------------- */

/**
 * Estado + rolagem do conjunto livre, separado do desenho (`FreePool`,
 * na bandeja do chat e no rolador clássico): a regra (d100 = dois d10,
 * registro no log) mora num lugar só.
 */
function useLivre({
  initial = {} as Record<number, number>, defaultMode = "sum" as CountMode,
  campaignId = null, characterId = null, visibilidade = "public" as TableLogVisibility,
}: {
  initial?: Record<number, number>; defaultMode?: CountMode;
  campaignId?: string | null; characterId?: string | null; visibilidade?: TableLogVisibility;
}) {
  const [counts, setCounts] = useState<Record<number, number>>(initial);
  const [mods, setMods] = useState(0);
  const [cdInput, setCdInput] = useState("");
  const [mode, setMode] = useState<CountMode>(defaultMode);
  const [results, setResults] = useState<{ sides: number; value: number }[] | null>(null);
  const [rolling, setRolling] = useState(false);
  const [landed, setLanded] = useState(false);
  const [liveCharge, setLiveCharge] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const rolarNaMesa = useRolarNaMesa();
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  const add = (s: number) => { if (rolling) return; setResults(null); setCounts((c) => ({ ...c, [s]: (c[s] || 0) + 1 })); };
  const dec = (s: number) => { if (rolling) return; setResults(null); setCounts((c) => { const n = { ...c }; if ((n[s] || 0) > 1) n[s]--; else delete n[s]; return n; }); };
  const clear = () => { if (rolling) return; setResults(null); setCounts({}); setMods(0); setCdInput(""); };

  /** CD digitada, ou `null` enquanto o campo estiver vazio/ilegível. */
  const cdNumero = (() => {
    if (cdInput.trim() === "") return null;
    const n = Number.parseInt(cdInput, 10);
    return Number.isFinite(n) ? n : null;
  })();

  /* conjunto achatado, derivado das contagens */
  const pool = LOOSE.flatMap((s) => Array.from({ length: counts[s] || 0 }, () => s));

  const roll = async (forca: number) => {
    if (rolling || pool.length === 0 || !rolarNaMesa) return;
    setRolling(true);
    setLanded(false);
    setResults(null);
    setErro(null);
    /**
     * UM d100 SÃO DOIS d10 na mesa — dezena e unidade.
     *
     * Não existe peça de cem faces: percentil se rola com um d10 de
     * dezenas (00, 10, … 90) e um d10 comum (1 a 10), e a soma das
     * duas faces dá 1 a 100 sem caso especial — 00+1 é 1, 90+10 é 100,
     * e cada valor sai de exatamente uma combinação, então a
     * distribuição é uniforme de verdade.
     *
     * Por isso a MESA recebe dois corpos por d100, mas o conjunto na
     * janela continua mostrando UMA peça com o total: quem pediu um
     * d100 pediu um número de 1 a 100, não dois números pra somar de
     * cabeça. `mapa` liga o que foi pedido ao que caiu.
     */
    const dice: PhysicsDieSpec[] = [];
    const mapa: number[][] = [];
    pool.forEach((sides, index) => {
      if (sides === 100) {
        mapa[index] = [dice.length, dice.length + 1];
        dice.push({ id: `free-${index}-dez`, sides: 100 }, { id: `free-${index}-uni`, sides: 10 });
      } else {
        mapa[index] = [dice.length];
        dice.push({ id: `free-${index}`, sides });
      }
    });
    const final = await rolarNaMesa(dice, ACCENTS.arcane.hex, forca);
    const juntados = pool.map((sides, index) => ({
      sides,
      value: mapa[index].reduce((t, j) => t + (final[j]?.value ?? 0), 0),
    }));
    setResults(juntados);
    setRolling(false);
    setLanded(true);
    setTimeout(() => setLanded(false), 500);

    // Fora de uma mesa (harness `/dev/dados`) a rolagem é só ensaio —
    // não existe log pra gravar. Dentro dela, vira registro.
    if (!campaignId) return;
    const r = await registrarRolagemLivreAction({
      campaignId,
      characterId,
      // O log guarda o que foi PEDIDO: um d100 é uma linha de 1–100,
      // não as duas peças que a física usou pra chegar nela (a de
      // dezenas chega a sair 0, que o servidor recusa — e com razão,
      // porque 0 não é resultado de dado nenhum).
      dados: juntados.map((d) => ({ faces: d.sides, valor: d.value })),
      modificador: mods,
      modo: mode,
      cd: cdNumero,
      visibilidade,
    });
    if (!r.ok) setErro(r.erro ?? "Falha ao registrar a rolagem.");
  };

  const valores = results?.map((d) => d.value) ?? [];
  const diceBase = results ? (mode === "high" ? Math.max(...valores) : mode === "low" ? Math.min(...valores) : valores.reduce((a, b) => a + b, 0)) : 0;
  const bestIdx = results && mode !== "sum" ? valores.indexOf(diceBase) : -1;
  const finalSum = diceBase + mods;

  return {
    counts, mods, setMods, cdInput, setCdInput, mode, setMode, results, rolling, landed, liveCharge, setLiveCharge,
    erro, total, pool, add, dec, clear, roll, cdNumero, diceBase, bestIdx, finalSum, podeRolar: !!rolarNaMesa,
  };
}

function FreePool({
  size = 46, solidRoll = false, initial = {} as Record<number, number>, defaultMode = "sum" as CountMode,
  campaignId = null, characterId = null, visibilidade = "public" as TableLogVisibility,
}: {
  size?: number; solidRoll?: boolean; initial?: Record<number, number>; defaultMode?: CountMode;
  campaignId?: string | null; characterId?: string | null; visibilidade?: TableLogVisibility;
}) {
  const {
    counts, mods, setMods, cdInput, setCdInput, mode, setMode, results, rolling, landed, liveCharge, setLiveCharge,
    erro, total, pool, add, dec, clear, roll, cdNumero, diceBase, bestIdx, finalSum, podeRolar,
  } = useLivre({ initial, defaultMode, campaignId, characterId, visibilidade });
  const dieSize = size - 4;

  return (
    // `gap` igual ao do teste de Ruptura (`<Stack gap={20}>`): as duas
    // abas são a mesma janela e estavam respirando diferente.
    <Stack gap={20}>
      {/* paleta — clique adiciona, botão direito remove */}
      <div>
        <GroupLabel>Dados</GroupLabel>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {LOOSE.map((s) => {
            const n = counts[s] || 0;
            return (
              <button key={s} type="button" onClick={() => add(s)} onContextMenu={(e) => { e.preventDefault(); dec(s); }}
                title={`d${s} — clique adiciona · direito remove`} aria-label={`Adicionar d${s}`}
                style={{ position: "relative", border: 0, padding: 0, background: "transparent", cursor: "pointer", transition: "transform .15s" }}
                onMouseEnter={(e) => { e.currentTarget.style.transform = "translateY(-2px)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.transform = "none"; }}>
                {/* Silhueta limpa + nome EMBAIXO. Dentro do dado o
                    número lia como face sorteada, que é o que ele
                    significa no conjunto logo abaixo — duas coisas
                    diferentes com a mesma cara. E "100" não cabia
                    dentro sem encolher a tipografia dos outros. */}
                <PolyDie sides={s} semValor active={n > 0} accent={ACCENTS.arcane.hex} soft={ACCENTS.arcane.soft} size={size} />
                <span style={{ display: "block", marginTop: 5, fontFamily: MONO, fontSize: 10, fontWeight: 700, letterSpacing: ".08em", color: n > 0 ? ACCENTS.arcane.hex : INK_DIM }}>
                  d{s}
                </span>
                {n > 0 && (
                  <span style={{ position: "absolute", right: -4, top: -4, display: "flex", height: 16, minWidth: 16, alignItems: "center", justifyContent: "center", padding: "0 4px", borderRadius: 999, background: ACCENTS.arcane.hex, color: "#08111c", fontFamily: MONO, fontSize: 10, fontWeight: 700 }}>{n}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* conjunto — ícones individuais (sem chips). Enquanto a mesa
          rola, os mesmos ícones pulsam: o espetáculo está lá fora, não
          aqui — este é só o retrato do pedido. */}
      {/* Sem `minHeight` fixo: com o conjunto vazio a faixa reservada
          virava uma tira em branco entre a paleta e o modo. O espaço
          aparece junto com a primeira peça escolhida. */}
      <div style={{ minHeight: 36, display: total === 0 ? "none" : undefined }}>
        {total === 0 ? null : (
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
            {pool.map((s, i) => {
              // Tremor durante a CARGA — porte literal de `charge
              // dice/src/components/dice.tsx` (`FreePool`).
              const tremendo = liveCharge > 0 && !rolling;
              return (
                <button key={i} type="button" onClick={() => dec(s)} disabled={rolling} title="clique para remover"
                  style={{
                    border: 0, padding: 0, background: "transparent", cursor: rolling ? "default" : "pointer", transition: "transform .15s",
                    ...(tremendo ? {
                      animation: `rup-charge-shake ${(0.15 - liveCharge * 0.08).toFixed(3)}s ${i * 0.022}s linear infinite`,
                      opacity: 0.55 + liveCharge * 0.45,
                      ["--shake-x" as string]: `${(0.5 + liveCharge * 3.5).toFixed(1)}px`,
                      ["--shake-r" as string]: `${(0.2 + liveCharge * 1.4).toFixed(2)}deg`,
                    } : undefined),
                  }}
                  onMouseEnter={(e) => { if (!rolling) e.currentTarget.style.transform = "translateY(-2px)"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.transform = "none"; }}>
                  {rolling ? (
                    <span className="rv-dados-rolando" style={{ animationDelay: `${(i % 6) * 0.06}s` }}>
                      <PolyDie sides={s} accent={ACCENTS.arcane.hex} soft={ACCENTS.arcane.soft} size={dieSize} />
                    </span>
                  ) : results ? (
                    <PolyDie sides={s} value={results[i]?.value} active={i === bestIdx} landed={landed} rollIndex={i} accent={ACCENTS.arcane.hex} soft={ACCENTS.arcane.soft} size={dieSize} />
                  ) : (
                    <PolyDie sides={s} accent={ACCENTS.arcane.hex} soft={ACCENTS.arcane.soft} size={dieSize} />
                  )}
                </button>
              );
            })}
            <button type="button" onClick={clear} disabled={rolling}
              {...(rolling ? {} : aoPassarMouse({ color: ACCENTS.danger.hex }))}
              style={{ marginLeft: 4, border: 0, background: "transparent", cursor: rolling ? "default" : "pointer", fontFamily: MONO, fontSize: 10, textTransform: "uppercase", letterSpacing: "0.1em", color: INK_FAINT, transition: "color .14s" }}>limpar</button>
          </div>
        )}
      </div>

      {/* contagem + modificador — mesma linha, mesma altura */}
      <div style={{ display: "flex", alignItems: "stretch", gap: 8 }}>
        <ModeToggle value={mode} onChange={setMode} />
        <Stepper value={mods} onChange={setMods} />
      </div>

      {rolling && <span className="rv-dados-status">rolando na mesa…</span>}

      {/* total */}
      {results && !rolling && (
        <div className="rup-reveal">
          {/* Mesmo componente que o card do chat desenha
              (`FaixaSoma`) — o desenho desta faixa saiu daqui de
              dentro justamente pra que os dois não divirjam. */}
          <FaixaSoma base={diceBase} modificador={mods} total={finalSum} cd={cdNumero} modo={mode} testId="resultado-dados" />
        </div>
      )}

      {erro && <ErroRolagem texto={erro} />}

      {/* Mesma CD do teste de Ruptura. Aqui ela decide
          só SUCESSO (total ≥ CD): faixa de margem é regra do teste de
          d8, não de uma soma qualquer de dados. */}
      <CampoCD value={cdInput} onChange={setCdInput} />

      <RollButton label={total === 0 ? "Escolha dados" : rolling ? "Rolando…" : `Rolar ${total} dado${total !== 1 ? "s" : ""}`} disabled={total === 0 || rolling || !podeRolar} solid={solidRoll} onRoll={roll} onChargeChange={setLiveCharge} />
    </Stack>
  );
}

/* ================================================================== */
/*  Leitura do teste de Ruptura                                        */
/* ================================================================== */

/**
 * Resultado JÁ RESOLVIDO PELO SERVIDOR. O cliente não recalcula nada:
 * ele manda as faces que a física produziu e recebe de volta o teste
 * fechado (total, sucesso, margem), do mesmo jeito que o Console
 * resolve. Assim não existem duas versões da regra pra divergir.
 */
type Roll = {
  dados: number[];
  /** O Dado Normal que entrou no total (o d10; nas rolagens de Colapso, o maior d8). */
  maiorDado: number;
  /** Faces do dado do teste: 10; o teste decisivo de Colapso ainda rola d8. */
  faces: number;
  /** Atributo somado ao total; `null` quando ele não soma (Colapso). */
  atributo: { nome: string; valor: number } | null;
  pericia: string | null;
  periciaValor: number;
  modificador: number;
  total: number;
  cd: number | null;
  /** Teste contestado: o total do oponente (no lugar da CD). */
  oponente: number | null;
  sucesso: boolean | null;
  classificacao: ResultKey | null;
};

const SEM_PERICIA = "";

/**
 * Enquanto a primeira leitura não chega, a janela já abre com a linha
 * de quem não tem personagem (tudo em 0); só o seletor de personagem e
 * os valores chegam depois. Não rola — `podeRolar` espera a ficha real.
 */
const FICHA_PROVISORIA: FichaRolagem = {
  characterId: "\u0000carregando",
  nome: "",
  atributos: [{ id: "corpo", nome: "Corpo", valor: 0 }, { id: "mente", nome: "Mente", valor: 0 }, { id: "animo", nome: "Ânimo", valor: 0 }],
  pericias: [],
} as unknown as FichaRolagem;

/** Contra o quê o teste rola: uma CD, ou o total do oponente (contestado). */
export type AlvoTipo = "cd" | "contestado";

/**
 * Estado do teste de Ruptura, agora amarrado à FICHA de verdade.
 *
 * `ficha` chega do servidor (`lerContextoRolagemAction`); sem ela não
 * há teste — o rolador mostra o motivo em vez de inventar atributos.
 */
const COR_SOBRECARGA = "#ff8a1f";

function useTest(campaignId: string | null, ficha: FichaRolagem | null, visibilidade: TableLogVisibility, magista = false) {
  const [atributoId, setAtributoId] = useState("");
  const [periciaId, setPericiaId] = useState(SEM_PERICIA);
  const [mods, setMods] = useState(0);
  const [cdInput, setCdInput] = useState("");
  const [alvoTipo, setAlvoTipo] = useState<AlvoTipo>("cd");
  const [oponenteInput, setOponenteInput] = useState("10");
  const [roll, setRoll] = useState<Roll | null>(null);
  const [rolling, setRolling] = useState(false);
  const [landed, setLanded] = useState(false);
  const [carga, setCarga] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const rolarNaMesa = useRolarNaMesa();

  // Troca de personagem zera a escolha: um atributo do personagem
  // anterior não faz sentido no novo, e um resultado velho embaixo de
  // outra ficha é pior que nenhum.
  useEffect(() => {
    setAtributoId(ficha?.atributos[0]?.id ?? "");
    setPericiaId(SEM_PERICIA);
    setRoll(null);
    setErro(null);
    // Só a troca de personagem zera: a ficha conferida por trás (cache)
    // chega como objeto novo e não pode desfazer o que a pessoa escolheu.
  }, [ficha?.characterId]);
  // A ficha mudou e o atributo escolhido sumiu dela: volta ao primeiro.
  useEffect(() => {
    if (ficha && !ficha.atributos.some((a) => a.id === atributoId)) setAtributoId(ficha.atributos[0]?.id ?? "");
  }, [ficha, atributoId]);

  const atributo = ficha?.atributos.find((a) => a.id === atributoId) ?? null;
  const pericia = periciaId ? ficha?.pericias.find((p) => p.id === periciaId) ?? null : null;
  const podeRolar = !!campaignId && !!ficha && ficha !== FICHA_PROVISORIA && !!atributo && !!rolarNaMesa;

  const doRoll = async (forca: number) => {
    if (rolling || !podeRolar || !ficha || !atributo || !rolarNaMesa || !campaignId) return;
    setRolling(true);
    setLanded(false);
    setRoll(null);
    setErro(null);

    // A física primeiro: as faces do teste são as que os corpos
    // mostrarem quando pararem — nunca sorteadas antes.
    // O Dado Normal, um d10; o magista rola junto o Dado de
    // Sobrecarga, outro d10, laranja (cap. 13). O resultado sai do
    // Normal; o de Sobrecarga fica registrado para a troca (cap. 18).
    const pedido: PhysicsDieSpec[] = [{ id: "teste-0", sides: FACES_DO_TESTE }];
    if (magista) pedido.push({ id: "sobrecarga-0", sides: FACES_DO_TESTE, sobrecarga: true, accent: COR_SOBRECARGA, corpo: "brasa" });
    const fisicos = await rolarNaMesa(pedido, "#00d4ff", forca);
    const dados = fisicos.filter((d) => d.id === "teste-0").map((d) => d.value);
    const dadoSobrecarga = fisicos.find((d) => d.id === "sobrecarga-0")?.value ?? null;

    const contestado = alvoTipo === "contestado";
    const cd = cdInput.trim() === "" ? null : Number.parseInt(cdInput, 10);
    const oponente = Number.parseInt(oponenteInput, 10);
    const r = await registrarRolagemPericiaAction({
      campaignId,
      characterId: ficha.characterId,
      atributoId: atributo.id,
      periciaId: pericia?.id ?? null,
      modificador: mods,
      cd: !contestado && Number.isFinite(cd) ? cd : null,
      // O empate favorece quem iniciou; quem rola por aqui é quem age.
      oponente: contestado && Number.isFinite(oponente) ? { resultado: oponente, iniciou: "eu" } : null,
      dados,
      dadoSobrecarga,
      visibilidade,
    });

    setRolling(false);
    if (!r.ok || !r.dados) {
      setErro(r.erro ?? "Falha ao registrar a rolagem.");
      return;
    }
    const p = r.dados.payload as Record<string, unknown>;
    const num = (k: string) => (typeof p[k] === "number" ? (p[k] as number) : null);
    setRoll({
      dados: Array.isArray(p.dados) ? (p.dados as number[]) : dados,
      maiorDado: num("dadoEscolhido") ?? dados[0] ?? 0,
      faces: num("faces") ?? FACES_DO_TESTE,
      atributo: { nome: typeof p.atributo === "string" ? p.atributo : atributo.nome, valor: num("atributoValor") ?? atributo.valor },
      pericia: typeof p.pericia === "string" ? p.pericia : null,
      periciaValor: num("periciaValor") ?? 0,
      modificador: num("modificador") ?? mods,
      total: num("total") ?? 0,
      cd: num("cd"),
      oponente: num("oponenteResultado"),
      sucesso: typeof p.sucesso === "boolean" ? p.sucesso : null,
      classificacao: typeof p.classificacaoMargem === "string" ? (p.classificacaoMargem as ResultKey) : null,
    });
    setLanded(true);
    setTimeout(() => setLanded(false), 500);
  };

  return {
    ficha, atributoId, setAtributoId, periciaId, setPericiaId, atributo, pericia,
    mods, setMods, cdInput, setCdInput, alvoTipo, setAlvoTipo, oponenteInput, setOponenteInput,
    roll, doRoll, rolling, landed, carga, setCarga, erro, podeRolar,
  };
}

/**
 * Retrato do pool — os ícones do atributo. A física acontece na mesa,
 * fora daqui: enquanto ela roda, os mesmos ícones pulsam em vez de
 * virar uma segunda arena; assim que assenta, mostram a face lida.
 *
 * Enquanto CARREGA (antes de soltar), os ícones tremem — porte literal
 * de `charge dice/src/components/dice.tsx` (`TestPool`).
 */
function TestPool({
  r, count, size = 46, rolling = false, landed = false, carga = 0, facesPadrao = FACES_DO_TESTE,
}: {
  r: Roll | null; count: number; size?: number; rolling?: boolean; landed?: boolean; carga?: number;
  /** Faces antes de rolar (o Colapso ainda mostra d8). */
  facesPadrao?: number;
}) {
  const faces = r?.faces ?? facesPadrao;
  const tremendo = carga > 0 && !rolling;
  const n = rolling ? count : r ? r.dados.length : count;
  const maiorIdx = r ? r.dados.indexOf(r.maiorDado) : -1;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
      {/* Parado (rolou, ou nem rolou ainda) é a MESMA fileira que o
          Console desenha — `DadosRolados`. Só os dois estados
          animados, que existem só aqui (rolando na mesa, tremendo sob
          carga), continuam montados dado a dado. */}
      {rolling || tremendo ? (
        Array.from({ length: n }, (_, i) => (
          rolling ? (
            <span key={i} className="rv-dados-rolando" style={{ animationDelay: `${(i % 6) * 0.06}s` }}>
              <PolyDie sides={faces} dim size={size} />
            </span>
          ) : (
            <div key={i} className="rv-dados-treme" style={{
              animation: `rup-charge-shake ${(0.15 - carga * 0.08).toFixed(3)}s ${i * 0.018}s linear infinite`,
              opacity: 0.55 + carga * 0.45,
              ["--shake-x" as string]: `${(0.5 + carga * 3.5).toFixed(1)}px`,
              ["--shake-r" as string]: `${(0.2 + carga * 1.4).toFixed(2)}deg`,
            }}>
              <PolyDie sides={faces} value={r ? r.dados[i] : undefined} active={!!r && i === maiorIdx} size={size} />
            </div>
          )
        ))
      ) : (
        <DadosRolados
          dados={r ? r.dados : Array.from({ length: n }, () => 0)}
          maiorDado={r ? r.maiorDado : -1}
          faces={faces}
          size={size}
          landed={landed}
          dim={!r}
          acento={r?.classificacao ? RESULTS[r.classificacao].accent : undefined}
        />
      )}
      {rolling && <span className="rv-dados-status" style={{ marginLeft: 2 }}>rolando na mesa…</span>}
    </div>
  );
}

/** Faixa de resultado — a compartilhada, sem tradução: `Roll` já usa os mesmos nomes. */
function ResultBanner({ r }: { r: Roll }) {
  return <FaixaResultado r={r} />;
}

/** Aviso curto quando o teste não tem ficha pra rolar. */
function SemFicha({ motivo }: { motivo: string }) {
  return (
    <div style={{ borderRadius: 0, border: "1px solid var(--fj-fundo-7, #1c2b45)", background: "var(--fj-fundo-3, #0a1220)", padding: "14px 12px", textAlign: "center" }}>
      <div style={{ fontFamily: DISPLAY, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.16em", color: INK_DIM }}>Sem personagem</div>
      <p style={{ margin: "8px 0 0", fontFamily: BODY, fontSize: 12, lineHeight: 1.5, color: INK_FAINT }}>{motivo}</p>
    </div>
  );
}

function RupturaTest({ s }: { s: ReturnType<typeof useTest> }) {
  const { ficha, atributo } = s;

  if (!ficha) {
    return <SemFicha motivo="Selecione no mapa um token ligado a um personagem que você controla — o teste usa os atributos e perícias da ficha dele." />;
  }

  const opcoesAtributo = ficha.atributos.map((a) => ({ id: a.id, rotulo: a.nome, valor: `+${a.valor}` }));
  const opcoesPericia = [
    { id: SEM_PERICIA, rotulo: "Sem perícia" },
    ...ficha.pericias.map((p) => ({ id: p.id, rotulo: p.nome, valor: `+${p.valor}` })),
  ];
  const base = (atributo?.valor ?? 0) + (s.pericia?.valor ?? 0) + s.mods;

  return (
    <>
      {/* Atributo · Perícia · Modificadores na MESMA grade. O cabeçalho
          "Teste de Ruptura" saiu: o título da janela já diz o que é, e
          o nome da ficha ali repetia o que o "Rolando como" acima
          mostra. A perícia leva mais espaço que o atributo porque os
          nomes dela são mais longos (Balística, Engenharia…). */}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.35fr) auto", gap: 8, alignItems: "end" }}>
        <Select label="Atributo" value={s.atributoId} onChange={s.setAtributoId} options={opcoesAtributo} />
        <Select label="Perícia" value={s.periciaId} onChange={s.setPericiaId} options={opcoesPericia} />
        <div>
          <span style={{ display: "block", fontFamily: DISPLAY, fontSize: 10, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.16em", color: INK_FAINT }}>Mod.</span>
          <div style={{ marginTop: 4 }}><Stepper value={s.mods} onChange={s.setMods} /></div>
        </div>
      </div>

      <div style={{ borderRadius: 0, padding: 14, background: "var(--fj-fundo-3, #0a1220)", border: "1px solid var(--fj-fundo-6, #16233a)" }}>
        <div style={{ marginBottom: 12, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontFamily: MONO, fontSize: 10, textTransform: "uppercase", letterSpacing: "0.14em", color: INK_FAINT }}>
            <span style={{ color: "#00d4ff" }}>1d10</span> {base >= 0 ? "+" : "−"} {Math.abs(base)} · {base + 1}–{base + 10}
          </span>
          <span style={{ fontFamily: MONO, fontSize: 10, textTransform: "uppercase", letterSpacing: "0.1em", color: INK_FAINT }}>
            {s.cdInput.trim() === "" ? "sem CD definida" : `cd ${s.cdInput}`}
          </span>
        </div>
        <TestPool r={s.roll} count={1} rolling={s.rolling} landed={s.landed} carga={s.carga} />
        {s.roll && !s.rolling && <div className="rup-reveal" style={{ marginTop: 14 }}><ResultBanner r={s.roll} /></div>}
      </div>

      {s.erro && <ErroRolagem texto={s.erro} />}

      <CampoCD value={s.cdInput} onChange={s.setCdInput} />

      <RollButton
        label={s.rolling ? "Rolando…" : s.roll ? "Rolar de novo" : "Rolar 1d10"}
        disabled={s.rolling || !s.podeRolar}
        onRoll={s.doRoll}
        onChargeChange={s.setCarga}
      />

    </>
  );
}

/** Erro de gravação — a rolagem aconteceu na mesa, mas não virou registro. */
function ErroRolagem({ texto }: { texto: string }) {
  return (
    <p role="alert" style={{
      margin: 0, borderRadius: 0, border: `1px solid ${ACCENTS.danger.hex}55`, background: ACCENTS.danger.soft,
      padding: "8px 10px", fontFamily: BODY, fontSize: 11.5, lineHeight: 1.45, color: "#ffd7dc",
    }}>
      {texto}
    </p>
  );
}

/* ================================================================== */
/*  Rolador com abas — Atributo & Perícia | Livre                      */
/* ================================================================== */

function DiceTabs({ tab, onChange }: { tab: "test" | "free"; onChange: (t: "test" | "free") => void }) {
  const tabs: { k: "test" | "free"; label: string; hint: string }[] = [
    { k: "test", label: "Atributo & Perícia", hint: "1d10 + atributo" },
    { k: "free", label: "Livre", hint: "d4 a d100" },
  ];
  return (
    <div className="rv-dados-tabs" role="tablist" aria-label="Tipo de rolagem" style={{ display: "flex", gap: 4, borderRadius: 0, padding: 4, background: "var(--fj-fundo-3, #0a1220)", border: "1px solid var(--fj-fundo-6, #16233a)" }}>
      {tabs.map((t) => {
        const on = t.k === tab;
        return (
          <button key={t.k} type="button" role="tab" aria-selected={on} onClick={() => onChange(t.k)}
            style={{
              display: "flex", flex: 1, flexDirection: "column", alignItems: "center", gap: 5, borderRadius: 0, padding: "8px 8px", cursor: "pointer",
              color: on ? ACCENTS.cyan.hex : "#6f83a3", background: on ? ACCENTS.cyan.soft : "transparent",
              border: `1px solid ${on ? ACCENTS.cyan.hex + "88" : "transparent"}`,
            }}>
            {/* 11px, não 10: com o piso de 10 a dica subiu de 7,5 pra
                10 e empatou com o rótulo. Um passo acima devolve a
                hierarquia sem furar o piso. */}
            <span style={{ fontFamily: DISPLAY, fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.14em" }}>{t.label}</span>
            <span style={{ fontFamily: MONO, fontSize: 10, textTransform: "uppercase", letterSpacing: "0.08em", color: INK_FAINT }}>{t.hint}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ================================================================== */
/*  Contexto da mesa — quem rola, com que ficha, e quem enxerga         */
/* ================================================================== */

export interface PersonagemSugerido {
  id: string;
  nome: string;
}

/**
 * Carrega do SERVIDOR as identidades disponíveis e a ficha do
 * personagem escolhido. Refaz a cada troca de personagem — a ficha
 * pode ter mudado entre uma rolagem e outra, e o rolador não pode
 * trabalhar com um retrato velho de atributo.
 */
/**
 * Contextos já lidos, por campanha e personagem — vivem enquanto a
 * página está aberta. Reabrir a janela mostra o último na hora e só
 * confere com o servidor por trás, em vez de recarregar a lista toda.
 */
const cacheContexto = new Map<string, ContextoRolagem>();
const chaveContexto = (campaignId: string, characterId: string | null) => `${campaignId}|${characterId ?? ""}`;
/** O último personagem escolhido à mão em cada campanha. */
const ultimoEscolhido = new Map<string, string>();

function useContextoRolagem(campaignId: string | null, characterId: string | null) {
  const emCache = campaignId ? cacheContexto.get(chaveContexto(campaignId, characterId)) ?? null : null;
  const [ctx, setCtx] = useState<ContextoRolagem | null>(emCache);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [revisao, setRevisao] = useState(0);
  const recarregar = useCallback(() => setRevisao((n) => n + 1), []);

  useEffect(() => {
    if (!campaignId) { setCtx(null); return; }
    let cancelado = false;
    const guardado = cacheContexto.get(chaveContexto(campaignId, characterId));
    if (guardado) setCtx(guardado);
    else setCarregando(true);
    lerContextoRolagemAction(campaignId, characterId)
      .then((r) => {
        if (cancelado) return;
        if (r.ok && r.dados) {
          cacheContexto.set(chaveContexto(campaignId, characterId), r.dados);
          // A ficha que veio também responde pelo personagem dela.
          if (r.dados.ficha) cacheContexto.set(chaveContexto(campaignId, r.dados.ficha.characterId), r.dados);
          setCtx(r.dados);
          setErro(null);
        } else setErro(r.erro ?? "Falha ao carregar o contexto da rolagem.");
      })
      .catch(() => { if (!cancelado) setErro("Falha ao carregar o contexto da rolagem."); })
      .finally(() => { if (!cancelado) setCarregando(false); });
    return () => { cancelado = true; };
  }, [campaignId, characterId, revisao]);

  return { ctx, carregando, erro, recarregar };
}

export type Identidade = { id: string; nome: string; avatarUrl: string | null; tipo: "jogador" | "pn"; magista?: boolean };

/** O rosto + nome no formato do cartão de alvo — usado no gatilho e em cada linha da lista. */
function CartaoIdentidade({ p, onFalhaAvatar }: { p: Identidade; onFalhaAvatar?: (p: Identidade) => void }) {
  const [avatarFalhou, setAvatarFalhou] = useState(false);
  useEffect(() => { setAvatarFalhou(false); }, [p.avatarUrl]);
  return (
    <>
      <span className="rv-ident-face" aria-hidden="true">
        {p.avatarUrl && !avatarFalhou
          ? <img src={p.avatarUrl} alt="" onError={() => { setAvatarFalhou(true); onFalhaAvatar?.(p); }} />
          : p.nome.slice(0, 3).toUpperCase()}
      </span>
      <span className="rv-ident-nome">{p.nome}</span>
    </>
  );
}

/**
 * "ROLANDO COMO" — não é o `<select>` do navegador: o gatilho é o cartão
 * do personagem atual e abre uma LISTA de cartões (rosto, nome em mono,
 * cor do lado), a mesma linguagem da lista de alvos da ação do token.
 * A lista vai por portal pro `body` (a janela da ferramenta rola e
 * recortaria) e fecha com clique fora ou Esc.
 */
function SeletorIdentidade({ identidades, valor, onEscolher, desabilitado, onFalhaAvatar }: {
  identidades: Identidade[]; valor: string; onEscolher: (id: string) => void; desabilitado: boolean;
  onFalhaAvatar?: (p: Identidade) => void;
}) {
  const gatilho = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; width: number } | null>(null);
  const atual = identidades.find((p) => p.id === valor) ?? identidades[0];
  const fechar = useCallback(() => setPos(null), []);
  const abrir = () => {
    const r = gatilho.current?.getBoundingClientRect();
    if (r) setPos({ left: r.left, top: r.bottom + 6, width: r.width });
  };
  useEffect(() => {
    if (!pos) return;
    const fora = (e: PointerEvent) => {
      const alvo = e.target as Node;
      if (!lista.current?.contains(alvo) && !gatilho.current?.contains(alvo)) fechar();
    };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fechar(); gatilho.current?.focus(); } };
    window.addEventListener("pointerdown", fora);
    window.addEventListener("keydown", tecla, true);
    return () => { window.removeEventListener("pointerdown", fora); window.removeEventListener("keydown", tecla, true); };
  }, [pos, fechar]);
  if (!atual) return null;
  return (
    <div>
      <span style={{ fontFamily: DISPLAY, fontSize: 10, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.16em", color: INK_FAINT }}>Rolando como</span>
      <button
        ref={gatilho}
        type="button"
        className="rv-ident-cartao rv-ident-gatilho"
        data-lado={atual.tipo === "pn" ? "pn" : "pj"}
        aria-haspopup="listbox"
        aria-expanded={pos !== null}
        disabled={desabilitado}
        onClick={() => (pos ? fechar() : abrir())}
        data-testid="rolador-identidade"
      >
        <CartaoIdentidade p={atual} onFalhaAvatar={onFalhaAvatar} />
        <Chevron width={13} height={13} className="rv-ident-seta" style={{ transform: pos ? "rotate(180deg)" : "none" }} />
      </button>
      {pos && typeof document !== "undefined" && createPortal(
        <div
          ref={lista}
          className="rv-ident-lista"
          role="listbox"
          aria-label="Rolando como"
          style={{ left: pos.left, top: pos.top, width: pos.width }}
        >
          {identidades.map((p) => (
            <button
              key={p.id}
              type="button"
              role="option"
              aria-selected={p.id === atual.id}
              className="rv-ident-cartao"
              data-lado={p.tipo === "pn" ? "pn" : "pj"}
              onClick={() => { onEscolher(p.id); fechar(); gatilho.current?.focus(); }}
            >
              <CartaoIdentidade p={p} onFalhaAvatar={onFalhaAvatar} />
            </button>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}

/**
 * Rolador completo — é o corpo do painel flutuante “Rolar Dados”.
 *
 * `campaignId`/`personagemSugerido` vêm da mesa: o segundo é o
 * personagem do token selecionado, só uma SUGESTÃO — quem decide se a
 * conta pode rolar por ele é o servidor, que revalida a cada rolagem.
 */
/**
 * Quem rola + com que ficha + quem vê — o estado de topo do rolador,
 * igual nas duas peles (`classica` e `f`).
 */
function useRolador(campaignId: string | null, personagemSugerido: PersonagemSugerido | null) {
  const [visibilidade, setVisibilidade] = useState<TableLogVisibility>("public");
  // Sem token selecionado, volta no último personagem escolhido nesta mesa.
  const [escolhido, setEscolhidoBruto] = useState<string | null>(
    () => (!personagemSugerido && campaignId ? ultimoEscolhido.get(campaignId) ?? null : null),
  );
  const setEscolhido = useCallback((id: string | null) => {
    setEscolhidoBruto(id);
    if (id && campaignId) ultimoEscolhido.set(campaignId, id);
  }, [campaignId]);
  const characterId = escolhido ?? personagemSugerido?.id ?? null;
  const { ctx, carregando, erro, recarregar } = useContextoRolagem(campaignId, characterId);
  const avataresRenovados = useRef(new Set<string>());
  const magista = !!ctx?.ficha && !!ctx.personagens.find((p) => p.id === (ctx.ficha!.characterId ?? ""))?.magista;
  const s = useTest(campaignId, ctx?.ficha ?? (campaignId && !ctx && !erro ? FICHA_PROVISORIA : null), visibilidade, magista);

  // O token selecionado mudou: volta a seguir a sugestão da mesa, em
  // vez de ficar preso no personagem escolhido à mão da vez passada.
  const sugeridoAntes = useRef(personagemSugerido?.id);
  useEffect(() => {
    if (sugeridoAntes.current === personagemSugerido?.id) return;
    sugeridoAntes.current = personagemSugerido?.id;
    setEscolhidoBruto(null);
  }, [personagemSugerido?.id]);
  useEffect(() => { avataresRenovados.current.clear(); }, [campaignId]);

  const renovarAvatarComFalha = useCallback((p: Identidade) => {
    if (avataresRenovados.current.has(p.id)) return;
    avataresRenovados.current.add(p.id);
    recarregar();
  }, [recarregar]);

  const identidades = ctx?.personagens ?? [];

  // Sem token selecionado (nem escolha manual), o dropdown "Rolando
  // como" já cai visualmente no primeiro personagem controlável
  // (`identidades[0]`) — mas isso era só decoração: `characterId`
  // continuava `null`, a ficha nunca era buscada, e o painel mostrava
  // "Sem personagem" por baixo de um dropdown que parecia ter alguém
  // selecionado. Aqui a escolha visual vira a escolha de verdade,
  // pra qualquer quantidade de identidades. Selecionar um token no
  // mapa continua tendo prioridade (o efeito acima zera `escolhido`).
  useEffect(() => {
    if (!characterId && identidades.length > 0) setEscolhidoBruto(ctx?.ficha?.characterId ?? identidades[0].id);
  }, [characterId, identidades, ctx?.ficha?.characterId]);

  return { visibilidade, setVisibilidade, setEscolhido, characterId, ctx, carregando, erro, s, identidades, renovarAvatarComFalha };
}

/**
 * Rolador completo — é o corpo do painel flutuante “Rolar Dados”.
 *
 * `campaignId`/`personagemSugerido` vêm da mesa: o segundo é o
 * personagem do token selecionado, só uma SUGESTÃO — quem decide se a
 * conta pode rolar por ele é o servidor, que revalida a cada rolagem.
 *
 * Esta é a pele clássica, que o harness `/dev/dados` e a galeria de
 * estilos montam SOLTA. A janela da mesa (`PainelDados`) usa a da
 * proposta E: `useRoladorF` + `CabecalhoRoladorF` + `CorpoRoladorF`.
 */
export function RoladorDados({ size = 46, campaignId = null, personagemSugerido = null }: {
  size?: number;
  campaignId?: string | null;
  personagemSugerido?: PersonagemSugerido | null;
}) {
  return <RoladorClassico size={size} campaignId={campaignId} personagemSugerido={personagemSugerido} />;
}

function RoladorClassico({ size, campaignId, personagemSugerido }: {
  size: number; campaignId: string | null; personagemSugerido: PersonagemSugerido | null;
}) {
  const [tab, setTab] = useState<"test" | "free">("test");
  const { visibilidade, setVisibilidade, setEscolhido, characterId, ctx, carregando, erro, s, identidades, renovarAvatarComFalha } = useRolador(campaignId, personagemSugerido);
  return (
    <Stack gap={16}>
      <DiceTabs tab={tab} onChange={setTab} />

      {campaignId && identidades.length > 0 && (
        <SeletorIdentidade
          identidades={identidades}
          valor={characterId ?? identidades[0]?.id ?? ""}
          onEscolher={setEscolhido}
          desabilitado={s.rolling}
          onFalhaAvatar={renovarAvatarComFalha}
        />
      )}

      {carregando && !ctx && (
        <span style={{ fontFamily: MONO, fontSize: 10, textTransform: "uppercase", letterSpacing: "0.14em", color: INK_FAINT }}>
          carregando ficha…
        </span>
      )}
      {erro && <ErroRolagem texto={erro} />}

      {tab === "test"
        ? <Stack gap={20}><RupturaTest s={s} /></Stack>
        : <FreePool size={size} campaignId={campaignId} characterId={characterId} visibilidade={visibilidade} />}

      {campaignId && <SeletorVisibilidade valor={visibilidade} onChange={setVisibilidade} ehNarrador={!!ctx?.ehNarrador} />}
    </Stack>
  );
}

/* ================================================================== */
/*  Bandeja do chat — livre, simples, recolhida por padrão             */
/* ================================================================== */

export function BandejaDados({ campaignId = null, personagemSugerido = null, abrirSinal = 0 }: {
  campaignId?: string | null;
  personagemSugerido?: PersonagemSugerido | null;
  abrirSinal?: number;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => { if (abrirSinal > 0) setOpen(true); }, [abrirSinal]);
  const [visibilidade, setVisibilidade] = useState<TableLogVisibility>("public");
  const { ctx } = useContextoRolagem(open ? campaignId : null, personagemSugerido?.id ?? null);
  return (
    /* A CAIXA responde ao mouse como os cartões do feed: o peso na
       borda, o fundo só um sopro. Ela é o vizinho deles na coluna. */
    /* `className` e não só estilo inline: encostada no composer (no
       Chat) ela perde os cantos de baixo, e isso é decisão de LAYOUT de
       quem a hospeda — o raio sai daqui pra que a folha possa mandar. */
    /* Borda em LONGHANDS, não `border: 1px solid var(...)`: com `var()`
       no atalho, `style.getPropertyValue("border-color")` volta vazio,
       e o `aoPassarMouse` "restaurava" a cor para nada — a borda caía
       em `currentColor` e ficava clara depois do primeiro hover. */
    <div className="rv-bandeja-casca" {...aoPassarMouse({ "border-color": "var(--fj-fundo-7, #2a3b58)" })}
      style={{ background: "linear-gradient(160deg,var(--fj-fundo-3, #0b1322),var(--fj-fundo-2, #080e19))", borderWidth: 1, borderStyle: "solid", borderColor: "var(--fj-fundo-6, #16233a)", transition: "border-color .14s" }}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} data-testid="painel-bandeja-dados"
        {...aoPassarMouse({ background: "rgba(255,255,255,.015)" })}
        style={{ display: "flex", width: "100%", alignItems: "center", gap: 10, padding: "10px 14px", border: 0, background: "transparent", cursor: "pointer", transition: "background .14s" }}>
        <Dice width={15} height={15} style={{ color: "#00d4ff", flexShrink: 0 }} />
        <span style={{ fontFamily: DISPLAY, fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.16em", color: INK }}>Bandeja de Dados</span>
        <span style={{ fontFamily: MONO, fontSize: 10, textTransform: "uppercase", letterSpacing: "0.1em", color: INK_FAINT }}>livre · d4 a d100</span>
        <Chevron width={13} height={13} style={{ marginLeft: "auto", color: INK_FAINT, transform: open ? "rotate(180deg)" : "none" }} />
      </button>
      {open && (
        <div style={{ padding: "0 14px 14px", display: "flex", flexDirection: "column", gap: 12 }}>
          <FreePool size={40} initial={{}} campaignId={campaignId} characterId={personagemSugerido?.id ?? null} visibilidade={visibilidade} />
          {campaignId && <SeletorVisibilidade valor={visibilidade} onChange={setVisibilidade} ehNarrador={!!ctx?.ehNarrador} />}
        </div>
      )}
    </div>
  );
}

/* ================================================================== */
/*  LINHA F — peças da pele F (seletores, vitrine do Console)          */
/*                                                                     */
/*  Mesmas regras e hooks (`useTest`, `useRolador`) e mesmas peças de  */
/*  resultado (`DadosRolados`, `FaixaResultado`) da pele clássica —    */
/*  muda só o desenho. Estilo em `_tema/janela-dados.css`, escopado em */
/*  `.rv-fp--f`, porque é ali que `janelas-f.css` dá as peças `jf-`.   */
/* ================================================================== */

/** Acento da janela Rolar Dados (`ESPINHA.dados`) — o PolyDie quer hex, não `var()`. */
const ACENTO_F = "#00d4ff";

type OpcaoLista = {
  id: string; rotulo: string; valor?: string; lado?: "pj" | "pn"; frente?: ReactNode;
  /** Antes do valor, à direita do nome (os dados de cada personagem). */
  extra?: ReactNode;
};

/**
 * Seletor em "token" (sublinhado tracejado) com LISTA PRÓPRIA — não o
 * `<select>` do navegador. A lista mora dentro da vitrine (posição
 * absoluta) e acompanha a janela quando ela arrasta ou rola.
 * Abre pra cima quando
 * pedido e couber no corpo da janela; senão abre pra baixo.
 * Fecha com clique fora, Esc ou escolha; ↑/↓ andam pela lista.
 */
function SeletorToken({ titulo, valor, opcoes, onEscolher, desabilitado = false, preferirCima = false, direita = false, frente, depois, tag, classe, testId }: {
  titulo: string; valor: string; opcoes: OpcaoLista[]; onEscolher: (id: string) => void;
  desabilitado?: boolean; preferirCima?: boolean; direita?: boolean;
  /** Avatar (ou outro adorno) antes do nome, no gatilho. */
  frente?: ReactNode;
  /** Depois do nome, no gatilho. */
  depois?: ReactNode;
  /** Etiqueta mono no gatilho (pool do atributo, bônus da perícia). */
  tag?: string;
  classe?: string;
  testId?: string;
}) {
  const gatilho = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const [aberta, setAberta] = useState<null | { cima: boolean }>(null);
  const atual = opcoes.find((o) => o.id === valor) ?? opcoes[0];
  const fechar = useCallback((devolverFoco = false) => { setAberta(null); if (devolverFoco) gatilho.current?.focus(); }, []);
  const alternar = () => {
    if (aberta) { fechar(); return; }
    const r = gatilho.current?.getBoundingClientRect();
    const caixa = gatilho.current?.closest(".rup-scroll")?.getBoundingClientRect();
    const altura = Math.min(opcoes.length * 36 + 34, 220);
    const topo = caixa?.top ?? 0;
    const fundo = caixa?.bottom ?? (typeof window !== "undefined" ? window.innerHeight : 0);
    const cabeCima = !!r && r.top - topo >= altura + 8;
    const cabeBaixo = !r || fundo - r.bottom >= altura + 8;
    setAberta({ cima: preferirCima ? cabeCima || !cabeBaixo : !cabeBaixo && cabeCima });
  };
  useEffect(() => {
    if (!aberta) return;
    requestAnimationFrame(() => lista.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus({ preventScroll: true }));
    const fora = (e: PointerEvent) => {
      const alvo = e.target as Node;
      if (!lista.current?.contains(alvo) && !gatilho.current?.contains(alvo)) fechar();
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fechar(true); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const itens = Array.from(lista.current?.querySelectorAll<HTMLButtonElement>("button") ?? []);
      const i = itens.indexOf(document.activeElement as HTMLButtonElement);
      itens[e.key === "ArrowDown" ? Math.min(itens.length - 1, i + 1) : Math.max(0, i - 1)]?.focus();
    };
    window.addEventListener("pointerdown", fora);
    window.addEventListener("keydown", tecla, true);
    return () => { window.removeEventListener("pointerdown", fora); window.removeEventListener("keydown", tecla, true); };
  }, [aberta, fechar]);
  // Rolagem começou com a lista aberta: fecha, o gatilho ficou desabilitado.
  useEffect(() => { if (desabilitado) setAberta(null); }, [desabilitado]);
  if (!atual) return null;
  return (
    <span className="rv-rf-sel">
      <button
        ref={gatilho}
        type="button"
        className={`rv-rf-token${classe ? ` ${classe}` : ""}`}
        aria-haspopup="listbox"
        aria-expanded={aberta !== null}
        disabled={desabilitado}
        onClick={alternar}
        data-testid={testId}
      >
        <span className="rv-sr-only">{titulo}: </span>
        {frente}
        <span className="rv-rf-token-nome">{atual.rotulo}</span>
        {depois}
        {tag && <span className="rv-rf-tag">{tag}</span>}
        <Chevron width={14} height={14} strokeWidth={2} />
      </button>
      {aberta && (
        <div ref={lista} role="listbox" aria-label={titulo}
          className={`rv-rf-pop${aberta.cima ? " is-cima" : ""}${direita ? " is-direita" : ""}`}>
          <span className="rv-rf-pop-rot" aria-hidden="true">{titulo}</span>
          {opcoes.map((o) => (
            <button key={o.id} type="button" role="option" aria-selected={o.id === atual.id}
              className="rv-rf-opt" data-lado={o.lado}
              onClick={() => { onEscolher(o.id); fechar(true); }}>
              {o.frente}
              <span className="rv-rf-opt-nome">{o.rotulo}</span>
              {o.extra}
              {o.valor && <span className="rv-rf-opt-v">{o.valor}</span>}
            </button>
          ))}
        </div>
      )}
    </span>
  );
}

/** Rosto redondo com anel na cor do lado — o `avatarUrl` real; sem ele (ou se falhar), a sigla. */
function AvatarIdentidade({ p, onFalha }: { p: Identidade; onFalha?: (p: Identidade) => void }) {
  const [falhou, setFalhou] = useState(false);
  useEffect(() => { setFalhou(false); }, [p.avatarUrl]);
  return (
    <span className="rv-rf-av" data-lado={p.tipo === "pn" ? "pn" : "pj"} aria-hidden="true">
      {p.avatarUrl && !falhou
        ? <img src={p.avatarUrl} alt="" onError={() => { setFalhou(true); onFalha?.(p); }} />
        : p.nome.slice(0, 3).toUpperCase()}
    </span>
  );
}

/** Modificador: − valor + — o valor continua digitável, como no `Stepper`. */
function AjusteMod({ valor, onChange }: { valor: number; onChange: (n: number) => void }) {
  const fmt = valor > 0 ? `+${valor}` : `${valor}`;
  const [editando, setEditando] = useState(false);
  const [rascunho, setRascunho] = useState(fmt);
  useEffect(() => { if (!editando) setRascunho(fmt); }, [editando, fmt]);
  return (
    <div className="jf-ajuste">
      <span className="jf-l">Mod.</span>
      <span className="jf-ajuste-ctl">
        <button type="button" aria-label="Diminuir modificador" onClick={() => onChange(valor - 1)}><Minus size={11} strokeWidth={2.8} /></button>
        <input
          className="jf-ajuste-v rv-rf-num" type="text" inputMode="numeric" aria-label="Modificador"
          value={editando ? rascunho : fmt}
          onFocus={(e) => { setEditando(true); setRascunho(fmt); e.currentTarget.select(); }}
          onChange={(e) => {
            const proximo = e.target.value.replace(/[^0-9+-]/g, "");
            if (!/^[+-]?\d*$/.test(proximo)) return;
            setRascunho(proximo);
            if (/^[+-]?\d+$/.test(proximo)) onChange(Number(proximo));
          }}
          onBlur={() => setEditando(false)}
          onKeyDown={(e) => { if (ehEnter(e)) e.currentTarget.blur(); }}
        />
        <button type="button" aria-label="Aumentar modificador" onClick={() => onChange(valor + 1)}><Plus size={11} strokeWidth={2.8} /></button>
      </span>
    </div>
  );
}

/**
 * CD: − valor + com vazio = "—" (sem CD). O "Remover CD" da caixa
 * antiga virou o próprio −: abaixo de 1 a CD some — e apagar o campo
 * também tira. Mesmos limites do `CampoCD` (1–99).
 */
function AjusteCD({ valor, onChange }: { valor: string; onChange: (v: string) => void }) {
  const vazia = valor.trim() === "";
  const atual = Number.parseInt(valor, 10);
  return (
    <div className="jf-ajuste">
      <span className="jf-l">CD</span>
      <span className="jf-ajuste-ctl">
        <button type="button" aria-label={!vazia && atual <= 1 ? "Remover CD" : "Diminuir CD"} disabled={vazia}
          onClick={() => onChange(!Number.isFinite(atual) || atual <= 1 ? "" : String(Math.min(99, atual - 1)))}>
          <Minus size={11} strokeWidth={2.8} />
        </button>
        <input
          className={`jf-ajuste-v rv-rf-num${vazia ? " is-vazio" : ""}`} type="text" inputMode="numeric" pattern="[0-9]*"
          placeholder="—" aria-label="Classe de dificuldade" value={valor}
          onChange={(e) => {
            const digitos = e.target.value.replace(/\D/g, "").slice(0, 2);
            onChange(digitos === "" ? "" : String(Math.min(99, Math.max(1, Number(digitos)))));
          }}
        />
        <button type="button" aria-label="Aumentar CD"
          onClick={() => onChange(String(Math.min(99, Math.max(1, (Number.isFinite(atual) ? atual : 0) + 1))))}>
          <Plus size={11} strokeWidth={2.8} />
        </button>
      </span>
    </div>
  );
}

const ICONE_VISIB: Record<TableLogVisibility, ReactNode> = {
  public: <Users size={15} strokeWidth={1.8} />,
  private: <Lock size={15} strokeWidth={1.8} />,
  gm: <Eye size={15} strokeWidth={1.8} />,
};

/** "Quem vê" em blocos — a visibilidade real; `gm` só aparece pro narrador (o servidor revalida). */
function QuemVe({ valor, onChange, ehNarrador }: { valor: TableLogVisibility; onChange: (v: TableLogVisibility) => void; ehNarrador: boolean }) {
  const opcoes = VISIBILIDADES.filter((o) => o.v !== "gm" || ehNarrador);
  return (
    <div className="jf-grupo">
      <span className="jf-rot">Quem vê</span>
      <div className="jf-tiles rv-rf-visib" role="group" aria-label="Quem vê esta rolagem" style={{ ["--jf-n" as string]: opcoes.length }}>
        {opcoes.map((o) => (
          <button key={o.v} type="button" className="jf-tile" aria-pressed={o.v === valor} title={o.dica} onClick={() => onChange(o.v)}>
            {ICONE_VISIB[o.v]}<span>{o.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function HeroTeste({ s, travado = false }: { s: EstadoTesteF; travado?: boolean }) {
  const { ficha, atributo } = s;
  if (!ficha) {
    return (
      <div className="rv-rf-semficha">
        <b>Sem personagem</b>
        <p>Selecione no mapa um token ligado a um personagem que você controla — o teste usa os atributos e perícias da ficha dele.</p>
      </div>
    );
  }
  const opcoesAtributo = ficha.atributos.map((a) => ({ id: a.id, rotulo: a.nome, valor: `+${a.valor}` }));
  const opcoesPericia: OpcaoLista[] = [
    { id: SEM_PERICIA, rotulo: "Sem perícia" },
    ...ficha.pericias.map((p) => ({ id: p.id, rotulo: p.nome, valor: `+${p.valor}` })),
  ];
  return (
    <>
      <div className="rv-rf-dados">
        <TestPool r={s.roll} count={s.quantidadeDados ?? 1} facesPadrao={s.faces} rolling={s.rolling} landed={s.landed} carga={s.carga} />
      </div>
      <div className="rv-rf-frase">
        <SeletorToken titulo="Atributo" valor={s.atributoId} opcoes={opcoesAtributo} onEscolher={s.setAtributoId}
          desabilitado={s.rolling || travado} preferirCima tag={atributo ? `+${atributo.valor}` : undefined} />
        <span className="rv-rf-mais" aria-hidden="true">+</span>
        <SeletorToken titulo="Perícia" valor={s.periciaId} opcoes={opcoesPericia} onEscolher={s.setPericiaId}
          desabilitado={s.rolling || travado} preferirCima direita tag={s.pericia ? `+${s.pericia.valor}` : undefined} />
      </div>
      {s.roll && !s.rolling && <div className="rup-reveal rv-rf-faixa"><FaixaResultado r={s.roll} testIdTotal="console-roll-total" /></div>}
    </>
  );
}

/** Estado do teste que a vitrine F desenha — o do rolador da mesa ou um adaptado (Console). */
export type EstadoTesteF = {
  ficha: FichaRolagem | null;
  atributoId: string; setAtributoId: (id: string) => void;
  periciaId: string; setPericiaId: (id: string) => void;
  atributo: { id: string; nome: string; valor: number } | null;
  pericia: { id: string; nome: string; valor: number } | null;
  mods: number; setMods: (n: number) => void;
  cdInput: string; setCdInput: (v: string) => void;
  roll: Roll | null; doRoll: (forca: number) => void | Promise<void>;
  rolling: boolean; landed: boolean; carga: number; setCarga: (n: number) => void;
  erro: string | null; podeRolar: boolean;
  /** Quantos dados o retrato mostra antes de rolar: 1 (o d10); o Colapso ainda mostra o pool de d8. */
  quantidadeDados?: number;
  /** Faces desses dados antes de rolar: 10; o Colapso, 8. */
  faces?: number;
};
export type RolagemF = Roll;

/**
 * Corpo "Atributo & Perícia" da janela Rolar Dados, para quem traz o
 * PRÓPRIO estado — o Console (perícia clicada, ataque do token, defesa,
 * colapso) rola pelas regras dele e usa esta mesma vitrine, em vez de
 * uma segunda janela com outro desenho.
 */
export function CorpoTesteF({ s, identidade, visibilidade, onVisibilidade, ehNarrador = false, rotulo, nota, extra, travado = false }: {
  s: EstadoTesteF;
  identidade?: Identidade | null;
  visibilidade?: TableLogVisibility;
  onVisibilidade?: (v: TableLogVisibility) => void;
  ehNarrador?: boolean;
  rotulo: string;
  nota?: ReactNode;
  /** Avisos entre a vitrine e os ajustes (defesa sem Reação…). */
  extra?: ReactNode;
  /** Atributo, perícia e CD vêm da regra (teste decisivo de colapso). */
  travado?: boolean;
}) {
  return (
    <div className="rv-rf">
      <div className="jf-hero rv-rf-hero">
        {identidade && (
          <SeletorToken titulo="Rolando como" valor={identidade.id} desabilitado classe="rv-rf-ident" onEscolher={() => {}}
            opcoes={[{ id: identidade.id, rotulo: identidade.nome, lado: identidade.tipo === "pn" ? "pn" : "pj", valor: identidade.tipo === "pn" ? "PN" : "PJ" }]}
            frente={<AvatarIdentidade p={identidade} />} />
        )}
        <HeroTeste s={s} travado={travado} />
      </div>
      {s.erro && <ErroRolagem texto={s.erro} />}
      {extra}
      <div className="jf-ajustes rv-rf-ajustes">
        <AjusteMod valor={s.mods} onChange={s.setMods} />
        {travado
          ? <div className="jf-ajuste"><span className="jf-l">CD</span><span className="jf-ajuste-ctl"><span className="jf-ajuste-v rv-rf-num">{s.cdInput || "—"}</span></span></div>
          : <AjusteCD valor={s.cdInput} onChange={s.setCdInput} />}
      </div>
      {visibilidade && onVisibilidade && <QuemVe valor={visibilidade} onChange={onVisibilidade} ehNarrador={ehNarrador} />}
      <RollButton variante="f" label={rotulo} disabled={s.rolling || !s.podeRolar} onRoll={s.doRoll} onChargeChange={s.setCarga} />
      {nota && <p className="jf-nota">{nota}</p>}
    </div>
  );
}

/* ================================================================== */
/*  PROPOSTA E — a janela "Rolar Dados" da mesa                         */
/*                                                                     */
/*  Porte de `/dev/rolagem-e`: quem rola no cabeçalho da janela; numa   */
/*  linha só, atributo + perícia + MOD = d10 + base e o alvo (CD ou VS); */
/*  embaixo, Rolar e "quem vê". Rolar não muda a janela: o resultado    */
/*  vai para o Chat. Estilo em `rolador-e.css`, escopado em            */
/*  `.rv-re-janela`.                                                    */
/* ================================================================== */

/** − valor + — o número continua digitável; ↑/↓ andam um passo. */
function Passo({ rotulo, valor, onChange, min, max, vazioPermitido = false, sinal = false, desabilitado = false, testId }: {
  rotulo: string;
  valor: string;
  onChange: (v: string) => void;
  min: number;
  max: number;
  /** CD vazia = sem CD. */
  vazioPermitido?: boolean;
  /** Mostra +N (modificador). */
  sinal?: boolean;
  desabilitado?: boolean;
  testId?: string;
}) {
  const n = Number.parseInt(valor, 10);
  const vazio = !Number.isFinite(n);
  const [rascunho, setRascunho] = useState<string | null>(null);
  const mostrado = rascunho ?? (vazio ? "" : sinal && n > 0 ? `+${n}` : sinal && n < 0 ? `−${Math.abs(n)}` : String(n));
  const definir = (v: number) => onChange(String(Math.min(max, Math.max(min, v))));
  return (
    <span className="rp-passo">
      <button type="button" className="rp-passo-b" aria-label={`Diminuir ${rotulo}`}
        disabled={desabilitado || (vazio ? true : !vazioPermitido && n <= min)}
        onClick={() => (vazioPermitido && n <= min ? onChange("") : definir(n - 1))}>−</button>
      <input className="rp-passo-v" type="text" inputMode="numeric" aria-label={rotulo} value={mostrado} placeholder="—"
        data-testid={testId} disabled={desabilitado}
        onFocus={(e) => { setRascunho(mostrado); e.currentTarget.select(); }}
        onChange={(e) => {
          const t = e.target.value.replace(/[^0-9+−-]/g, "").replace("−", "-").slice(0, 3);
          setRascunho(t);
          if (t === "" && vazioPermitido) onChange("");
          else if (/^[+-]?\d+$/.test(t)) definir(Number(t));
        }}
        onBlur={() => setRascunho(null)}
        onKeyDown={(e) => {
          if (ehEnter(e)) e.currentTarget.blur();
          if (e.key === "ArrowUp") { e.preventDefault(); setRascunho(null); definir((vazio ? min - 1 : n) + 1); }
          if (e.key === "ArrowDown" && !vazio) { e.preventDefault(); setRascunho(null); if (vazioPermitido && n <= min) onChange(""); else definir(n - 1); }
        }} />
      <button type="button" className="rp-passo-b" aria-label={`Aumentar ${rotulo}`} disabled={desabilitado || (!vazio && n >= max)}
        onClick={() => definir((vazio ? min - 1 : n) + 1)}>+</button>
    </span>
  );
}

/** Os dados que o personagem rola: o Normal e, se for magista, o de Sobrecarga. */
function DadosDoPersonagem({ magista }: { magista: boolean }) {
  return (
    <span className="re-opt-dados" aria-label={magista ? "Rola Dado Normal e Dado de Sobrecarga" : "Rola Dado Normal"}>
      <PolyDie sides={FACES_DO_TESTE} semValor active accent={ACENTO_F} soft="rgba(0,212,255,.12)" size={18} />
      {magista && <PolyDie sides={FACES_DO_TESTE} semValor active accent="#ff8a1f" soft="rgba(255,138,31,.14)" size={18} />}
    </span>
  );
}

const VISIB_E: { id: TableLogVisibility; rotulo: string; texto: string; Icone: typeof Users }[] = [
  { id: "public", rotulo: "Mesa", texto: "A mesa toda vê", Icone: Users },
  { id: "private", rotulo: "Privada", texto: "Só você vê", Icone: Lock },
  { id: "gm", rotulo: "Narrador", texto: "Você e o narrador veem", Icone: Eye },
];

/** À direita do Rolar: quem vê a rolagem. O clique passa para a próxima; "Narrador" só para quem narra (o servidor revalida). */
function QuemVeBotao({ valor, onChange, ehNarrador, desabilitado }: {
  valor: TableLogVisibility; onChange: (v: TableLogVisibility) => void; ehNarrador: boolean; desabilitado: boolean;
}) {
  const opcoes = VISIB_E.filter((o) => o.id !== "gm" || ehNarrador);
  const i = Math.max(0, opcoes.findIndex((o) => o.id === valor));
  const atual = opcoes[i];
  const prox = opcoes[(i + 1) % opcoes.length];
  const dica = useDicaPortal(`${atual.rotulo} · ${atual.texto}`, { lado: "direita" });
  const { Icone } = atual;
  return (
    <>
      <button type="button" className="re-visib re-visib-rolar" data-visib={atual.id} disabled={desabilitado} {...dica.alvo}
        aria-label={`Quem vê: ${atual.rotulo}. Trocar para ${prox.rotulo}`} data-testid="rolador-visibilidade"
        onClick={() => onChange(prox.id)}>
        <Icone size={16} strokeWidth={1.9} />
      </button>
      {dica.dica}
    </>
  );
}

/** Atributo + Perícia + MOD = d10 + base, e o alvo (CD ou VS) — a linha do teste. */
function ComposicaoTeste({ s }: { s: ReturnType<typeof useTest> }) {
  const { ficha, atributo, pericia, rolling } = s;
  if (!ficha) {
    return (
      <div className="rv-rf-semficha">
        <b>Sem personagem</b>
        <p>Você não tem personagem nesta mesa.</p>
      </div>
    );
  }
  const contestado = s.alvoTipo === "contestado";
  const base = (atributo?.valor ?? 0) + (pericia?.valor ?? 0) + s.mods;
  const alternarAlvo = () => s.setAlvoTipo(contestado ? "cd" : "contestado");
  return (
    <div className="re-vitrine">
      <div className="re-linha-teste">
        <div className="rv-rf-frase re-frase">
          <SeletorToken titulo="Atributo" valor={s.atributoId} desabilitado={rolling} preferirCima
            opcoes={ficha.atributos.map((a) => ({ id: a.id, rotulo: a.nome, valor: `+${a.valor}` }))}
            onEscolher={s.setAtributoId} tag={atributo ? `+${atributo.valor}` : undefined} testId="rolador-atributo" />
          <span className="rv-rf-mais" aria-hidden="true">+</span>
          <SeletorToken titulo="Perícia" valor={s.periciaId} desabilitado={rolling} preferirCima direita
            opcoes={[{ id: SEM_PERICIA, rotulo: "Sem perícia" }, ...ficha.pericias.map((p) => ({ id: p.id, rotulo: p.nome, valor: `+${p.valor}` }))]}
            onEscolher={s.setPericiaId} tag={pericia ? `+${pericia.valor}` : undefined} testId="rolador-pericia" />
          <span className="rv-rf-mais" aria-hidden="true">+</span>
          <span className="re-termo">
            <span className="re-termo-rot">Mod</span>
            <Passo rotulo="Modificador" min={-9} max={9} sinal valor={String(s.mods)} desabilitado={rolling}
              onChange={(v) => s.setMods(Number(v) || 0)} testId="rolador-mod" />
          </span>
        </div>

        <div className="re-formula" aria-label={`d10 mais ${base}: de ${base + 1} a ${base + 10}`} data-testid="rolador-formula">
          <span className="rv-rf-mais re-igual" aria-hidden="true">=</span>
          <span className="re-formula-d">d10</span>
          <span className="re-formula-op">{base >= 0 ? "+" : "−"}</span>
          <span className="re-formula-n">{Math.abs(base)}</span>
          <span className="re-formula-faixa">{base + 1}–{base + 10}</span>
        </div>

        <span className="re-termo re-alvo">
          <button type="button" className="re-alvo-tipo" onClick={alternarAlvo} disabled={rolling} data-testid="rolador-alvo-tipo"
            title={contestado ? "Contra o total do oponente. Clique para usar CD" : "Contra uma CD. Clique para teste contestado"}
            aria-label={contestado ? "Contra o oponente (VS). Trocar para CD" : "Contra CD. Trocar para teste contestado"}>
            {contestado ? "VS" : "CD"}
          </button>
          {contestado
            ? <Passo rotulo="Total do oponente" min={1} max={99} valor={s.oponenteInput} onChange={s.setOponenteInput}
                desabilitado={rolling} testId="rolador-alvo" />
            : <Passo rotulo="Classe de dificuldade" min={1} max={99} vazioPermitido valor={s.cdInput} onChange={s.setCdInput}
                desabilitado={rolling} testId="rolador-alvo" />}
        </span>
      </div>
    </div>
  );
}

/**
 * Estado da janela "Rolar Dados" da mesa. Mora no `PainelDados`, que
 * passa a mesma instância para o cabeçalho (quem rola) e para o corpo.
 * A rolagem livre não mora aqui: é a Bandeja de Dados do Chat.
 */
export function useRoladorF(campaignId: string | null, personagemSugerido: PersonagemSugerido | null) {
  const r = useRolador(campaignId, personagemSugerido);
  return { ...r, campaignId, rolando: r.s.rolling };
}
export type EstadoRoladorF = ReturnType<typeof useRoladorF>;

/** No cabeçalho da janela, à esquerda do fechar: quem rola. */
export function CabecalhoRoladorF({ r }: { r: EstadoRoladorF }) {
  const { identidades, characterId, setEscolhido, renovarAvatarComFalha, campaignId, rolando } = r;
  const identAtual = identidades.find((p) => p.id === characterId) ?? identidades[0];
  // Sem ninguém pra rolar, o espaço fica: é ele que empurra o fechar pra direita.
  // A conta sem personagem (id vazio) não é uma identidade a escolher.
  if (!campaignId || !identAtual || identAtual.id === "") return <span className="re-cab-janela" aria-hidden="true" />;
  return (
    <span className="re-cab-janela">
      <SeletorToken titulo="Rolando como" valor={identAtual.id} desabilitado={rolando} classe="rv-rf-ident" direita preferirCima
        testId="rolador-identidade" frente={<AvatarIdentidade p={identAtual} onFalha={renovarAvatarComFalha} />}
        depois={<DadosDoPersonagem magista={identAtual.magista} />}
        opcoes={identidades.map((p) => ({
          id: p.id, rotulo: p.nome, lado: p.tipo === "pn" ? "pn" as const : "pj" as const, valor: p.tipo === "pn" ? "PN" : "PJ",
          extra: <DadosDoPersonagem magista={p.magista} />,
          frente: <AvatarIdentidade p={p} onFalha={renovarAvatarComFalha} />,
        }))}
        onEscolher={setEscolhido} />
    </span>
  );
}

/** Corpo da janela: a linha do teste e, embaixo, Rolar + quem vê. */
export function CorpoRoladorF({ r }: { r: EstadoRoladorF }) {
  const { s, ctx, erro, visibilidade, setVisibilidade, campaignId, rolando } = r;
  return (
    <div className="jf-corpo re-corpo">
      <ComposicaoTeste s={s} />
      {erro && <ErroRolagem texto={erro} />}
      {s.erro && <ErroRolagem texto={s.erro} />}
      <div className="re-acoes">
        <RollButton variante="f" label={s.rolling ? "Rolando…" : "Rolar"} disabled={s.rolling || !s.podeRolar}
          onRoll={s.doRoll} onChargeChange={s.setCarga} />
        {campaignId && <QuemVeBotao valor={visibilidade} onChange={setVisibilidade} ehNarrador={!!ctx?.ehNarrador} desabilitado={rolando} />}
      </div>
    </div>
  );
}
