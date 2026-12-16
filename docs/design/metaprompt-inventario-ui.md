# Metaprompt — Inventário de UI do Ruptura VTT

> Cole isto numa sessão nova. Escrito pra ser executado por um agente com acesso ao repo, ao localhost e ao browser.

## Contexto

O VTT cresceu por remendo: cada tela inventou seu próprio botão, menu, card, campo, janela. Não existe design system — existem dezenas de soluções paralelas pro mesmo problema. Já há galerias em `src/app/dev/estilos/` (Cards, Cenas, Mapa, Palco, Repetidos, Inventário…), mas são recortes, não um mapa completo.

**Objetivo desta fase: só mapear e tornar visível. Não consolidar, não refatorar, não "corrigir de passagem".** A consolidação é a fase seguinte e depende deste mapa.

O problema real não é "falta uma galeria". É: **não dá pra decidir o que unificar porque ninguém sabe quantas variações existem, onde estão, nem quais diferenças são intencionais e quais são acidente.** O inventário precisa responder isso.

## O que mapear (camadas — de baixo pra cima)

1. **Tokens soltos** — toda cor, raio, sombra, espaçamento, tamanho/peso/família de fonte, z-index, duração/curva de animação, opacidade, blur. Achar os valores literais (hex, px, ms) espalhados no CSS/TSX e agrupar os quase-iguais (`#1a1d24` vs `#1b1d25`; `gap: 6px` vs `7px`). Dizer quais já são variáveis (`_tema/`, `--…`) e quais estão hard-coded.
2. **Primitivos** — botão (todas as variantes: primário, secundário, ícone, chanfrado, perigo, toolbar, link), campo de texto, textarea, select/dropdown, slider (`.jf-faixa`), toggle/checkbox/radio, tile de escolha (`.jf-tile`), tag/chip/ficha, badge/contador, tooltip/balão, ícone (Lucide vs SVG à mão vs emoji), avatar, divisória, barra de progresso/vida, spinner/esqueleto.
3. **Compostos** — card (todos os tipos), linha de lista, item de inventário, menu de contexto, menu dropdown, popover, abas, acordeão, barra de ferramentas, cabeçalho/rodapé de painel, estado vazio, toast/aviso, confirmação.
4. **Containers** — janela flutuante, modal, drawer/painel lateral, HUD sobre o mapa, telas cheias (login, dashboard, Forja, Compêndio), prancheta de classe.
5. **Padrões de comportamento** — como cada tela faz: hover, foco (teclado!), selecionado, desabilitado, carregando, erro, vazio, arrastar, abrir/fechar (animação), Esc, clique fora, desfazer. Aqui mora boa parte da inconsistência invisível.
6. **Layout** — grids, larguras de painel, alinhamentos, como cada janela lida com overflow/scroll e com telas pequenas.

## Pra cada elemento encontrado, registrar

- **Nome canônico proposto** + nomes atuais (classes, componentes).
- **Onde aparece**: arquivo:linha e tela/rota do VTT, com contagem de usos.
- **Implementação**: componente React reutilizável, classe CSS compartilhada, ou copiado/inline (marcar os copiados — são o alvo da consolidação).
- **Estados cobertos** e estados faltando.
- **Quem vê**: narrador, jogador, ambos (papel é por campanha).
- **Captura** real, recortada, de cada variante, na tela onde vive.
- **Diferenças vs. o irmão mais próximo** — e um palpite: intencional (contexto pede) ou acidental (remendo).
- **Origem**: veio de uma prancheta aprovada (ver memórias / `work/`) ou foi improvisado no código?

## Entregáveis

1. **Dados**: `docs/inventario-ui/inventario.json` — uma entrada por variante, com os campos acima. É a fonte; tudo o mais é gerado dela.
2. **Script reproduzível** (`scripts/dev/inventario-ui.mjs`): varre o código (classes, componentes, valores literais) e, via Playwright no localhost logado com conta de teste, abre cada tela/estado e tira as capturas por seletor. Rodar de novo daqui a um mês tem que mostrar o que mudou. Sem isso, o mapa apodrece.
3. **Página visual `/dev/inventario`** (não substitui as galerias existentes; linka pra elas):
   - Uma seção por categoria; dentro, as variantes **lado a lado na mesma escala**, com captura real + render ao vivo quando o componente for isolável.
   - Filtros: categoria, tela, papel, "copiado/compartilhado", "intencional/acidental".
   - Visão **"famílias"**: agrupar variantes parecidas e mostrar a diferença (ex.: 9 botões secundários, diff de padding/raio/fonte).
   - Visão **"por tela"**: pra uma tela, quais peças ela usa — mostra quais telas são as mais remendadas.
   - Visão **tokens**: paleta real em uso, escala de espaçamento real, tipografia real — com contagem, pra ver os quase-duplicados.
   - Clicar numa variante → arquivo:linha.
4. **Relatório curto** `docs/inventario-ui/LEIA.md`: números (quantas variantes por categoria), as 10 piores famílias de duplicação, as telas mais inconsistentes, lacunas de estado (foco/vazio/erro/carregando), problemas de acessibilidade óbvios (contraste, alvo de clique, foco invisível), e uma **proposta de ordem de consolidação** (não executar).

## Coisas fáceis de esquecer

- Estados que só aparecem em condição rara: erro de rede, lista vazia, campanha sem cena, carregando, texto enorme, nome longo, muitas abas, janela estreita, jogador sem permissão. Forçar cada um.
- Os dois papéis — o narrador vê muita UI que o jogador não vê, e vice-versa.
- Tudo que existe só no hover/foco/arrasto: tooltips, menus de contexto, alças, pinos no mapa, dados 3D.
- Motion: catalogar durações e curvas; costuma ser o token mais caótico.
- Ícones: mesma ação com ícones diferentes em telas diferentes.
- Texto/microcopy: o mesmo verbo escrito de jeitos diferentes ("Excluir"/"Apagar"/"Remover").
- Z-index e sobreposição: quem fica por cima de quem quando várias janelas abrem.
- Código morto: classes/componentes definidos e não usados; rotas `/dev/*` de estudos antigos (login-a…c, rolagem-a…e) — listar, não apagar.
- O que é estudo (`/dev`) vs. o que é produção: o inventário é do VTT real; estudos entram só como "origem".

## Regras

- Responder e escrever tudo em pt-BR.
- Não alterar nenhum componente de produção nesta fase.
- Verificar no browser em aba própria, sempre com `tabId`; não mexer na aba da autora.
- Seguir o visual do VTT (`_tema/`) na página `/dev/inventario`; ícones Lucide.
- **Não parar até terminar.** Executar todas as fases e todos os entregáveis numa tacada só, sem pedir confirmação entre fases, sem encerrar o turno com "quer que eu continue?" e sem entregar parcial como se fosse final. Dúvida técnica se resolve sozinho; ambiguidade de categoria vira nota no `LEIA.md`, não pergunta. Se o contexto encher, continuar de onde parou, usando o `inventario.json` como estado salvo. Só termina quando todos os itens da checklist abaixo estiverem cumpridos e verificados.
- Trabalhar por fases (tokens → primitivos → compostos → containers → comportamento), entregando a página incrementalmente.

## Checklist de conclusão

- [ ] As 6 camadas foram varridas em todas as telas e rotas do VTT de produção, nos dois papéis.
- [ ] `inventario.json` está completo, sem entrada com campo vazio ou sem captura.
- [ ] `scripts/dev/inventario-ui.mjs` roda do zero e gera de novo os dados e as capturas.
- [ ] `/dev/inventario` abre sem erro no console e tem as visões por famílias, por tela e de tokens, os filtros e os links pra arquivo:linha.
- [ ] O `LEIA.md` tem os números, as piores duplicações, as lacunas de estado, os problemas de acessibilidade e a ordem de consolidação proposta.
- [ ] Nenhum arquivo de produção foi alterado (conferir com `git diff`).
