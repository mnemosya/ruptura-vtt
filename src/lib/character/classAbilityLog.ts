import { availableClassActions, classResource, progression, readClassPlay, type ClassCommand } from "./classManagement";
import type { Character } from "./types";

const USOS_INDEPENDENTES = new Set([
  "orientar", "ritmo", "sincronizar", "retomar", "resposta", "urgencia", "reanimar",
  "prep_equipamento", "prep_reposicionamento", "evasao", "comandar", "cacada", "perfil", "caso",
  "movimento", "postura", "marcar", "mobilizar", "mobilizar_grupo", "intermediar", "estoque", "mercado",
  "rumores", "ajuda", "rota", "fuga", "reconhecer", "abrir", "posicao", "fantasma",
  "reparar", "rapida", "alternar", "migrar", "sobreajuste", "calibracao", "vermelha",
  "furia", "limite", "caminho", "centro", "guarda", "abrigo", "ninguem",
]);

// Ids que existem em mais de uma subclasse podem ter naturezas distintas.
const USOS_LIGADOS_A_JOGADA = new Set(["acrobata:posicao"]);

export type CuraHabilidadeId = "aterramento" | "socorros";

export function ehCuraHabilidade(id: string | undefined): id is CuraHabilidadeId {
  return id === "aterramento" || id === "socorros";
}

interface UsoHabilidade {
  nome: string;
  alvoId?: string;
  alvo?: string;
  detalhe?: string;
  resultado?: { valor: number; rotulo: string; antes?: number; depois?: number };
}

function usoIndependente(comando: ClassCommand, antes: Character, depois: Character): UsoHabilidade | null {
  switch (comando.type) {
    case "use": {
      const subclasse = progression(antes)?.subclasse_id;
      if (!USOS_INDEPENDENTES.has(comando.id) || USOS_LIGADOS_A_JOGADA.has(`${subclasse}:${comando.id}`)) return null;
      const acao = availableClassActions(antes).find((a) => a.id === comando.id);
      return acao ? { nome: acao.name, alvoId: comando.target } : null;
    }
    case "swapFocus":
      return { nome: "Trocar Foco", alvoId: comando.in };
    case "companion": {
      if (comando.operation !== "command" && comando.operation !== "action") return null;
      const companheiro = readClassPlay(depois).companion;
      return {
        nome: comando.operation === "command" ? "Comandar Companheiro" : comando.name,
        alvo: companheiro?.name,
      };
    }
    case "brecha":
      if (comando.op === "receber" && comando.fonte === "procurar") return { nome: "Procurar Brecha" };
      if (comando.op === "fantasma") return { nome: "Caminho Fantasma" };
      return null;
    case "negociacao":
      return comando.op === "concluir"
        ? { nome: "Intermediar Negociação", detalhe: {
            falha: "Falha", limitado: "Sucesso limitado", padrao: "Sucesso padrão", critico: "Sucesso crítico",
          }[comando.resultado] }
        : null;
    case "tecnico": {
      const acao = comando.acao;
      if (acao.op === "instalar" || acao.op === "recolher" || acao.op === "reparar" || acao.op === "registro") {
        return { nome: comando.passo, alvo: "alvo" in acao ? acao.alvo : undefined };
      }
      if (acao.op === "funcao" && acao.funcao) return { nome: comando.passo };
      return null;
    }
    case "vanguarda": {
      const acao = comando.acao;
      if (acao.op === "gastar" && acao.uso === "avancar") {
        return { nome: "Avançar com Ímpeto", resultado: { valor: acao.n * 2, rotulo: "m de deslocamento" } };
      }
      if ((acao.op === "furia" && acao.via !== "sair") || acao.op === "irrefreavel" || acao.op === "limite" ||
          acao.op === "abrirCaminho" || acao.op === "guarda" || acao.op === "abrigo" ||
          ((acao.op === "centro" || acao.op === "ninguem") && acao.valor)) return { nome: comando.passo };
      return null;
    }
    default:
      return null;
  }
}

/** Descreve um comando já aceito na ficha, usando o que mudou de fato. */
export function montarRegistroHabilidade(
  comando: ClassCommand,
  antes: Character,
  depois: Character,
  nomeDoAlvo: (id: string) => string | undefined,
) {
  const uso = usoIndependente(comando, antes, depois);
  if (!uso) return null;
  const recurso = classResource(antes).name;
  const recursoAntes = readClassPlay(antes).resource;
  const recursoDepois = readClassPlay(depois).resource;
  const delta = recursoDepois - recursoAntes;
  return {
    characterNome: depois.nome,
    nome: uso.nome,
    alvo: uso.alvoId ? nomeDoAlvo(uso.alvoId) : uso.alvo,
    detalhe: uso.detalhe,
    resultado: uso.resultado ?? (delta > 0 ? { valor: delta, rotulo: recurso, antes: recursoAntes, depois: recursoDepois } : undefined),
    custoPa: Math.max(0, (depois.estado_jogo?.pa_gastos ?? 0) - (antes.estado_jogo?.pa_gastos ?? 0)),
    custoClasse: delta < 0 ? `−${-delta} ${recurso}` : undefined,
  };
}

/**
 * Um registro por Dado de Manobra rolado num comando já aceito (a Manobra
 * Composta rola dois). Restaurar ou desfazer não rola nada, então não registra.
 */
export function montarRegistrosManobra(
  comando: ClassCommand,
  antes: Character,
  depois: Character,
  nomeDoAlvo: (id: string) => string | undefined,
) {
  const rolados: { nome: string; valor: number; texto: string; alvo?: string; gratis?: boolean }[] = [];
  if (comando.type === "gastarManobra") rolados.push(...comando.itens);
  else if (comando.type === "comprometer") {
    rolados.push({ nome: "Comprometer", valor: comando.valor, texto: `+${comando.valor} de dano · região comprometida`, alvo: nomeDoAlvo(comando.alvo) });
  } else if (comando.type === "impulsoGratis") {
    rolados.push({ nome: "Impulso Contínuo", valor: comando.valor, texto: `−1 PA na ação ofensiva · +${comando.valor} m no Manobrar`, gratis: true });
  } else if (comando.type === "toggleDie" && comando.valor !== undefined &&
      (readClassPlay(depois).spentDice ?? []).includes(comando.index)) {
    rolados.push({ nome: "Dado de Manobra", valor: comando.valor, texto: "" });
  }
  const faces = classResource(antes).die ?? 4;
  return rolados.map((x) => ({
    characterNome: depois.nome,
    nome: x.nome,
    alvo: x.alvo,
    resultado: { valor: x.valor, rotulo: x.texto || `Resultado no d${faces}` },
    dado: x.valor,
    faces,
    custoPa: 0,
    custoClasse: x.gratis ? undefined : "−1 Dado de Manobra",
  }));
}
