/**
 * Leitura da API oficial do Notion (só leitura), sem SDK: `fetch` puro.
 *
 * Respeita o limite da API (≈3 requisições/s) com um intervalo mínimo
 * entre chamadas e tenta de novo em 429/5xx com espera crescente.
 * Ver docs/product/PLANO_COMPENDIO_NOTION.md §5 (Fase 1) e §6.
 */

import { semHifens, type BlocoNotion, type LinhaBancoNotion } from "./converter";
import { COMPENDIO_V12, type ConfiguracaoCompendio } from "./configuracao";
import { criarTransporteNotion } from "./notionTransport";

/** ID da página "RUPTURA (1.2)" no Notion. */
export const PAGINA_RAIZ_RUPTURA_V12 = COMPENDIO_V12.raiz;

export interface ClienteNotion {
  configuracao: ConfiguracaoCompendio;
  pagina(id: string): Promise<{ id: string; titulo: string; editadoEm: string }>;
  /** Todos os blocos da página, com os filhos carregados recursivamente. */
  blocos(id: string): Promise<BlocoNotion[]>;
  /** Quantas requisições foram feitas (para o relatório). */
  requisicoes(): number;
  /** Relê somente a composição e a ordem de uma das galerias configuradas. */
  registrosGaleria?(id: string): Promise<string[]>;
  /** Recupera uma URL de arquivo renovada para um bloco conhecido. */
  imagem?(id: string): Promise<string | undefined>;
}

interface PaginaNotion {
  id: string;
  last_edited_time: string;
  archived?: boolean;
  in_trash?: boolean;
  icon?: IconeNotion | null;
  properties: Record<string, { type: string; title?: { plain_text: string }[]; rich_text?: { plain_text: string }[]; select?: { name: string } | null }>;
}

type IconeNotion = { type: string; emoji?: string; external?: { url: string }; file?: { url: string }; custom_emoji?: { url: string } };

/** Emoji como caractere; ícone de arquivo/externo/emoji personalizado como URL. Ícones nativos do Notion não têm URL na API. */
export function iconeDe(icone: IconeNotion | null | undefined): string | null {
  if (!icone) return null;
  if (icone.type === "emoji") return icone.emoji ?? null;
  return icone.custom_emoji?.url ?? icone.external?.url ?? icone.file?.url ?? null;
}

export interface OpcoesClienteNotion {
  configuracao?: ConfiguracaoCompendio;
  /**
   * Filhos já conhecidos de um bloco (ex.: guardados da última sincronização). Quando devolve uma
   * lista, os filhos do bloco não são lidos do Notion. Ver scripts/notion/cacheBlocos.ts (--rapido).
   */
  reaproveitar?: (bloco: BlocoNotion) => BlocoNotion[] | undefined;
}

export function criarClienteNotion(token?: string, opcoes: OpcoesClienteNotion = {}): ClienteNotion {
  const configuracao = opcoes.configuracao ?? COMPENDIO_V12;
  const credencial = token ?? (configuracao.versao === "1.2" ? process.env.NOTION_TOKEN : undefined);
  if (!credencial) throw new Error("Credencial de leitura do Notion ausente.");
  const { chamar, listar, requisicoes } = criarTransporteNotion(credencial, configuracao.apiNotion);

  async function filhosDe(id: string, pagina = semHifens(id), ancestrais: string[] = []): Promise<BlocoNotion[]> {
    const blocoId = semHifens(id);
    if (ancestrais.includes(blocoId)) throw new Error(`Ciclo de blocos em ${blocoId}.`);
    const caminho = [...ancestrais, blocoId];
    const todos = await listar<BlocoNotion>(`/blocks/${id}/children`);
    // Subpáginas não são abertas aqui: cada capítulo é lido por conta própria.
    // Banco embutido (galeria): só as linhas; o conteúdo de cada uma é lido pelo sincronizador.
    for (const b of todos) {
      if (b.type === "child_database") {
        if (configuracao.versao === "1.5") {
          const galeria = configuracao.galerias.find((g) => g.bloco === semHifens(b.id) && g.capitulo === pagina);
          if (!galeria) throw new Error(`Galeria sem fonte revisada autorizada: ${b.id} na página ${pagina}.`);
          b.linhas = await linhasDoBanco(`/data_sources/${galeria.fonte}/query`);
          b.fonteLinhas = galeria.fonte;
        } else {
          b.linhas = await linhasDoBanco(`/databases/${b.id}/query`);
          b.linhas.sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"));
        }
      } else if (b.has_children && b.type !== "child_page") {
        const guardados = configuracao.versao === "1.2" ? opcoes.reaproveitar?.(b) : undefined;
        b.filhos = guardados ?? await filhosDe(b.id, pagina, caminho);
      }
    }
    return todos;
  }

  async function linhasDoBanco(endpoint: string): Promise<LinhaBancoNotion[]> {
    const linhas: LinhaBancoNotion[] = [];
    for (const p of await listar<PaginaNotion>(endpoint, {})) {
      if (p.archived || p.in_trash) continue;
      const textos: Record<string, string> = {};
      const selecoes: Record<string, string> = {};
      let titulo = "";
      for (const [nome, v] of Object.entries(p.properties)) {
        if (v.type === "title") titulo = (v.title ?? []).map((t) => t.plain_text).join("").trim();
        else if (v.type === "rich_text") textos[nome] = (v.rich_text ?? []).map((t) => t.plain_text).join("").trim();
        else if (v.type === "select" && v.select?.name) selecoes[nome] = v.select.name;
      }
      linhas.push({ id: p.id, titulo, textos, selecoes, icone: iconeDe(p.icon), editadoEm: p.last_edited_time });
    }
    return linhas;
  }

  return {
    configuracao,
    async pagina(id) {
      const p = await chamar<PaginaNotion>(`/pages/${id}`);
      if (configuracao.versao === "1.5" && (p.archived || p.in_trash)) throw new Error(`Página arquivada: ${id}.`);
      const prop = Object.values(p.properties).find((v) => v.type === "title");
      return { id: p.id, titulo: (prop?.title ?? []).map((t) => t.plain_text).join(""), editadoEm: p.last_edited_time };
    },
    blocos: filhosDe,
    async registrosGaleria(id) {
      const galeria = configuracao.versao === "1.5" && configuracao.galerias.find(g => g.bloco === id);
      if (!galeria) throw new Error("Galeria fora da configuração.");
      const linhas = await linhasDoBanco(`/data_sources/${galeria.fonte}/query`);
      return linhas.map(linha => semHifens(linha.id));
    },
    async imagem(id) {
      const b = await chamar<BlocoNotion>(`/blocks/${id}`);
      const imagem = b.type === "image" ? b.image as { file?: { url?: string } } : undefined;
      return imagem?.file?.url;
    },
    requisicoes,
  };
}
