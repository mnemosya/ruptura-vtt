/** Arrastar um handout da lista do Organizador até a cena (pino no mapa). */
export const MIME_HANDOUT = "application/x-ruptura-handout";

/** Abrir o Organizador numa página (do pino no mapa e do botão direito no Arquivo), já com a entrega aberta se pedida. */
export const EVENTO_ABRIR_ORGANIZADOR = "rv:abrir-organizador";
export type AlvoOrganizador = { menu: "handout" | "npc" | "lugar" | "anotacao"; id: string; acao?: "pessoas" | "confirma" };
/** O pedido fica guardado até a janela montar e ler. */
let pendente: AlvoOrganizador | null = null;
export function pedirOrganizador(alvo: AlvoOrganizador) {
  pendente = alvo;
  window.dispatchEvent(new CustomEvent(EVENTO_ABRIR_ORGANIZADOR, { detail: alvo }));
}
export function tirarPedidoOrganizador(): AlvoOrganizador | null {
  const p = pendente; pendente = null; return p;
}

/** Abrir um handout na tela do jogador (pino, aviso, "ao entrar"). */
export const EVENTO_LER_HANDOUT = "rv:ler-handout";
export type ComoChegou = "mostrado" | "entregue" | "liberado" | "mapa" | "aberto";
export function lerNaMesa(entryId: string, como: ComoChegou) {
  window.dispatchEvent(new CustomEvent(EVENTO_LER_HANDOUT, { detail: { entryId, como } }));
}

/** Fechar o handout aberto na tela (outra leitura do Arquivo vai abrir no lugar). */
/** Um handout abriu na tela: a faixa de resultado que ainda estava ali sai da frente. */
export const EVENTO_HANDOUT_NA_TELA = "rv:handout-na-tela";

export const EVENTO_FECHAR_HANDOUT = "rv:fechar-handout";
export function fecharHandoutNaMesa() {
  window.dispatchEvent(new CustomEvent(EVENTO_FECHAR_HANDOUT));
}

/** "Colocar no mapa" no Organizador: a mesa entra no modo de escolher o hex. */
export const EVENTO_POR_NO_MAPA = "rv:handout-no-mapa";
export function porNoMapa(entryId: string, titulo: string) {
  window.dispatchEvent(new CustomEvent(EVENTO_POR_NO_MAPA, { detail: { entryId, titulo } }));
}

/** Abre o menu do pino recém-posto (o narrador mostra ou esconde dali). */
export const EVENTO_SELECIONAR_PINO = "rv:selecionar-pino";
export function selecionarPino(pinoId: string) {
  window.dispatchEvent(new CustomEvent(EVENTO_SELECIONAR_PINO, { detail: { pinoId } }));
}
