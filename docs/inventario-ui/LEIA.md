# Inventário de UI — Ruptura VTT

> Gerado por `npx tsx scripts/dev/inventario-ui.mjs` em 2026-12-08T15:52:58.394Z. Fonte: `docs/inventario-ui/inventario.json`. Página: **/dev/inventario** (visões Variantes · Famílias · Por tela · Tokens · Código · Mudanças). Galerias de recorte continuam em /dev/estilos.
>
> Fase de **mapeamento**: nada de produção foi alterado. A consolidação é a próxima fase e parte deste mapa.

## Números

- **1464 variantes** inventariadas em 107 famílias; **789/1464 capturadas** na tela real (narrador, jogador, conta, público e admin).
- Por camada: container **88** · composto **401** · primitivo **657** · comportamento **218** · layout **100**.
- Implementação: componente **361** (25%) · classe-compartilhada **370** (25%) · inline **435** (30%) · copiado **298** (20%). As **copiadas** são o alvo direto da consolidação.
- Diferença vs. irmão mais próximo: intencional **634** · acidental **615** · incerto **215**.
- Quem vê: ambos 879 · narrador 287 · jogador 112 · conta 93 · admin 70 · publico 23. Origem: prancheta 614 · improvisado 744 · estudo-dev 106.
- Código varrido: 78 folhas CSS (36017 linhas), 714 arquivos TS/TSX; **6063 classes** (1144 sem uso em TSX, 558 redefinidas em mais de um arquivo), 809 componentes (88 exportados sem uso).
- Tokens: **2440 cores distintas** escritas à mão (9299 usos; 390 grupos de quase-iguais), 992 valores de espaçamento, 91 tamanhos de fonte, 86 raios, 622 sombras, **87 durações** e 42 curvas de animação, 312 keyframes, **77 valores de z-index**, 636 variáveis CSS (37 sem uso).
- Ícones: 293 ícones Lucide distintos, **194 SVGs desenhados à mão** em 67 arquivos, 57 caracteres usados como ícone (→×104 ◆×22 ✓×20 ✕×18 ●×13 ←×11 ⚠×9 ↵×6).
- Microcopy: excluir = "Remover" 89, "Excluir" 38, "Tirar" 13, "Descartar" 10, "Apagar" 4; cancelar = "Fechar" 93, "Cancelar" 53, "Voltar" 30, "Sair" 5; salvar = "Confirmar" 23, "Salvar" 18, "Aplicar" 15, "OK" 15, "Concluir" 7, "Pronto" 4; criar = "Adicionar" 38, "Novo" 36, "Nova" 28, "Criar" 25, "Inserir" 3.

### Variantes por família

| família | camada | variantes | componente | classe compart. | copiadas | inline | acidentais |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `botao-icone` | primitivo | 60 | 9 | 27 | 7 | 17 | 33 |
| `card` | composto | 56 | 31 | 6 | 7 | 12 | 15 |
| `icone` | primitivo | 53 | 20 | 1 | 18 | 14 | 36 |
| `tile-escolha` | primitivo | 52 | 5 | 21 | 10 | 16 | 15 |
| `botao-primario` | primitivo | 48 | 3 | 28 | 11 | 6 | 25 |
| `botao-secundario` | primitivo | 47 | 1 | 19 | 17 | 10 | 29 |
| `toast-aviso` | composto | 46 | 8 | 11 | 8 | 19 | 23 |
| `comportamento-esc` | comportamento | 46 | 12 | 2 | 16 | 16 | 18 |
| `linha-lista` | primitivo | 44 | 13 | 15 | 10 | 6 | 11 |
| `campo-texto` | composto | 34 | 7 | 15 | 5 | 7 | 17 |
| `modal` | container | 33 | 21 | 2 | 6 | 4 | 16 |
| `tag-chip` | primitivo | 31 | 3 | 13 | 4 | 11 | 17 |
| `tooltip` | primitivo | 28 | 5 | 6 | 9 | 8 | 14 |
| `comportamento-arrastar` | layout | 28 | 5 | 0 | 4 | 19 | 4 |
| `botao-link` | primitivo | 27 | 2 | 6 | 10 | 9 | 19 |
| `abas` | composto | 26 | 5 | 10 | 3 | 8 | 8 |
| `comportamento-foco` | comportamento | 25 | 5 | 3 | 12 | 5 | 14 |
| `hud-mapa` | container | 24 | 10 | 0 | 2 | 12 | 6 |
| `layout-responsivo` | layout | 24 | 2 | 13 | 0 | 9 | 9 |
| `badge-contador` | primitivo | 22 | 1 | 4 | 3 | 14 | 6 |
| `rotulo-secao` | primitivo | 21 | 5 | 6 | 6 | 4 | 15 |
| `comportamento-abrir-fechar` | comportamento | 21 | 5 | 5 | 6 | 5 | 8 |
| `layout-overflow` | layout | 21 | 3 | 7 | 6 | 5 | 10 |
| `botao-segmentado` | primitivo | 20 | 4 | 5 | 3 | 8 | 10 |
| `estado-vazio` | composto | 20 | 3 | 6 | 5 | 6 | 10 |
| `botao-perigo` | primitivo | 20 | 2 | 11 | 1 | 6 | 4 |
| `barra-progresso` | primitivo | 20 | 5 | 1 | 5 | 9 | 9 |
| `cabecalho-painel` | composto | 19 | 12 | 2 | 1 | 4 | 5 |
| `comportamento-carregando` | comportamento | 19 | 11 | 1 | 2 | 5 | 3 |
| `comportamento-clique-fora` | comportamento | 19 | 2 | 1 | 11 | 5 | 14 |
| `botao-fantasma` | primitivo | 19 | 0 | 14 | 1 | 4 | 8 |
| `menu-dropdown` | composto | 18 | 7 | 3 | 3 | 5 | 9 |
| `tela-cheia` | layout | 18 | 11 | 0 | 2 | 5 | 5 |
| `menu-contexto` | container | 17 | 11 | 1 | 2 | 3 | 6 |
| `select` | primitivo | 16 | 5 | 1 | 2 | 8 | 7 |
| `avatar` | primitivo | 16 | 7 | 5 | 2 | 2 | 4 |
| `botao-chanfrado` | primitivo | 16 | 4 | 3 | 5 | 4 | 6 |
| `acordeao` | container | 16 | 5 | 4 | 0 | 7 | 8 |
| `layout-grid` | layout | 16 | 2 | 6 | 6 | 2 | 7 |
| `barra-ferramentas` | container | 16 | 3 | 2 | 4 | 7 | 6 |
| `popover` | composto | 16 | 9 | 1 | 3 | 3 | 8 |
| `janela-flutuante` | container | 15 | 13 | 1 | 1 | 0 | 1 |
| `comportamento-desfazer` | comportamento | 15 | 2 | 0 | 4 | 9 | 3 |
| `comportamento-erro` | composto | 15 | 3 | 3 | 5 | 4 | 7 |
| `comportamento-hover` | comportamento | 14 | 0 | 5 | 6 | 3 | 6 |
| `layout-largura-painel` | layout | 13 | 4 | 2 | 3 | 4 | 5 |
| `campo-busca` | primitivo | 13 | 1 | 3 | 4 | 5 | 5 |
| `comportamento-desabilitado` | comportamento | 12 | 1 | 2 | 5 | 4 | 8 |
| `layout-empilhamento` | layout | 12 | 0 | 0 | 1 | 11 | 7 |
| `stepper` | primitivo | 11 | 3 | 3 | 2 | 3 | 5 |
| `comportamento-selecionado` | comportamento | 11 | 0 | 4 | 5 | 2 | 6 |
| `drawer` | container | 11 | 9 | 1 | 0 | 1 | 0 |
| `toggle` | primitivo | 10 | 0 | 7 | 0 | 3 | 3 |
| `confirmacao` | container | 10 | 3 | 1 | 1 | 5 | 6 |
| `checkbox` | primitivo | 10 | 0 | 1 | 2 | 7 | 5 |
| `camada-mapa` | primitivo | 10 | 3 | 4 | 0 | 3 | 0 |
| `rodape-painel` | composto | 9 | 2 | 3 | 2 | 2 | 2 |
| `botao-toolbar` | primitivo | 8 | 0 | 4 | 1 | 3 | 2 |
| `prancheta-classe` | container | 8 | 7 | 0 | 1 | 0 | 1 |
| `tecla-atalho` | primitivo | 7 | 1 | 4 | 2 | 0 | 3 |
| `campo-area` | composto | 7 | 2 | 3 | 0 | 2 | 3 |
| `token-mapa` | primitivo | 7 | 1 | 0 | 0 | 6 | 0 |
| `titulo` | primitivo | 6 | 2 | 2 | 2 | 0 | 2 |
| `microcopy-salvar` | primitivo | 6 | 0 | 0 | 1 | 5 | 3 |
| `divisoria` | primitivo | 5 | 0 | 2 | 2 | 1 | 3 |
| `slider` | primitivo | 5 | 0 | 3 | 2 | 0 | 2 |
| `spinner` | primitivo | 5 | 0 | 3 | 2 | 0 | 4 |
| `painel-lateral` | container | 5 | 3 | 1 | 1 | 0 | 1 |
| `microcopy-cancelar` | primitivo | 5 | 0 | 0 | 0 | 5 | 3 |
| `radio` | primitivo | 4 | 0 | 2 | 0 | 2 | 1 |
| `fundo-decorativo` | primitivo | 4 | 1 | 1 | 0 | 2 | 0 |
| `celula-hex` | primitivo | 4 | 0 | 4 | 0 | 0 | 1 |
| `microcopy-excluir` | primitivo | 4 | 0 | 0 | 0 | 4 | 3 |
| `recurso-turno` | primitivo | 3 | 1 | 1 | 0 | 1 | 2 |
| `microcopy-criar` | primitivo | 3 | 0 | 0 | 0 | 3 | 2 |
| `fileira-dados` | composto | 2 | 2 | 0 | 0 | 0 | 0 |
| `bloco-estatistica` | composto | 2 | 1 | 1 | 0 | 0 | 2 |
| `cursor-hud` | comportamento | 2 | 1 | 0 | 1 | 0 | 1 |
| `geometria-chanfro` | comportamento | 2 | 0 | 2 | 0 | 0 | 0 |
| `lista-categorias` | composto | 2 | 0 | 2 | 0 | 0 | 2 |
| `barra-acao` | composto | 2 | 1 | 1 | 0 | 0 | 1 |
| `comportamento-vazio` | comportamento | 2 | 1 | 0 | 1 | 0 | 1 |
| `leitura-formula` | primitivo | 1 | 0 | 0 | 0 | 1 | 0 |
| `regua-resultado` | composto | 1 | 1 | 0 | 0 | 0 | 0 |
| `linha-acao-inline` | composto | 1 | 0 | 0 | 0 | 1 | 0 |
| `paleta-cor` | primitivo | 1 | 0 | 0 | 1 | 0 | 1 |
| `amostra-cor` | primitivo | 1 | 0 | 1 | 0 | 0 | 0 |
| `texto-ajuda` | primitivo | 1 | 0 | 1 | 0 | 0 | 0 |
| `esqueleto` | primitivo | 1 | 1 | 0 | 0 | 0 | 1 |
| `tabela` | composto | 1 | 0 | 0 | 1 | 0 | 1 |
| `item-inventario` | composto | 1 | 0 | 0 | 1 | 0 | 1 |
| `barra-rolagem` | primitivo | 1 | 1 | 0 | 0 | 0 | 0 |
| `botao-acao` | primitivo | 1 | 1 | 0 | 0 | 0 | 0 |
| `capacidade` | primitivo | 1 | 0 | 1 | 0 | 0 | 0 |
| `slot-equipamento` | composto | 1 | 1 | 0 | 0 | 0 | 0 |
| `slot-runa` | composto | 1 | 1 | 0 | 0 | 0 | 0 |
| `carteira` | composto | 1 | 1 | 0 | 0 | 0 | 0 |
| `sorteio` | composto | 1 | 1 | 0 | 0 | 0 | 0 |
| `etapas` | composto | 1 | 0 | 1 | 0 | 0 | 0 |
| `trilha-nivel` | composto | 1 | 0 | 1 | 0 | 0 | 0 |
| `cabecalho-personagem` | composto | 1 | 0 | 1 | 0 | 0 | 0 |
| `registro` | composto | 1 | 1 | 0 | 0 | 0 | 0 |
| `mapa-corpo` | composto | 1 | 0 | 1 | 0 | 0 | 0 |
| `microcopy-desfazer` | primitivo | 1 | 0 | 0 | 0 | 1 | 0 |
| `microcopy-editar` | primitivo | 1 | 0 | 0 | 0 | 1 | 0 |
| `microcopy-travar` | primitivo | 1 | 0 | 0 | 0 | 1 | 1 |
| `microcopy-carregando` | primitivo | 1 | 0 | 0 | 0 | 1 | 1 |

## As 10 piores famílias de duplicação

Pontuação = (variantes − 1) + 2×acidentais + copiadas + ½×inline + ½×propriedades computadas que divergem entre os membros (medidas no browser).

| # | família | variantes | copiadas | acidentais | telas | propriedades que divergem | pontos |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `icone` | 53 | 18 | 36 | 31 | height, padding, border-radius, font-family, font-size, font-weight, letter-spacing, color, background-color, border-top, box-shadow, clip-path | 155.0 |
| 2 | `botao-icone` | 60 | 7 | 33 | 22 | height, padding, border-radius, font-family, font-size, font-weight, letter-spacing, color, background-color, border-top, box-shadow, clip-path | 146.5 |
| 3 | `botao-secundario` | 47 | 17 | 29 | 21 | height, padding, border-radius, font-family, font-size, font-weight, letter-spacing, color, background-color, border-top | 131.0 |
| 4 | `botao-primario` | 48 | 11 | 25 | 29 | height, padding, border-radius, font-family, font-size, font-weight, letter-spacing, color, background-color, border-top, box-shadow, clip-path | 117.0 |
| 5 | `toast-aviso` | 46 | 8 | 23 | 30 | height, padding, border-radius, font-family, font-size, font-weight, letter-spacing, color, background-color, border-top, box-shadow, clip-path | 114.5 |
| 6 | `comportamento-esc` | 46 | 16 | 18 | 25 | height, padding, border-radius, font-family, font-size, font-weight, letter-spacing, color, background-color, border-top, box-shadow, clip-path | 111.0 |
| 7 | `tile-escolha` | 52 | 10 | 15 | 17 | height, padding, border-radius, font-family, font-size, font-weight, letter-spacing, color, background-color, border-top, box-shadow | 104.5 |
| 8 | `card` | 56 | 7 | 15 | 27 | height, padding, border-radius, font-family, font-size, font-weight, letter-spacing, color, background-color, border-top, box-shadow, clip-path | 104.0 |
| 9 | `linha-lista` | 44 | 10 | 11 | 28 | height, padding, border-radius, font-family, font-size, font-weight, letter-spacing, color, background-color, border-top | 83.0 |
| 10 | `botao-link` | 27 | 10 | 19 | 15 | height, padding, font-family, font-size, font-weight, letter-spacing, color, border-top | 82.5 |


## Telas mais inconsistentes

Índice de remendo = quantas variantes a tela usa além da primeira em cada família (três botões secundários diferentes na mesma tela contam 2).

| tela | peças | famílias | índice de remendo | copiadas | acidentais | onde mais se repete |
| --- | --- | --- | --- | --- | --- | --- |
| `ficha-console` | 209 | 63 | **146** | 41 | 108 | tile-escolha ×9, icone ×9, botao-icone ×9, comportamento-esc ×8 |
| `ficha-classe` | 173 | 55 | **118** | 67 | 86 | tile-escolha ×12, botao-secundario ×10, hud-mapa ×10, icone ×9 |
| `vtt-mapa` | 155 | 57 | **98** | 26 | 53 | comportamento-esc ×12, camada-mapa ×10, comportamento-arrastar ×9, toast-aviso ×8 |
| `vtt-painel` | 153 | 61 | **92** | 36 | 66 | icone ×11, comportamento-esc ×8, layout-overflow ×8, comportamento-arrastar ×6 |
| `vtt-organizador` | 129 | 56 | **73** | 36 | 61 | icone ×9, comportamento-esc ×8, botao-icone ×6, menu-dropdown ×6 |
| `ficha-hud` | 122 | 50 | **72** | 30 | 54 | icone ×14, comportamento-esc ×10, modal ×7, botao-primario ×6 |
| `vtt-forja` | 123 | 56 | **67** | 35 | 49 | icone ×9, card ×6, linha-lista ×6, botao-primario ×5 |
| `vtt-chat` | 117 | 54 | **63** | 20 | 61 | icone ×8, card ×7, toast-aviso ×6, botao-link ×5 |
| `vtt-janelas-ferramenta` | 105 | 45 | **60** | 13 | 51 | icone ×9, campo-texto ×7, tile-escolha ×7, janela-flutuante ×6 |
| `vtt-cenas` | 114 | 56 | **58** | 26 | 46 | icone ×10, comportamento-esc ×8, botao-icone ×7, menu-contexto ×6 |
| `mesas` | 101 | 45 | **56** | 24 | 31 | icone ×6, modal ×5, comportamento-carregando ×5, botao-secundario ×5 |
| `vtt-ferramentas` | 104 | 50 | **54** | 33 | 50 | comportamento-esc ×6, barra-ferramentas ×5, tile-escolha ×5, botao-toolbar ×4 |
| `vtt-hud-mapa` | 80 | 40 | **40** | 19 | 30 | hud-mapa ×10, botao-icone ×4, icone ×4, layout-empilhamento ×3 |
| `vtt-dados` | 58 | 31 | **27** | 13 | 27 | icone ×6, tooltip ×4, janela-flutuante ×3, layout-largura-painel ×3 |
| `mesas-personagens` | 59 | 35 | **24** | 9 | 16 | comportamento-carregando ×5, icone ×5, botao-secundario ×4, comportamento-clique-fora ×3 |

## Lacunas de estado

Medido no browser (sondas do script) e lido no código (estadosFaltando de cada variante).

- **Foco invisível**: 61 de 202 variantes focáveis não mudam nada visível ao receber foco de teclado (30%). Ex.: `primitivo.botao-icone.vtt-dados-quem-ve-ciclo`, `primitivo.tooltip.vtt-dados-title-nativo`, `primitivo.badge.vtt-dados-contagem-paleta`, `comportamento.selecionado.vtt-shell-rv-ferr-btn-ligado`, `primitivo.menu-dropdown.vtt-shell-rv-menu-mesa-item`, `primitivo.menu-contexto.vtt-shell-rv-menu-item`, `primitivo.botao.vtt-shell-tb-navb`, `primitivo.botao-segmentado.vtt-shell-tb-nbtn`, `primitivo.botao.vtt-organizador-og-quad`, `primitivo.botao.vtt-organizador-og-mi-perigo`, `primitivo.botao-icone.cenas-gav-fechar`, `primitivo.botao-icone.cenas-gav-alca` … (+49).
- **Hover mudo**: 65 de 219 interativos não mudam no hover. Ex.: `primitivo.icone.vtt-dados-polydie`, `composto.hud-mapa.vtt-shell-cena-chip-botao`, `primitivo.tile-escolha.vtt-shell-tb-dia`, `primitivo.botao-segmentado.vtt-shell-tb-nbtn`, `primitivo.campo-texto.vtt-shell-jf-campo`, `primitivo.tile-escolha.vtt-shell-rv-barra-contextual-opcao`, `primitivo.checkbox.turnos-jfc-marca`, `composto.acordeao.vtt-mapa-jf-sec-cab`, `primitivo.avatar.vtt-mapa-jf-disco`, `primitivo.token.vtt-mapa-token-oculto`, `primitivo.botao.painel-composer-enviar`, `primitivo.icone.painel-icones` … (+53).
- Estados que faltam (lidos no código, por número de variantes):
  - `foco-visivel`: 249 (primitivo 151, container 4, composto 88, comportamento 5, layout 1)
  - `desabilitado`: 71 (primitivo 67, composto 4)
  - `hover`: 61 (primitivo 47, composto 11, comportamento 2, layout 1)
  - `carregando`: 56 (primitivo 34, composto 15, comportamento 1, container 6)
  - `ativo`: 51 (primitivo 47, composto 4)
  - `estreito`: 50 (container 16, composto 16, primitivo 5, layout 12, comportamento 1)
  - `erro`: 45 (container 2, composto 13, primitivo 28, comportamento 2)
  - `foco`: 42 (primitivo 5, container 7, composto 16, comportamento 12, layout 2)
  - `esc`: 31 (container 6, composto 18, comportamento 3, primitivo 4)
  - `texto-longo`: 30 (composto 19, primitivo 9, container 1, layout 1)
  - `desfazer`: 30 (primitivo 9, composto 11, comportamento 9, container 1)
  - `abrir-fechar`: 27 (composto 17, container 7, comportamento 3)
  - `clique-fora`: 16 (container 8, composto 8)
  - `selecionado`: 11 (primitivo 7, composto 4)

## Acessibilidade — problemas óbvios

- **Alvo de clique < 24px**: 22 variantes interativas. Ex.: `primitivo.toggle.vtt-dados-alvo-tipo` (29×21), `primitivo.botao-link.vtt-dados-limpar-conjunto` (54×15), `primitivo.botao-icone.cenas-gav-alca` (54×22), `primitivo.checkbox.turnos-jfc-marca` (18×18), `primitivo.icone.painel-icones` (13×13), `comportamento.arrastar.painel-alca-redimensionar` (10×950), `primitivo.botao.admin-btn-texto-verde` (165×15), `primitivo.botao.admin-btn-texto-remover` (61×17), `primitivo.link.admin-link-verde` (96×16), `primitivo.link.admin-link-voltar` (119×16), `primitivo.campo.admin-input-arquivo` (253×21), `primitivo.botao.forja-seta-carrossel` (20×28) … (+10).
- **Contraste < 4.5:1** (texto sobre fundo sólido efetivo): 87. Piores: `container.painel-lateral.painel-vtt` 1:1, `container.drawer.painel-vtt-drawer` 1:1, `layout.largura.painel-larguras` 1:1, `layout.empilhamento.painel-z-index` 1:1, `primitivo.botao.forja-doca-proximo` 1:1, `primitivo.botao.forja-pg-avancar` 1:1, `primitivo.segmentado.forja-custo-seg` 1:1, `primitivo.badge.forja-selo-estado` 1:1, `composto.linha.forja-pendencias` 1:1, `composto.botao.glb-cartao-conta` 1:1, `comportamento.clique-fora.glb-menu-conta` 1:1, `composto.campo.glb-link-copiar` 1:1 … (+75).
- **Foco invisível**: 61 (ver acima).
- **Interativo sem nome acessível**: 10. Ex.: `primitivo.icone.vtt-dados-polydie`, `primitivo.icone.painel-icones`, `primitivo.campo.admin-input-formstyles`, `primitivo.campo.admin-input-filtro`, `primitivo.campo.admin-input-escuro-111116`, `primitivo.campo.admin-input-arquivo`, `comportamento.confirmacao.admin-window-confirm`, `primitivo.campo.glb-campo`, `primitivo.campo.glb-campo-peq`, `primitivo.campo.glb-campo-area`.
- **Clicável sem teclado** (div/span/svg com cursor pointer, sem tabindex): 8. Ex.: `primitivo.icone.vtt-dados-polydie`, `composto.linha.vtt-mapa-jf-item`, `primitivo.avatar.vtt-mapa-jf-disco`, `primitivo.icone.painel-icones`, `primitivo.tecla.forja-fj-tecla`, `primitivo.tecla.forja-pg-tecla`, `primitivo.tag.forja-pg-chips`, `composto.carteira.hud-ih-carteira`.
- **Texto < 11px**: 276 variantes.

## Código morto e estudos (listar, não apagar)

- 1144 classes sem uso e 88 componentes exportados sem uso — lista completa em `varredura.json` e na visão **Código** da página.
- Rotas /dev: `/dev/acoes`, `/dev/area`, `/dev/auth`, `/dev/bando`, `/dev/character-sheet`, `/dev/convite-estudo` (estudo), `/dev/dados`, `/dev/escalpos`, `/dev/estilos`, `/dev/forja`, `/dev/identidade`, `/dev/inventario`, `/dev/join`, `/dev/livro`, `/dev/login`, `/dev/login-a` (estudo), `/dev/login-b` (estudo), `/dev/login-c` (estudo), `/dev/login-titulo` (estudo), `/dev/objetos`, `/dev/rolagem`, `/dev/rolagem-a` (estudo), `/dev/rolagem-b` (estudo), `/dev/rolagem-c` (estudo), `/dev/rolagem-d` (estudo), `/dev/rolagem-e` (estudo), `/dev/table`, `/dev/tecnico`, `/dev/tempo`, `/dev/vanguarda`, `/dev/vtt`.
- [vtt-dados-acoes] src/app/mesas/[campaignId]/vtt/_dados3d/RoladorDados.tsx:880 RoladorDados (export usado só em src/app/dev/*)
- [vtt-dados-acoes] src/app/mesas/[campaignId]/vtt/_dados3d/RoladorDados.tsx:888 RoladorClassico (só via RoladorDados)
- [vtt-dados-acoes] src/app/mesas/[campaignId]/vtt/_dados3d/RoladorDados.tsx:628 DiceTabs (.rv-dados-tabs)
- [vtt-dados-acoes] src/app/mesas/[campaignId]/vtt/_dados3d/RoladorDados.tsx:739 SeletorIdentidade
- [vtt-dados-acoes] src/app/mesas/[campaignId]/vtt/_dados3d/RoladorDados.tsx:717 CartaoIdentidade
- [vtt-dados-acoes] src/app/mesas/[campaignId]/vtt/_dados3d/RoladorDados.tsx:554 RupturaTest
- [vtt-dados-acoes] src/app/mesas/[campaignId]/vtt/_dados3d/RoladorDados.tsx:545 SemFicha
- [vtt-dados-acoes] src/app/mesas/[campaignId]/vtt/_dados3d/RoladorDados.tsx:540 ResultBanner
- [vtt-dados-acoes] src/app/mesas/[campaignId]/vtt/_dados3d/ResultadoRolagem.tsx:534 MolduraRolagem (único uso em RollResultModal, src/app/ficha/_console/panels/AuxModals.tsx:254, que não é renderizado)
- [vtt-dados-acoes] src/app/mesas/[campaignId]/vtt/_dados3d/ResultadoRolagem.tsx:150 Leitura (único uso em RollResultModal morto)
- [vtt-dados-acoes] src/app/mesas/[campaignId]/vtt/vtt.css:6757 .rv-ident-cartao/.rv-ident-gatilho/.rv-ident-face/.rv-ident-nome/.rv-ident-seta/.rv-ident-lista (só SeletorIdentidade morto)
- [vtt-dados-acoes] src/app/_design/vtt-chassi.css:276 .rv-dados-tabs (e vtt.css:6564; só DiceTabs morto)
- [vtt-dados-acoes] src/app/mesas/[campaignId]/vtt/_tema/janela-dados.css:10 .rv-rf-abas
- [vtt-dados-acoes] src/app/mesas/[campaignId]/vtt/_tema/janela-dados.css:17 .rv-rf-carregando
- [vtt-dados-acoes] src/app/mesas/[campaignId]/vtt/_tema/janela-dados.css:93 .rv-rf-paleta/.rv-rf-face/.rv-rf-face-nome
- [vtt-dados-acoes] src/app/mesas/[campaignId]/vtt/_tema/janela-dados.css:109 .rv-rf-pool/.rv-rf-pool-itens/.rv-rf-pool-dado
- [vtt-dados-acoes] src/app/mesas/[campaignId]/vtt/_tema/janela-dados.css:117 .rv-rf-limpar
- [vtt-dados-acoes] src/app/mesas/[campaignId]/vtt/_tema/janela-dados.css:124 .rv-rf-vazio-pool
- [vtt-dados-acoes] src/app/mesas/[campaignId]/vtt/_tema/janela-dados.css:125 .rv-rf-status
- [vtt-dados-acoes] src/app/mesas/[campaignId]/vtt/_tema/janela-dados.css:136 .rv-rf-comb
- [vtt-dados-acoes] src/app/mesas/[campaignId]/vtt/vtt.css:2700 .rv-forca-cheia
- [vtt-dados-acoes] src/app/mesas/[campaignId]/vtt/vtt.css:2728 .rup-mesa-arena
- [vtt-dados-acoes] src/app/_design/vtt-chassi.css:411 .rup-settle
- [vtt-dados-acoes] src/app/mesas/[campaignId]/vtt/_dados3d/seletor.css:47 .rv-seletor-opcao[data-com-descricao] (não usado pelo Select; só por PersonagensTab e MenuAncorado)
- [vtt-shell] src/app/mesas/[campaignId]/vtt/_shell/PainelAcaoToken.tsx:39 — PainelAcaoToken só é importado em src/app/dev (nenhum uso em produção); carrega a 3ª cópia do arrasto de janela (linha 259) e as classes pa-* de hud-base.css:487+
- [vtt-shell] src/app/mesas/[campaignId]/_shell/AbrirFicha.tsx:1 — módulo sem nenhum importador
- [vtt-shell] src/app/mesas/[campaignId]/vtt/_shell/PainelMedir.tsx:96 — componente PainelMedir não é renderizado em produção (VttClient importa só o tipo ModoMedicao; substituído por BarraMedir); classes jmed-* ficam mortas
- [vtt-shell] src/app/mesas/[campaignId]/vtt/_shell/PainelMarcar.tsx:116 — componente PainelMarcar não renderizado em produção (só tipos/constantes; substituído por BarraMarcar); jmar-* e jf-tile--alto (único uso) ficam mortos
- [vtt-shell] src/app/mesas/[campaignId]/vtt/_shell/PainelAnotacoes.tsx:113 — componente PainelAnotacoes não renderizado em produção (só PropsPainelAnotacoes; substituído por BarraAnotar); rv-anot-corpo/rv-anot-* da janela ficam mortos
- [vtt-shell] src/app/mesas/[campaignId]/vtt/vtt.css:300 — .rv-cena-chip / __rot / __nome (regras 300-323) só usadas em src/app/dev/estilos/GaleriaPalco.tsx
- [vtt-shell] src/app/mesas/[campaignId]/vtt/vtt.css:349 — .rv-fp.rv-tempo-janela, .rv-tempo-corpo e .rv-tempo-secao (349-352) sem uso no TSX
- [vtt-shell] src/app/mesas/[campaignId]/vtt/vtt.css:5368 — .rv-menu-mesa-nota sem uso
- [vtt-shell] src/app/mesas/[campaignId]/vtt/vtt.css:5347 — .rv-menu-mesa-item[data-por-vir] e .rv-menu-mesa-selo (5350): nenhum item de ITENS tem porVir
- [vtt-shell] src/app/mesas/[campaignId]/vtt/_shell/tempo/tempo-board.css:40 — .tb .atbtn, .tb .primary, .tb .ghost (40-48) e .tb .agenda-rol (57) sem uso em JanelaTempo
- [vtt-shell] src/app/mesas/[campaignId]/vtt/vtt.css:174 — regra vertical de .rv-ferramentas (174-202: max-height com :has de chips, .rv-ferramentas .rv-dica fixed) totalmente sobrescrita pela barra horizontal de trilha-compacta.css:217
- [vtt-shell] src/app/mesas/[campaignId]/vtt/VttClient.tsx:6376 — <span class=rv-dica> dentro de cada .rv-ferr-btn é escondido por trilha-compacta.css:233 (display:none) e substituído por .rv-ferr-tooltip
- [vtt-shell] src/app/mesas/[campaignId]/vtt/VttClient.tsx:6705 — MapPin, 'Cena' e separador do chip de cena são renderizados e escondidos por trilha-compacta.css:160
- [vtt-shell] src/app/mesas/[campaignId]/vtt/vtt.css:2372 — primeiro bloco de .rv-fp-tag (2372-2378) anulado pelo de 3124; idem .rv-fp-opcao (2160 vs 2851) e .rv-fp-obj (2362 vs 3137)
- [vtt-shell] src/app/mesas/[campaignId]/vtt/vtt.css:259 — cor de .rv-ferr-menu anulada pela regra forja da trilha-compacta.css:247
- [vtt-organizador] src/app/mesas/[campaignId]/vtt/_painel/janelas/organizador/organizador.css:176 — .og-texto (e ::placeholder na 177) sem uso no TSX (o corpo virou EditorBlocos)
- [vtt-organizador] src/app/mesas/[campaignId]/vtt/_painel/janelas/organizador/organizador.css:151 — .og-res[data-ativo] nunca aplicado
- [vtt-organizador] src/app/mesas/[campaignId]/vtt/_painel/janelas/organizador/handout/handout.css:7 — .og-hd .cat/.cat:hover/.cat.on (7–9) sem uso
- [vtt-organizador] src/app/mesas/[campaignId]/vtt/_painel/janelas/organizador/handout/handout.css:10 — .og-hd .row/.row:hover/.row.on (10–12) e .row.arr (73) sem uso
- [vtt-organizador] src/app/mesas/[campaignId]/vtt/_painel/janelas/organizador/handout/handout.css:18 — .og-hd .h2 .h3 .ul .ol .todo (18–28) sem uso
- [vtt-organizador] src/app/mesas/[campaignId]/vtt/_painel/janelas/organizador/handout/handout.css:31 — .og-hd .feito .tbl .div .cit .dest .rec .code (31–42) sem uso
- [vtt-organizador] src/app/mesas/[campaignId]/vtt/_painel/janelas/organizador/handout/handout.css:45 — .og-hd .men.morta sem uso
- [vtt-organizador] src/app/mesas/[campaignId]/vtt/_painel/janelas/organizador/handout/handout.css:50 — .og-hd .kbd, .sel, .gut (50–53) sem uso
- [vtt-organizador] src/app/mesas/[campaignId]/vtt/_painel/janelas/organizador/handout/PaginaHandout.tsx:252 — classe og-hd-carregando sem regra CSS
- [vtt-organizador] src/app/mesas/[campaignId]/vtt/_painel/janelas/organizador/editor/EditorBlocos.tsx:249 — classe og-ed-carregando sem regra CSS
- [vtt-organizador] src/app/mesas/[campaignId]/vtt/_painel/janelas/organizador/MencionadaEm.tsx:66 — classe og-mencionada sem regra CSS (também HandoutsDaSessao.tsx:38)
- [vtt-cenas-turnos] src/app/mesas/[campaignId]/vtt/vtt.css:296 — .rv-cena-chip/.rv-cena-chip__rot/__nome (296-323) sem uso em produção (só em src/app/dev)
- [vtt-cenas-turnos] src/app/mesas/[campaignId]/vtt/vtt.css:604 — .rv-rodadas-canto (--se/--sd/--ie/--id, 604-616) não renderizado por NucleoRodada
- [vtt-cenas-turnos] src/app/mesas/[campaignId]/vtt/vtt.css:631 — .rv-rodadas-janela (e @media 932) sem uso no TSX
- [vtt-cenas-turnos] src/app/mesas/[campaignId]/vtt/vtt.css:2574 — .rv-rodadas-iniciar/.rv-rodadas-encerrar sem uso no TSX
- [vtt-cenas-turnos] src/app/mesas/[campaignId]/vtt/vtt.css:3170 — .rv-rodadas-secao/.rv-rodadas-rotulo sem uso
- [vtt-cenas-turnos] src/app/mesas/[campaignId]/vtt/vtt.css:3187 — .rv-rodadas-modos/.rv-rodadas-lado/.rv-rodadas-modo-caixa/.rv-rodadas-modo-dica (3187-3330) do painel antigo; .rv-rodadas-modo colide com o selo do NucleoRodada
- [vtt-cenas-turnos] src/app/mesas/[campaignId]/vtt/vtt.css:3399 — .rv-rodadas-linha/.rv-rodadas-sigla/.rv-rodadas-mini/.rv-rodadas-olho (3399-3419) sem uso
- [vtt-cenas-turnos] src/app/mesas/[campaignId]/vtt/vtt.css:5853 — .rv-gav-folha-par sem uso
- [vtt-cenas-turnos] src/app/mesas/[campaignId]/vtt/vtt.css:6099 — bloco duplicado .rv-cena-jogador/.rv-cena-jogador-opcao/.rv-btn[data-tipo=reagrupar] (6099-6140) repete regras de 4981/5807/5798 com valores diferentes
- [vtt-cenas-turnos] src/app/mesas/[campaignId]/vtt/vtt.css:4266 — .rv-girando + @keyframes rv-girar duplicados (já em 2494)
- [vtt-cenas-turnos] src/app/mesas/[campaignId]/vtt/vtt.css:709 — .rv-faccao-conta e .rv-faccao-espinha (723) ficam display:none pela trilha-compacta.css:75 (efetivamente mortos no tema atual)
- [vtt-cenas-turnos] src/app/mesas/[campaignId]/vtt/_turnos/PainelRodadas.tsx:153 — ramo !ehNarrador de Configuracao inalcançável (VttClient.tsx:6976 só monta para narrador)
- [vtt-mapa] src/app/mesas/[campaignId]/vtt/_shell/PainelMedir.tsx:96 — função PainelMedir nunca renderizada (só tipos importados por BarrasContextuais/VttClient)
- [vtt-mapa] src/app/mesas/[campaignId]/vtt/_shell/PainelMarcar.tsx:116 — função PainelMarcar nunca renderizada (só constantes/tipos usados)
- [vtt-mapa] src/app/mesas/[campaignId]/vtt/_shell/PainelAnotacoes.tsx:85 — função PainelAnotacoes nunca renderizada (só tipos e rv-anot-passo usados)
- [vtt-mapa] src/app/mesas/[campaignId]/vtt/_tema/janela-medir-marcar.css:1 — folha inteira (jmed-*, jmar-*, jmm-*) só serve às janelas mortas; ainda importada em VttClient.tsx:178. Exceção: .jf-cor:focus-visible (linha 141) é a única regra de foco das amostras de cor
- [vtt-mapa] src/app/mesas/[campaignId]/vtt/_tema/janela-anotacoes-areas.css:6 — rv-anot-* (exceto rv-anot-passo:49, usado no menu de espessura) e todo o bloco rv-area-f/rv-area-ficha/rv-area-item-f/rv-area-sec/rv-area-faixa/rv-area-motivo (linhas 81-151) sem uso em TSX
- [vtt-mapa] src/app/mesas/[campaignId]/vtt/_tema/janela-mapa.css:77 — bloco jf-img-* (Imagens: jf-img-solta, jf-img-lista, jf-img-thumb, jf-img-acts, jf-imagens) sem uso
- [vtt-mapa] src/app/mesas/[campaignId]/vtt/_tema/janelas-f.css:138 — .jf-tile--alto usado só no PainelMarcar morto
- [vtt-mapa] src/app/mesas/[campaignId]/vtt/_tema/janela-dados.css:93 — rv-rf-paleta, rv-rf-face, rv-rf-pool, rv-rf-pool-dado, rv-rf-limpar sem uso em TSX
- [vtt-mapa] src/app/mesas/[campaignId]/vtt/vtt.css:1620 — painel antigo de anotações (.rv-anotacoes-painel, .rv-anotacoes-cores, .rv-anotacoes-titulo-controle, .rv-anotacoes-cor-custom) sem uso; só .rv-anotacoes-seletor tem 1 uso (no PainelAnotacoes morto)
- [vtt-mapa] src/app/mesas/[campaignId]/vtt/vtt.css:1765 — painel antigo de Áreas (.rv-area-tipo, .rv-area-tipos, .rv-area-campo e slider, .rv-area-lista, .rv-area-item, .rv-area-item-acoes, .rv-area-autoria, .rv-area-secao-cab, .rv-area-escolher-token, .rv-area-busca, .rv-area-rodape, .rv-area-corpo etc.) sem uso; idem a transcrição duplicada em vtt.css:3018
- [vtt-mapa] src/app/mesas/[campaignId]/vtt/vtt.css:538 — .rv-sub-btn, .rv-sub-sep, .rv-sub-num (submenu legado) sem uso; .rv-submenu/.rv-sub-info sobrevivem só na dica de arrasto
- [vtt-mapa] src/app/mesas/[campaignId]/vtt/vtt.css:2595 — .rv-fp-canto (4 regras) sem nenhum elemento no TSX; .rv-fp--f ainda o esconde (janelas-f.css:31)
- [vtt-mapa] src/app/mesas/[campaignId]/vtt/vtt.css:203 — regras base de .rv-ferr-btn/.rv-ferramentas sombreadas: tema forja está sempre ligado (useTemaVtt.ts, TEMA fixo) e trilha-compacta.css reposiciona o trilho; o cabeçalho de tema-forja.css ainda diz 'experimental ?tema=forja'
- [vtt-painel] src/app/mesas/[campaignId]/vtt/_painel/ui/primitivas.tsx:257 Acoes (sem uso; .pn-acoes em painel.css:443)
- [vtt-painel] src/app/mesas/[campaignId]/vtt/_painel/ui/primitivas.tsx:286 BarraRecurso (sem uso; .pn-recurso* em painel.css:454-466)
- [vtt-painel] src/app/mesas/[campaignId]/vtt/_painel/ui/primitivas.tsx:318 Pip (sem uso; .pn-pip em painel.css:468)
- [vtt-painel] src/app/mesas/[campaignId]/vtt/_painel/Estados.tsx:83 EstadoConectando (sem uso)
- [vtt-painel] src/app/mesas/[campaignId]/vtt/_painel/painel.css:2361-2490 bloco .rv-org-* (Organizador CONT-03, nenhum TSX usa)
- [vtt-painel] src/app/mesas/[campaignId]/vtt/_painel/painel.css:1505-1516 .rv-pn-chips/.rv-pn-chip (sem uso)
- [vtt-painel] src/app/mesas/[campaignId]/vtt/_painel/painel.css:1839 .rv-pn-detalhe-cab (sem uso)
- [vtt-painel] src/app/mesas/[campaignId]/vtt/_painel/painel.css:1849-1854 .rv-pn-bloco/.rv-pn-bullets (sem uso)
- [vtt-painel] src/app/mesas/[campaignId]/vtt/_painel/painel.css:1918-1926 .rv-fg-brackets (sem uso)
- [vtt-painel] src/app/mesas/[campaignId]/vtt/_painel/painel.css:1978 .rv-fg-lista-card/.rv-fg-lista-* (sem uso)
- [vtt-painel] src/app/mesas/[campaignId]/vtt/_painel/painel.css:2237 .rv-fg-pips/.rv-fg-pip (sem uso)
- [vtt-painel] src/app/mesas/[campaignId]/vtt/_painel/painel.css:2245 .rv-fg-emblema (sem uso)
- [vtt-painel] src/app/mesas/[campaignId]/vtt/_painel/painel.css:2254-2262 .rv-fg-tabs/.rv-fg-tab (sem uso)
- [vtt-painel] src/app/mesas/[campaignId]/vtt/_painel/painel.css:2264-2268 .rv-fg-linha-longa/.rv-fg-texto (sem uso)
- [vtt-painel] src/app/mesas/[campaignId]/vtt/_painel/painel.css:1211-1215 .pn-cartao-canto* (sem uso)
- [vtt-painel] src/app/mesas/[campaignId]/vtt/_painel/painel.css:1181-1199 .pn-cartao-pers* (sem uso)
- [vtt-painel] src/app/mesas/[campaignId]/vtt/_painel/painel.css:620,631 .pn-msg-face/.pn-msg-conta (sem uso)
- [vtt-painel] src/app/mesas/[campaignId]/vtt/_painel/painel.css:1425 .rv-pn-linha-busca .rv-pn-select (sem uso)
- [vtt-painel] src/app/mesas/[campaignId]/vtt/_painel/painel.css:2777 .pn-mk-trilha renderizada em MarcadorCard.tsx:84 mas escondida por display:none no chat
- [vtt-painel] src/app/mesas/[campaignId]/vtt/_painel/PainelVtt.tsx:571 ParticipantesTab em conteudoAba nunca renderiza (participantes não está em ABAS_ORDEM; só a janela via menu da mesa)
- [vtt-forja-compendio] src/app/mesas/[campaignId]/vtt/_forja/passos/Progressao.tsx:74 — corpo de Progressao (grade fj-prog, trilha, cartões, vertentes, perícias) é inalcançável: Forja.tsx:633 só renderiza <Progressao> quando !classeSlug || !etapas.length, e o componente retorna antes nesses casos (linhas 64-65)
- [vtt-forja-compendio] src/app/mesas/[campaignId]/vtt/_forja/forja.css:1307 — .fj-prog, .fj-prog-trilha*, .fj-prog__cartao/vertente/pericia/menos/saldo (até ~1410) só servem ao trecho morto acima
- [vtt-forja-compendio] src/app/mesas/[campaignId]/vtt/_forja/forja.css:596 — .fj-tracos__aba (substituída por .fj-segmentado)
- [vtt-forja-compendio] src/app/mesas/[campaignId]/vtt/_forja/forja.css:619 — .fj-traco__custo-btn (substituída por .fj-custo-seg; regras repetidas em 1236-1239)
- [vtt-forja-compendio] src/app/mesas/[campaignId]/vtt/_forja/forja.css:970 — .fj-detalhes__resumo e .fj-detalhes[open] (o <details> virou Panel em Trajetoria.tsx:157)
- [vtt-forja-compendio] src/app/mesas/[campaignId]/vtt/_forja/forja.css:590 — .fj-orcamentos/.fj-orcamento sem uso
- [vtt-forja-compendio] src/app/mesas/[campaignId]/vtt/_forja/forja.css:737 — .fj-vagas/.fj-vagas__pips sem uso
- [vtt-forja-compendio] src/app/mesas/[campaignId]/vtt/_forja/forja.css:1452 — .fj-evolucao__placa/__salto sem uso
- [vtt-forja-compendio] src/app/mesas/[campaignId]/vtt/_forja/forja.css:648 — .fj-lado__chips, .fj-lado__caminhos, .fj-lado__lista sem uso
- [vtt-forja-compendio] src/app/mesas/[campaignId]/vtt/_forja/forja.css:104 — .fj-hazard-a e keyframe fj-glitch/.fj-glitch sem uso
- [vtt-forja-compendio] src/app/mesas/[campaignId]/vtt/_compendio/compendio.css:150 — .fj-livro-destaque/__icone sem uso
- [vtt-forja-compendio] src/app/mesas/[campaignId]/vtt/_compendio/Blocos.tsx:96 — span .fj-codex-botao__varredura sem regra base (só :hover em compendio.css:309)
- [vtt-forja-compendio] src/app/mesas/[campaignId]/vtt/_forja/acervo/classesPrototipo.json:0 e vertentesPrototipo.json:0 — arquivos vazios
- [console-classe] src/app/ficha/_console/panels/ClassPanel.tsx:58 — caminho genérico .hc-panel nunca é alcançado: as 7 classes (ancora, cacador, combatente, face, infiltrador, tecnico, vanguarda) retornam antes nas linhas 51–57
- [console-classe] src/app/ficha/_console/panels/classe/ClassOperations.tsx:44 — ClassOperations só usado no caminho morto (ClassPanel.tsx:68)
- [console-classe] src/app/ficha/_console/panels/classe/SubclassCodex.tsx:12 — SubclassCodex só no caminho morto (ClassPanel.tsx:70)
- [console-classe] src/app/ficha/_console/panels/classe/ClassModules.tsx:70 — ClassModules só no caminho morto (ClassPanel.tsx:72)
- [console-classe] src/app/ficha/_console/panels/classe/GameRepertoire.tsx:27 — usado só por ClassModules/ClassOperations (mortos)
- [console-classe] src/app/ficha/_console/panels/classe/HuntingCompanionPanel.tsx:27 — HuntingCompanionCard/HuntingCompanionPanel só via ClassModules
- [console-classe] src/app/ficha/_console/panels/classe/MachineRoster.tsx:5 — só via ClassModules
- [console-classe] src/app/ficha/_console/panels/classe/TreatmentRoster.tsx:6 — só via ClassModules
- [console-classe] src/app/ficha/_console/panels/classe/WorkshopPanel.tsx:6 — só via ClassModules
- [console-classe] src/app/ficha/_console/panels/classe/ModulePlaybook.tsx:47 — só via ClassModules
- [console-classe] src/app/ficha/_console/panels/classe/classGame.css:1 — estilos .hc-* (importado em ClassPanel.tsx:29) sem DOM vivo
- [console-classe] src/app/ficha/_console/panels/classe/classPolish.css:1 — estilos .hc-* (154 regras .hc-panel) sem DOM vivo
- [console-classe] src/app/ficha/_console/panels/classe/classe.css:1 — importado em ClassPanel.tsx:28, só .hc-*
- [console-classe] src/app/ficha/_console/panels/classe/classModules.css:1, classSecondary.css:1, classOperations.css:1, subclassCodex.css:1, huntingCompanion.css:1 — CSS dos módulos mortos
- [console-classe] src/app/ficha/_console/panels/classe/painelClasse.tsx:12 — TextoRegra exportado é usado só como padrão interno e no Caçador (CacadorReticula.tsx:13); ok, não morto
- [console-ficha] src/app/ficha/_console/panels/AuxModals.tsx:254 — RollResultModal exportado e nunca importado (leva junto .rc-aux-defesa-aviso, data-testid console-roll-dados)
- [console-ficha] src/app/ficha/_console/panels/VitalsRow.tsx:343 — ramo variant='hud' de ResourceControls (rc-nres-row/rc-nres-btn/rc-nres-val/rc-nres-eye): ninguém passa variant='hud'
- [console-ficha] src/app/ficha/_console/CharacterConsole.tsx:525 — <DecoTop /> só renderiza para aba desconhecida (todas as abas estão na lista de exclusão); deco.tsx:18 e .rc-deco-top (console.css:451, 907) praticamente mortos
- [console-ficha] src/app/ficha/_console/panels/identidade/ClassWorkspace.tsx:1 — componente não importado em produção (só workspaces.json no /dev/identidade); workspace.css junto
- [console-ficha] src/app/ficha/_console/skillIcons.tsx:1 — não importado por ninguém; figmaSkillIcons.tsx só é importado por ele
- [console-ficha] src/app/_design/console.css:649 — .rc-grid (modo Painel removido) ainda medido em ConsoleWindow.tsx:138 e useConsoleWindow.ts
- [console-ficha] src/app/_design/console.css:468 — .rc-topbar-chip sem uso
- [console-ficha] src/app/_design/console.css:2458 — .rc-picker-status, .rc-picker-aplicar (2462), .rc-picker-vazio (2480) sem uso em TSX
- [console-ficha] src/app/_design/console.css:2502 — .rc-aux-dados, .rc-aux-dado, .rc-aux-total sem uso
- [console-ficha] src/app/_design/console.css:1213 — .rc-npr-pip, .rc-npr-defesa (1229), .rc-npr-btn (1276) sem uso (substituídos por .rc-acao-*)
- [console-ficha] src/app/_design/console.css:1373 — .rc-ncol-pip / .rc-colpip (1383) sem uso
- [console-ficha] src/app/_design/console.css:4850 — .rc-eq-vazio, .rc-eq-inner--leitura, .rc-eq-readout (4571), .rc-eq-nome, .rc-eq-equipar-txt sem uso (Equipamentos virou HUD)
- [console-ficha] src/app/_design/console.css:3216 — .rc-inv-stepper e .rc-inv-carteira-val / .rc-inv-qtd-rot sem uso
- [console-ficha] src/app/_design/console.css:5010 — .rc-loja ('PROVISÓRIO') sem uso
- [console-ficha] src/app/_design/console.css:1585 — regras base de .rc-tabrail-btn (borda/fundo/hover/active) inteiramente sobrescritas por .rc-tabrail .rc-tabrail-btn (1634)
- [console-ficha] src/app/_design/console.css:2078 — hover de .rc-pin vazio duplicado em 4404
- [areas-globais] src/app/mesas/_global/parts.tsx:14 RoleBadge (sem uso em produção)
- [areas-globais] src/app/mesas/_global/parts.tsx:24 OnlineTag
- [areas-globais] src/app/mesas/_global/parts.tsx:107 DecoTop
- [areas-globais] src/app/mesas/_global/parts.tsx:116 DecoBottom
- [areas-globais] src/app/mesas/_global/parts.tsx:125 PageHead
- [areas-globais] src/app/mesas/_global/parts.tsx:134 SectionHead
- [areas-globais] src/app/mesas/_global/GlobalShell.tsx:515 ModalCloseButton (.ra-iconbtn/.ra-modal-close)
- [areas-globais] src/app/_boundaries/TerminalDaMesa.tsx:17 TerminalDaMesa (guardado sem uso)
- [areas-globais] src/app/_design/auth.css:309 .rv-segmented / :313 .rv-seg-btn / :675 .rv-seg-indicador (abas antigas)
- [areas-globais] src/app/_design/auth.css:414 .rv-submit (+ --cyan :439, --amber :444, .rv-submit-glow :450)
- [areas-globais] src/app/_design/auth.css:274 .rv-badge / :285 .rv-title / :304 .rv-divider / :181 .rv-readings / :481 .rv-cmd-tag / :829 .rv-edge-light
- [areas-globais] src/app/_design/auth.css:655 .rv-join-reserva (+ --nome/--email, .rv-join-voltar--reserva :662)
- [areas-globais] src/app/_design/areaGlobal.css:51 .ra2-sidebar … :148 .ra2-toolbar/.ra2-secondary … :244 .ra2-panel (casca ra2 inteira) e :159-236 .ag-entrar/.ag-destaque/.ag-cartao/.ag-nova — 84 de 97 classes sem uso
- [areas-globais] src/app/_design/app.css:141 .ra2-shell/.ra2-main/.ra2-topbar/.ra2-page e :127 .ra-page-head, :128 .ra-section-head, :460 .ra-deco-*, :404 .ra-iconbtn — ~166 de 206 classes sem uso em TSX
- [areas-globais] src/app/_design/areaV1.css:202 .v1-tile, :209 .v1-idx, :243 .v1-texto-area, :93 .v1-sheen, :117 .v1-scan, :274 .vb-varre, :362 .v1-menu-cab/-nome/-mail, :67 .v1-logo, :249 .v1-eco, :189 .v1-flash, :190 .v1-carimbo, :200 .v1-gira, :72/74/76/78/80/170 variantes -b de animação
- [areas-globais] src/app/_design/mesa.css:208 .rm-header, :282 .rm-navrail*, :375 .rm-drawer-*, :760 .rm-turndock*, :820 .rm-session*, :611 .rm-pill, :601 .rm-empty, :749 .rm-skeleton-, :927 .rm-sr-only, :247 .rm-sync-alerta, :86 .rm-bg*, :116 .rm-deco-*
- [areas-globais] src/app/_design/vtt-chassi.css:488-567 .rv-jan/.rv-jan-top/.rv-jan-titulo/.rv-jan-btn/.rv-jan-corpo/.rv-jan-rodape (alias sem uso)
- [areas-globais] src/app/_design/vtt-chassi.css:389 .rup-clip / :393 .rup-clip-sm / :412 .rup-settle
- [areas-globais] src/app/_design/motion.css:540-597 .mo-boot--terminal e .mo-boot-terminal-* (variante terminal sem uso); :220 .mo-panel-in
- [areas-globais] src/app/globals.css:96 .rv-nav-link / :79 .ruptura-pulse
- [console-hud-inventario] src/app/ficha/_console/panels/hud/hud-base.css:157 .hx-opcao (sem uso em TSX)
- [console-hud-inventario] src/app/ficha/_console/panels/hud/hud-base.css:244 .hx-trilho-cat
- [console-hud-inventario] src/app/ficha/_console/panels/hud/hud-base.css:255 .hx-balcao-linha
- [console-hud-inventario] src/app/ficha/_console/panels/hud/hud-base.css:258 .hx-btn-carrinho
- [console-hud-inventario] src/app/ficha/_console/panels/hud/hud-base.css:240 .hx-btn-contorno
- [console-hud-inventario] src/app/ficha/_console/panels/hud/hud-base.css:261 .hx-limpar
- [console-hud-inventario] src/app/ficha/_console/panels/hud/hud-base.css:262 .hx-destino
- [console-hud-inventario] src/app/ficha/_console/panels/hud/hud-base.css:65 .hx-console*
- [console-hud-inventario] src/app/ficha/_console/panels/hud/hud-base.css:89 @keyframes hx-flash
- [console-hud-inventario] src/app/ficha/_console/panels/hud/hud-base.css:77 @keyframes hx-rollin
- [console-hud-inventario] src/app/ficha/_console/panels/hud/hud-base.css:163 primeira definição de .hx-busca (redefinida em 459)
- [console-hud-inventario] src/app/ficha/_console/panels/hud/hud-base.css:177 primeira definição de .hx-sub-linha (redefinida em 182)
- [console-hud-inventario] src/app/ficha/_console/panels/hud/hud-base.css:135 .hx-btn-acao (só usada por Btn, que tem 0 usos)
- [console-hud-inventario] src/app/ficha/_console/panels/hud/EquipamentoHud.tsx:562 componente Btn (0 usos)
- [console-hud-inventario] src/app/ficha/_console/panels/identidade/ClassWorkspace.tsx (não importado em produção; só /dev/identidade)
- [console-hud-inventario] src/app/ficha/_console/panels/identidade/workspace.css (só usado por ClassWorkspace)
- [console-hud-inventario] src/app/ficha/_console/panels/identidade/workspaces.json (só /dev/identidade)
- [console-hud-inventario] src/app/ficha/_console/panels/inventario/inventario-hud.css:223 .ih-cartao e filhas (quase morto: só quando fichaDe retorna null, InventarioHud.tsx:703)
- [transversal-comportamento] src/app/_design/motion.css:220 — .mo-panel-in definida e sem uso no TSX
- [transversal-comportamento] src/app/_design/motion.css:626 — .mo-scrim (véu com @starting-style) sem uso no TSX
- [transversal-comportamento] src/app/_design/app.css:644 — .ra-spin sem uso (0 ocorrências no TSX)
- [transversal-comportamento] src/app/_design/app.css:749 — .ra-toasts sem uso (toasts da conta usam .v1-toasts)
- [transversal-comportamento] src/app/_design/mesa.css:200 — .rm-shell-panel (drawer com @starting-style em mesa.css:1008) sem uso no TSX
- [transversal-comportamento] src/app/mesas/[campaignId]/vtt/_painel/Estados.tsx:83 — EstadoConectando exportado e nunca usado
- [transversal-comportamento] src/app/_design/usePresence.ts:48 — retorno 'visivel' (data-open) não é lido por nenhum dos 3 usos
- [transversal-layout-icones-copy] src/app/ficha/_console/skillIcons.tsx:37 — SKILL_ICONS exportado e nunca importado (o arquivo inteiro está sem uso)
- [transversal-layout-icones-copy] src/app/ficha/_console/figmaSkillIcons.tsx:6 — só é importado por skillIcons.tsx (morto em cadeia)
- [transversal-layout-icones-copy] src/app/_design/icons.tsx — 16 exports sem nenhum import: LogIn:92, ChevronRight:154, ChevronLeft:160, Menu:189, PanelLeftClose:197, PanelLeftOpen:205, Clock:273, Activity:280, ScrollText:300, Monitor:318, Zap:326, Shield:332, Swords:345, Backpack:359, Store:368, Settings:377
- [transversal-layout-icones-copy] src/app/mesas/[campaignId]/vtt/vtt.css:2473 — @media (max-width:1360px) .rv-fp{width:296px} nunca vence (.rv-fp{width:400px} em vtt.css:3465 vem depois com a mesma especificidade, e .rv-fp.rv-fp--f fixa 420px)
- [transversal-layout-icones-copy] src/app/mesas/[campaignId]/vtt/vtt.css:2476 — @media (max-width:1100px) .rv-fp{width:min(280px,…)} pelo mesmo motivo
- [transversal-layout-icones-copy] src/app/mesas/[campaignId]/vtt/vtt.css:4266 — .rv-girando redeclarada (idêntica à de vtt.css:2494)

## Como regerar

```bash
npx tsx scripts/dev/inventario-ui.mjs            # varre o código, captura tudo, regera este arquivo
npx tsx scripts/dev/inventario-ui.mjs varrer     # só o código
npx tsx scripts/dev/inventario-ui.mjs capturar --falhas
npx tsx scripts/dev/inventario-ui.mjs conferir   # sai com erro se alguma variante estiver sem campo ou sem captura
```

Precisa do servidor local de pé (`BASE_URL`, padrão http://localhost:3000) e do `.env.local`. O script cria e apaga sozinho as contas (narrador, jogador, admin) e as mesas de fixture (prefixo `zz_e2e_inventario`). Cada rodada grava um resumo em `historico/` e escreve `mudancas.json` — a aba **Mudanças** mostra o que mudou desde a rodada anterior. Novas peças entram editando `inventario.json` (uma entrada por variante, com `captura`); o script remede o resto.
