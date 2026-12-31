/**
 * Balística e Precisão (Perícias) → Pontaria e Finesse, no conteúdo.
 *
 * Nunca troca a palavra solta: só o que está em campo de Perícia ou num texto
 * que fala da Perícia. A propriedade de arma Precisão, os Fuzis de Precisão, a
 * munição e os nomes próprios passam direto.
 */
type Obj = Record<string, unknown>;
const obj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

const PONTARIA = {
  id: "pontaria", nome: "Pontaria", slug: "pontaria", atributos: ["corpo", "mente"],
  tags: ["arma_de_fogo", "arma_energetica", "arremesso", "combate", "distancia", "mira", "ofensiva", "pericia"],
  descricao_curta: "Atacar à distância, arremessar objetos e analisar armamentos, munições e trajetórias.",
  descricao_longa: "Pontaria representa o domínio de armas à distância e a capacidade de atingir alvos com precisão. A perícia envolve postura, controle de recuo, cálculo de trajetórias e conhecimento sobre armas e munições.\nEm jogo, Pontaria é usada para realizar ataques à distância com armas de fogo, de energia, de disparo ou de arremesso. Também permite arremessar objetos, identificar calibres e modificações em armamentos ou reconstruir disparos a partir de projéteis, impactos e trajetórias.",
};
const FINESSE = {
  id: "finesse", nome: "Finesse", slug: "finesse", atributos: ["corpo"],
  tags: ["coordenacao", "furto", "mecanismos", "pericia", "sutileza"],
  descricao_curta: "Furtar, manipular objetos discretamente, abrir fechaduras e desarmar mecanismos de segurança.",
  descricao_longa: "Finesse representa a habilidade de manipular objetos com precisão e sutileza. A perícia envolve coordenação motora fina, agilidade das mãos e controle minucioso dos movimentos.\nEm jogo, Finesse permite furtar, ocultar, plantar ou substituir objetos discretamente, realizar truques de prestidigitação, manipular mecanismos delicados, desarmar armadilhas mecânicas e utilizar um Kit de Lockpicking para abrir fechaduras. Também é usada para executar manobras de precisão ao conduzir um veículo.",
};

/** Onde a Precisão antiga era trabalho de mãos. No resto, era atacar à distância. */
const DE_MAOS = new Set([
  "mecanica", "infiltrador", "sorrateiro", "maos_leves", "posicao_falsa", "material_modelar_objetos",
  "maquinas_autonomas_acaro", "maquinas_autonomas_mula", "maquinas_autonomas_operario", "ferramentas_e_utilidades_kit_de_lock_picking",
]);
/** Listas que dizem com que Perícia se faz algo: as duas antigas viram uma só. */
const DE_ATAQUE = new Set(["alvo_tags"]);

function lista(itens: string[], chave: string, dono: string, donoDaLista: string): string[] {
  const bal = itens.includes("balistica"), pre = itens.includes("precisao");
  if (!bal && !(pre && ["pericias", "pericias_valor_3", "alvo_tags"].includes(chave))) return itens;
  const resto = itens.filter((x) => x !== "balistica" && x !== "precisao");
  const ataque = DE_ATAQUE.has(chave) || (chave === "pericias" && donoDaLista !== "enums");
  // Pontaria no lugar das duas onde o livro 1.5 recomenda só ela (Caçador e Combatente).
  const novas = bal && pre && !ataque && chave !== "pericias_valor_3" ? ["finesse", "pontaria"] : [DE_MAOS.has(dono) ? "finesse" : "pontaria"];
  if (chave === "pericias_primarias") return [...resto, ...novas].sort();
  for (const n of novas) {
    if (resto.includes(n)) continue;
    const i = resto.findIndex((x) => x > n);
    resto.splice(i < 0 ? resto.length : i, 0, n);
  }
  return resto;
}

function texto(t: string, dono: string): string {
  const dela = DE_MAOS.has(dono) ? "Finesse" : "Pontaria";
  return t
    .replace("| Arremesso e disparo | **`Precisão`** | **`Bloquear`** ou **`Esquivar`**. |\n| Arma de fogo | **`Balística`** | **`Bloquear`** ou **`Esquivar`**. |", "| À distância | **`Pontaria`** | **`Bloquear`** ou **`Esquivar`**. |")
    .replace("Arremesso e disparo usam Precisão; armas de fogo, Balística.", "Todo ataque à distância usa Pontaria.")
    .replace("**`Precisão`** para armas arremessáveis e de disparo, ou **`Balística`** para armas de fogo", "**`Pontaria`**")
    .replace(/(\*\*)?`Precisão`(\*\*)? (ou|e) (\*\*)?`Balística`(\*\*)?, conforme a arma,/g, "$1`Pontaria`$2,")
    .replace(/(\*\*)?`Precisão`(\*\*)? (ou|e) (\*\*)?`Balística`(\*\*)?/g, "$1`Pontaria`$2")
    .replace(/Balística ou Precisão|Precisão ou Balística|Precisao e Balistica/g, "Pontaria")
    .replace(/fechaduras mecânicas com Precisão/g, "fechaduras mecânicas com Finesse")
    .replace(/para encaixes finos, use Precisão/g, "para encaixes finos, use Finesse")
    .replace(/`Precisão( \d+)?`/g, `\`${dela}$1\``)
    .replace(/`Balística( \d+)?`/g, "`Pontaria$1`")
    .replace(/\bPrecisão (\d+)(?!\d)/g, `${dela} $1`)
    .replace(/Balística (\d+)(?!\d)/g, "Pontaria $1")
    .replace(/pericia_balistica/g, "pericia_pontaria");
}

function trocar(v: unknown, chave: string, dono: string, donoDaLista: string): unknown {
  if (typeof v === "string") {
    if ((chave === "pericia" || chave === "pericia_teste") && (v === "balistica" || v === "precisao")) return v === "precisao" && DE_MAOS.has(dono) ? "finesse" : "pontaria";
    return texto(v, dono);
  }
  if (Array.isArray(v)) {
    if (v.length && v.every((x) => typeof x === "string") && (v.includes("balistica") || v.includes("precisao"))) return lista(v as string[], chave, dono, donoDaLista);
    // A lista de Perícias do livro: saem as duas fichas antigas, entram as novas, em ordem.
    if (chave === "pericias" && v.some((x) => obj(x) && x.id === "balistica")) {
      const base = (id: string) => v.find((x) => obj(x) && x.id === id) as Obj;
      const novas = [{ ...base("precisao"), ...FINESSE }, { ...base("balistica"), ...PONTARIA }] as Obj[];
      return [...(v as Obj[]).filter((x) => x.id !== "balistica" && x.id !== "precisao"), ...novas].sort((a, b) => (String(a.id) < String(b.id) ? -1 : 1));
    }
    return v.map((x) => trocar(x, chave, dono, donoDaLista));
  }
  if (!obj(v)) return v;
  const meu = typeof v.slug === "string" ? v.slug : typeof v.id === "string" ? v.id : dono;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, trocar(x, k, DE_MAOS.has(dono) ? dono : meu, chave)]));
}

export const trocarPericiasNoConteudo = <T,>(payload: T): T => trocar(payload, "", "", "") as T;
