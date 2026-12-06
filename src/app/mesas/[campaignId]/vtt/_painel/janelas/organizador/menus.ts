/**
 * Os cinco menus do Organizador (PRD, 1.3) e o vocabulário de cada um.
 * Textos de lista vazia vêm da prancheta E7-1.
 */
import type { MenuOrganizador, PaginaResumo } from "../../../../../../../lib/campaign/narrativeActions";

export interface MenuDef {
  id: MenuOrganizador;
  nome: string;
  /** "Lugar", "Anotação"… para o rótulo da página. */
  singular: string;
  /** "Novo lugar", "Nova anotação"… */
  novo: string;
  /** Página dentro de página (só Lugares e Anotações). */
  arvore: boolean;
  /** O botão + do cabeçalho da lista. Sessões nascem sozinhas. */
  criar: boolean;
  vazioT: string;
  vazioX: string;
  /** "Lugares aqui dentro" / "Páginas aqui dentro". */
  dentro: string;
  novoDentro: string;
}

export const MENUS: MenuDef[] = [
  { id: "sessao", nome: "Sessões", singular: "Sessão", novo: "Registrar sessão à mão", arvore: false, criar: true,
    vazioT: "Nenhuma sessão ainda", vazioX: "A primeira aparece aqui sozinha quando você abrir a mesa online.", dentro: "", novoDentro: "" },
  { id: "npc", nome: "PN/PJs", singular: "Personagem", novo: "Novo PN", arvore: false, criar: true,
    vazioT: "Nenhum personagem", vazioX: "Cada PJ que entrar na campanha ganha a página dele aqui, sozinho. PNs você cria.", dentro: "", novoDentro: "" },
  { id: "handout", nome: "Handouts", singular: "Handout", novo: "Novo handout", arvore: false, criar: true,
    vazioT: "Nenhum handout", vazioX: "Cartas, logs e fotos que os personagens vão encontrar.", dentro: "", novoDentro: "" },
  { id: "lugar", nome: "Lugares", singular: "Lugar", novo: "Novo lugar", arvore: true, criar: true,
    vazioT: "Nenhum lugar", vazioX: "Cidades, distritos, prédios. Arraste um para dentro do outro.", dentro: "Lugares aqui dentro", novoDentro: "Novo lugar aqui dentro" },
  { id: "anotacao", nome: "Anotações", singular: "Anotação", novo: "Nova anotação", arvore: true, criar: true,
    vazioT: "Nenhuma anotação", vazioX: "Preparo, facções, linha do tempo, ideias soltas. Comece pela primeira sessão.", dentro: "Páginas aqui dentro", novoDentro: "Nova página aqui dentro" },
];

export const menuDe = (id: MenuOrganizador) => MENUS.find((m) => m.id === id)!;

/**
 * Número de cada sessão: a ordem de acontecimento entre as que estão
 * fora da lixeira (Parte 1, 2.5). Excluir uma renumera as seguintes.
 */
export function numerarSessoes(paginas: PaginaResumo[]): Map<string, number> {
  // "Não conta" fica fora da contagem e não empurra as outras (PRD 2.5).
  const sessoes = paginas.filter((p) => p.tipo === "sessao" && !p.nao_conta)
    .sort((a, b) => (a.acontecida_em ?? a.criado_em).localeCompare(b.acontecida_em ?? b.criado_em));
  return new Map(sessoes.map((s, i) => [s.id, i + 1]));
}

export function tituloDe(p: Pick<PaginaResumo, "id" | "tipo" | "titulo">, numeros?: Map<string, number>): string {
  const t = p.titulo?.trim();
  if (p.tipo === "sessao") {
    const n = numeros?.get(p.id);
    if (!n) return t || "Sessão";
    return t ? `Sessão ${n} · ${t}` : `Sessão ${n}`;
  }
  return t || "Sem título";
}

const DIA = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
const MES = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });

/** "agora", "há 5 min", "há 2 h" no mesmo dia; "ontem", "há 3 dias" até uma semana; depois "28/11". */
export function quando(iso: string): string {
  const d = new Date(iso);
  const hoje = new Date();
  const min = Math.floor((hoje.getTime() - d.getTime()) / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  if (min < 12 * 60 && d.getDate() === hoje.getDate()) return `há ${Math.floor(min / 60)} h`;
  const zero = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dias = Math.round((zero(hoje) - zero(d)) / 86400000);
  if (dias <= 0) return "hoje";
  if (dias === 1) return "ontem";
  if (dias < 7) return `há ${dias} dias`;
  return DIA.format(d);
}

export const diaMes = (iso: string) => DIA.format(new Date(iso));
export const mesAno = (iso: string) => {
  const s = MES.format(new Date(iso)).replace(" de ", " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
};
