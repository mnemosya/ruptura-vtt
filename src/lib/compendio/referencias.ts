import type { BlocoCompendio, CorrespondenciaCompendio, DestinoCompendio, ReferenciaCompendio, TrechoCompendio } from "./tipos";

export function filhosDoBloco(bloco: BlocoCompendio): BlocoCompendio[] {
  if (bloco.tipo === "titulo" || bloco.tipo === "paragrafo") return bloco.corpo ?? [];
  return bloco.tipo === "lista" ? bloco.itens.flatMap((item) => item.filhos) : "filhos" in bloco ? bloco.filhos ?? [] : [];
}

export function ancoraDoBloco(bloco: BlocoCompendio): string | undefined {
  return "ancora" in bloco ? bloco.ancora : bloco.origem;
}

export function mesmaAncora(a: string | undefined, b: string | undefined): boolean {
  const normalizar = (valor: string | undefined) => {
    if (!valor) return undefined;
    let decodificado = valor.replace(/^#/, "");
    try { decodificado = decodeURIComponent(decodificado); } catch { /* fragmento literal */ }
    const id = decodificado.replace(/-/g, "");
    return /^[0-9a-f]{32}$/i.test(id) ? id.toLowerCase() : decodificado;
  };
  return normalizar(a) === normalizar(b);
}

export function resolverCorrespondencia(destino: DestinoCompendio, mapa: readonly CorrespondenciaCompendio[]): DestinoCompendio {
  return mapa.find(({ anterior }) => anterior.pageId === destino.pageId && mesmaAncora(anterior.ancora, destino.ancora))?.atual ?? destino;
}

export function localizarAncora(blocos: BlocoCompendio[], ancora: string): { ancora: string; bloco: BlocoCompendio; abertos: string[] } | null {
  function procurar(lista: BlocoCompendio[], pais: string[]): ReturnType<typeof localizarAncora> {
    for (const bloco of lista) {
      const chave = ancoraDoBloco(bloco);
      const abertos = bloco.tipo === "verbete" ? [...pais, bloco.ancora] : pais;
      if (chave && mesmaAncora(chave, ancora)) return { ancora: chave, bloco, abertos };
      if (bloco.tipo === "tabela") {
        const linha = bloco.origensLinhas?.find((id) => mesmaAncora(id, ancora));
        if (linha) return { ancora: linha, bloco, abertos };
      }
      if (bloco.tipo === "lista") {
        const item = bloco.itens.find((item) => item.origem && mesmaAncora(item.origem, ancora));
        if (item?.origem) return { ancora: item.origem, bloco, abertos };
      }
      const achado = procurar(filhosDoBloco(bloco), abertos);
      if (achado) return achado;
    }
    return null;
  }
  return procurar(blocos, []);
}

export function referenciasDosBlocos(blocos: BlocoCompendio[]): ReferenciaCompendio[] {
  const referencias: ReferenciaCompendio[] = [];
  function visitar(lista: BlocoCompendio[], caminho: string[], emExemplo = false) {
    for (const bloco of lista) {
      const ancora = ancoraDoBloco(bloco);
      const editorial = bloco.editorial;
      if (editorial && ancora && (bloco.tipo === "titulo" || bloco.tipo === "verbete" || bloco.tipo === "paragrafo")) {
        const trechos = bloco.tipo === "verbete" ? bloco.titulo : bloco.texto;
        referencias.push({ ...editorial, ...(emExemplo && { categoria: undefined }), titulo: trechos.map((t) => t.texto).join(""), ancora, caminho });
      }
      visitar(filhosDoBloco(bloco), editorial && ancora ? [...caminho, ancora] : caminho, emExemplo || editorial?.papel === "exemplo");
    }
  }
  visitar(blocos, []);
  return referencias;
}

export function trechosDoBloco(bloco: BlocoCompendio): TrechoCompendio[] {
  if ("texto" in bloco) return bloco.texto;
  switch (bloco.tipo) {
    case "verbete": return bloco.titulo;
    case "lista": return bloco.itens.flatMap((item) => item.texto);
    case "tabela": return bloco.linhas.flat(2);
    case "imagem": return bloco.legenda;
    default: return [];
  }
}
