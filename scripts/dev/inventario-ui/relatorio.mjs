/**
 * Gera `docs/inventario-ui/LEIA.md` a partir de `inventario.json`.
 *
 * Os NÚMEROS saem todos daqui (contagens, piores famílias, telas mais
 * remendadas, lacunas de estado, acessibilidade) — regerados a cada
 * rodada. O que é JULGAMENTO (leitura das famílias, ordem de
 * consolidação proposta, ambiguidades) vem de `inventario.analise` e
 * `inventario.familias`, escritos à mão/por revisão e preservados.
 */

const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : "—");
const linha = (cols) => `| ${cols.join(" | ")} |`;
const tabela = (cab, linhas) => [linha(cab), linha(cab.map(() => "---")), ...linhas.map(linha)].join("\n");
const cod = (s) => `\`${String(s).replace(/\|/g, "\\|")}\``;

export function pontuarFamilias(inv) {
  const grupos = {};
  for (const e of inv.entradas) (grupos[e.familia] ??= []).push(e);
  return Object.entries(grupos).map(([fam, es]) => {
    const copiadas = es.filter((e) => e.implementacao === "copiado").length;
    const acidentais = es.filter((e) => e.veredito === "acidental").length;
    const inline = es.filter((e) => e.implementacao === "inline").length;
    const comEstilo = es.filter((e) => e.capturaResultado?.estilos);
    const props = ["height", "padding", "border-radius", "font-family", "font-size", "font-weight", "letter-spacing", "color", "background-color", "border-top", "box-shadow", "clip-path"];
    const divergem = props.filter((p) => new Set(comEstilo.map((e) => e.capturaResultado.estilos[p])).size > 1);
    const telas = new Set(es.flatMap((e) => e.telas)).size;
    const pontos = (es.length - 1) + 2 * acidentais + copiadas + inline * 0.5 + divergem.length * 0.5;
    return { fam, n: es.length, copiadas, acidentais, inline, divergem, telas, pontos, camada: es[0].camada };
  }).sort((a, b) => b.pontos - a.pontos);
}

export function remendoPorTela(inv) {
  const telas = {};
  for (const e of inv.entradas) for (const t of e.telas) (telas[t] ??= []).push(e);
  return Object.entries(telas).map(([t, es]) => {
    const porFam = {};
    for (const e of es) porFam[e.familia] = (porFam[e.familia] ?? 0) + 1;
    const remendo = Object.values(porFam).reduce((s, n) => s + Math.max(0, n - 1), 0);
    const piores = Object.entries(porFam).filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 4);
    return { t, n: es.length, familias: Object.keys(porFam).length, remendo, copiadas: es.filter((e) => e.implementacao === "copiado").length, acidentais: es.filter((e) => e.veredito === "acidental").length, piores };
  }).sort((a, b) => b.remendo - a.remendo);
}

export function gerarLeia(inv, varredura) {
  const E = inv.entradas;
  const capturadas = E.filter((e) => e.capturaResultado?.ok).length;
  const porCamada = {};
  for (const e of E) porCamada[e.camada] = (porCamada[e.camada] ?? 0) + 1;
  const porFam = {};
  for (const e of E) (porFam[e.familia] ??= { camada: e.camada, n: 0, copiado: 0, inline: 0, comp: 0, classe: 0, acid: 0 }), porFam[e.familia].n++,
    e.implementacao === "copiado" && porFam[e.familia].copiado++, e.implementacao === "inline" && porFam[e.familia].inline++,
    e.implementacao === "componente" && porFam[e.familia].comp++, e.implementacao === "classe-compartilhada" && porFam[e.familia].classe++,
    e.veredito === "acidental" && porFam[e.familia].acid++;
  const impl = {}; for (const e of E) impl[e.implementacao] = (impl[e.implementacao] ?? 0) + 1;
  const ver = {}; for (const e of E) ver[e.veredito] = (ver[e.veredito] ?? 0) + 1;
  const papel = {}; for (const e of E) papel[e.papel] = (papel[e.papel] ?? 0) + 1;
  const origem = {}; for (const e of E) origem[e.origem] = (origem[e.origem] ?? 0) + 1;

  const fams = pontuarFamilias(inv);
  const telas = remendoPorTela(inv);

  // lacunas de estado
  const interativos = E.filter((e) => e.capturaResultado?.a11y?.interativo);
  const focaveis = interativos.filter((e) => e.capturaResultado.a11y.focavel);
  const focoInvisivel = focaveis.filter((e) => !(e.capturaResultado.focoMuda ?? []).length);
  const hoverMudo = interativos.filter((e) => !(e.capturaResultado.hoverMuda ?? []).length && !e.captura.estado);
  const falta = {}; for (const e of E) for (const s of e.estadosFaltando) falta[s] = (falta[s] ?? 0) + 1;
  const faltaPorCamada = (s) => Object.entries(E.filter((e) => e.estadosFaltando.includes(s)).reduce((o, e) => ((o[e.camada] = (o[e.camada] ?? 0) + 1), o), {})).map(([c, n]) => `${c} ${n}`).join(", ");

  // acessibilidade
  const alvo = interativos.filter((e) => e.capturaResultado.a11y.alvoPequeno);
  const contraste = E.filter((e) => e.capturaResultado?.a11y?.contraste != null && e.capturaResultado.a11y.contraste < 4.5).sort((a, b) => a.capturaResultado.a11y.contraste - b.capturaResultado.a11y.contraste);
  const semNome = interativos.filter((e) => e.capturaResultado.a11y.semNome);
  const divClic = interativos.filter((e) => e.capturaResultado.a11y.divClicavel);
  const miuda = E.filter((e) => e.capturaResultado?.a11y?.fonteMiuda);
  const ex = (l, f = (e) => cod(e.id)) => l.slice(0, 12).map(f).join(", ") + (l.length > 12 ? ` … (+${l.length - 12})` : "");

  const v = varredura;
  const t = inv.tokens;
  const an = inv.analise ?? {};

  const out = [];
  out.push(`# Inventário de UI — Ruptura VTT`);
  out.push(``);
  out.push(`> Gerado por \`npx tsx scripts/dev/inventario-ui.mjs\` em ${inv.geradoEm ?? "—"}. Fonte: \`docs/inventario-ui/inventario.json\`. Página: **/dev/inventario** (visões Variantes · Famílias · Por tela · Tokens · Código · Mudanças). Galerias de recorte continuam em /dev/estilos.`);
  out.push(`>`);
  out.push(`> Fase de **mapeamento**: nada de produção foi alterado. A consolidação é a próxima fase e parte deste mapa.`);
  out.push(``);
  if (an.resumo) { out.push(`## Em uma frase`, ``, an.resumo, ``); }

  out.push(`## Números`);
  out.push(``);
  out.push(`- **${E.length} variantes** inventariadas em ${Object.keys(porFam).length} famílias; **${capturadas}/${E.length} capturadas** na tela real (narrador, jogador, conta, público e admin).`);
  out.push(`- Por camada: ${Object.entries(porCamada).map(([c, n]) => `${c} **${n}**`).join(" · ")}.`);
  out.push(`- Implementação: ${Object.entries(impl).map(([c, n]) => `${c} **${n}** (${pct(n, E.length)})`).join(" · ")}. As **copiadas** são o alvo direto da consolidação.`);
  out.push(`- Diferença vs. irmão mais próximo: ${Object.entries(ver).map(([c, n]) => `${c} **${n}**`).join(" · ")}.`);
  out.push(`- Quem vê: ${Object.entries(papel).map(([c, n]) => `${c} ${n}`).join(" · ")}. Origem: ${Object.entries(origem).map(([c, n]) => `${c} ${n}`).join(" · ")}.`);
  if (v) {
    out.push(`- Código varrido: ${v.escopo.css} folhas CSS (${v.escopo.linhasCss} linhas), ${v.escopo.tsx} arquivos TS/TSX; **${v.classes.total} classes** (${v.classes.mortas} sem uso em TSX, ${v.classes.redefinidasEmVariosArquivos} redefinidas em mais de um arquivo), ${v.componentes.total} componentes (${v.componentes.mortos} exportados sem uso).`);
    out.push(`- Tokens: **${v.cores.distintas} cores distintas** escritas à mão (${v.cores.usos} usos; ${v.cores.familiasComQuaseIguais} grupos de quase-iguais), ${v.tokens.espacamento?.valoresDistintos} valores de espaçamento, ${v.tokens["tamanho-fonte"]?.valoresDistintos} tamanhos de fonte, ${v.tokens.raio?.valoresDistintos} raios, ${v.tokens.sombra?.valoresDistintos} sombras, **${v.motion.duracoes.length} durações** e ${v.motion.curvas.length} curvas de animação, ${v.motion.keyframes.length} keyframes, **${v.zindex.distintos} valores de z-index**, ${v.variaveis.total} variáveis CSS (${v.variaveis.definidasNaoUsadas} sem uso).`);
    out.push(`- Ícones: ${v.icones.lucide.length} ícones Lucide distintos, **${v.icones.svgAMao.total} SVGs desenhados à mão** em ${v.icones.svgAMao.arquivos.length} arquivos, ${v.icones.emoji.length} caracteres usados como ícone (${v.icones.emoji.slice(0, 8).map((x) => `${x.emoji}×${x.usos}`).join(" ")}).`);
    const mc = v.microcopy;
    out.push(`- Microcopy: excluir = ${mc.excluir?.map((p) => `"${p.palavra}" ${p.usos}`).join(", ")}; cancelar = ${mc.cancelar?.map((p) => `"${p.palavra}" ${p.usos}`).join(", ")}; salvar = ${mc.salvar?.map((p) => `"${p.palavra}" ${p.usos}`).join(", ")}; criar = ${mc.criar?.map((p) => `"${p.palavra}" ${p.usos}`).join(", ")}.`);
  }
  out.push(``);
  out.push(`### Variantes por família`);
  out.push(``);
  out.push(tabela(["família", "camada", "variantes", "componente", "classe compart.", "copiadas", "inline", "acidentais"],
    Object.entries(porFam).sort((a, b) => b[1].n - a[1].n).map(([f, x]) => [cod(f), x.camada, x.n, x.comp, x.classe, x.copiado, x.inline, x.acid])));
  out.push(``);

  out.push(`## As 10 piores famílias de duplicação`);
  out.push(``);
  out.push(`Pontuação = (variantes − 1) + 2×acidentais + copiadas + ½×inline + ½×propriedades computadas que divergem entre os membros (medidas no browser).`);
  out.push(``);
  out.push(tabela(["#", "família", "variantes", "copiadas", "acidentais", "telas", "propriedades que divergem", "pontos"],
    fams.slice(0, 10).map((f, i) => [i + 1, cod(f.fam), f.n, f.copiadas, f.acidentais, f.telas, f.divergem.join(", ") || "—", f.pontos.toFixed(1)])));
  out.push(``);
  for (const f of fams.slice(0, 10)) {
    const info = inv.familias?.[f.fam];
    if (info?.resumo) out.push(`- **${f.fam}** — ${info.resumo}${info.recomendacao ? ` _Proposta:_ ${info.recomendacao}` : ""}`);
  }
  out.push(``);

  out.push(`## Telas mais inconsistentes`);
  out.push(``);
  out.push(`Índice de remendo = quantas variantes a tela usa além da primeira em cada família (três botões secundários diferentes na mesma tela contam 2).`);
  out.push(``);
  out.push(tabela(["tela", "peças", "famílias", "índice de remendo", "copiadas", "acidentais", "onde mais se repete"],
    telas.slice(0, 15).map((x) => [cod(x.t), x.n, x.familias, `**${x.remendo}**`, x.copiadas, x.acidentais, x.piores.map(([f, n]) => `${f} ×${n}`).join(", ") || "—"])));
  out.push(``);

  out.push(`## Lacunas de estado`);
  out.push(``);
  out.push(`Medido no browser (sondas do script) e lido no código (estadosFaltando de cada variante).`);
  out.push(``);
  out.push(`- **Foco invisível**: ${focoInvisivel.length} de ${focaveis.length} variantes focáveis não mudam nada visível ao receber foco de teclado (${pct(focoInvisivel.length, focaveis.length)}). Ex.: ${ex(focoInvisivel)}.`);
  out.push(`- **Hover mudo**: ${hoverMudo.length} de ${interativos.length} interativos não mudam no hover. Ex.: ${ex(hoverMudo)}.`);
  out.push(`- Estados que faltam (lidos no código, por número de variantes):`);
  for (const [s, n] of Object.entries(falta).sort((a, b) => b[1] - a[1]).slice(0, 14)) out.push(`  - \`${s}\`: ${n} (${faltaPorCamada(s)})`);
  out.push(``);

  out.push(`## Acessibilidade — problemas óbvios`);
  out.push(``);
  out.push(`- **Alvo de clique < 24px**: ${alvo.length} variantes interativas. Ex.: ${ex(alvo, (e) => `${cod(e.id)} (${e.capturaResultado.caixa.w}×${e.capturaResultado.caixa.h})`)}.`);
  out.push(`- **Contraste < 4.5:1** (texto sobre fundo sólido efetivo): ${contraste.length}. Piores: ${ex(contraste, (e) => `${cod(e.id)} ${e.capturaResultado.a11y.contraste}:1`)}.`);
  out.push(`- **Foco invisível**: ${focoInvisivel.length} (ver acima).`);
  out.push(`- **Interativo sem nome acessível**: ${semNome.length}. Ex.: ${ex(semNome)}.`);
  out.push(`- **Clicável sem teclado** (div/span/svg com cursor pointer, sem tabindex): ${divClic.length}. Ex.: ${ex(divClic)}.`);
  out.push(`- **Texto < 11px**: ${miuda.length} variantes.`);
  out.push(``);

  if (an.ordemConsolidacao?.length) {
    out.push(`## Ordem de consolidação proposta (não executada)`);
    out.push(``);
    an.ordemConsolidacao.forEach((p, i) => out.push(`${i + 1}. **${p.titulo}** — ${p.porque}${p.familias ? ` _(famílias: ${p.familias.join(", ")})_` : ""}`));
    out.push(``);
  }
  if (an.achados?.length) {
    out.push(`## Achados`);
    out.push(``);
    for (const a of an.achados) out.push(`- ${a}`);
    out.push(``);
  }
  if (an.ambiguidades?.length) {
    out.push(`## Ambiguidades de categoria (decididas assim, revisar se quiser)`);
    out.push(``);
    for (const a of an.ambiguidades) out.push(`- ${a}`);
    out.push(``);
  }
  out.push(`## Código morto e estudos (listar, não apagar)`);
  out.push(``);
  if (v) {
    out.push(`- ${v.classes.mortas} classes sem uso e ${v.componentes.mortos} componentes exportados sem uso — lista completa em \`varredura.json\` e na visão **Código** da página.`);
    out.push(`- Rotas /dev: ${v.rotas.dev.map((r) => `\`${r.rota}\`${r.estudo ? " (estudo)" : ""}`).join(", ")}.`);
  }
  for (const c of inv.codigoMorto ?? []) out.push(`- ${c}`);
  out.push(``);
  out.push(`## Como regerar`);
  out.push(``);
  out.push("```bash\nnpx tsx scripts/dev/inventario-ui.mjs            # varre o código, captura tudo, regera este arquivo\nnpx tsx scripts/dev/inventario-ui.mjs varrer     # só o código\nnpx tsx scripts/dev/inventario-ui.mjs capturar --falhas\nnpx tsx scripts/dev/inventario-ui.mjs conferir   # sai com erro se alguma variante estiver sem campo ou sem captura\n```");
  out.push(``);
  out.push(`Precisa do servidor local de pé (\`BASE_URL\`, padrão http://localhost:3000) e do \`.env.local\`. O script cria e apaga sozinho as contas (narrador, jogador, admin) e as mesas de fixture (prefixo \`zz_e2e_inventario\`). Cada rodada grava um resumo em \`historico/\` e escreve \`mudancas.json\` — a aba **Mudanças** mostra o que mudou desde a rodada anterior. Novas peças entram editando \`inventario.json\` (uma entrada por variante, com \`captura\`); o script remede o resto.`);
  out.push(``);
  return out.join("\n");
}
