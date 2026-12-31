# Linguagem visual

Os valores vivos estão no código. Quando esta página e o código discordarem, vale o código.

## Cor

| Papel | Cor |
|---|---|
| Estrutura, interação, padrão | ciano `#00d4ff` |
| Destaque, atenção, Surto, Ruptura | âmbar `#ff8a1f` |
| Perigo, dano, falta | vermelho `#ff5f74` |
| Texto forte / corrido / apagado | `#eaf6ff` / `#b8d8e8` / `#7f95b3` |
| Gelo, para acender | `#cfeff4` |
| Fundos | `#06121c`, `#081925`, `#0c1f2b` |
| Fio e borda suave | `#1a3a4b` |

- **Cor precisa dizer algo.** O comum é neutro. Se tudo é ciano, nada se destaca.
- **Neutro não é cinza.** É azulado parado e petróleo com texto gelo aceso. Escurecer um botão claro até virar cinza é erro.
- O acento segue o tema de onde a peça vive: classe, Vertente, item ou janela. Não traga o âmbar de outra área.
- O tipo de um evento se distingue por espinha, rótulo e ícone, não por um fundo inteiro colorido.
- Cor nunca é o único sinal: há texto, ícone ou traço junto.

## Borda e canto

- **Borda suave.** Contorno forte em volta de tudo pesa; prefira o fio `#1a3a4b` e deixe o ícone ou o nome carregar a cor. A borda fica na mesma matiz da peça, nunca branca.
- Canto reto. Avatar é redondo. Aviso, chip e painel não são arredondados.
- **Chanfro:** um canto só, o de cima à direita, nas janelas da ficha e no botão solid. Dois cantos opostos cortados leem como peça velha; não use em desenho novo. Ainda há alguns em janelas já aprovadas (moldura `og`, faixa do combate, gaveta do Montar): não os copie.
- `clip-path` corta `border` e `box-shadow` na diagonal. Faça a borda em duas camadas: a de trás na cor da borda, a da frente recuada 1px com o mesmo recorte. Não resolva tirando o chanfro.

## Estados

- **Hover muda de leve a borda e o fundo**, sem trocar a cor do texto nem encher a peça. Tudo o que é clicável tem hover; o que não é, não tem.
- **Opção selecionada tem o mesmo visual do hover**: junte `[aria-pressed="true"]` à regra do `:hover`. Aba ativa é outra coisa: segue o desenho das abas vizinhas.
- O hover que levanta 2px na barra de ferramentas é decisão dela. Não tire em nome de "menos movimento".
- Falta de recurso (PA, munição) aparece como custo cortado ou ícone apagado com traço, sem travar.
- Desligado é por cor, não por `opacity` em quem tem dica.

## Tipografia e ícones

- Oxanium em título e botão, caixa alta com espaçamento. Exo 2 no texto. JetBrains Mono em rótulo e número técnico.
- 10px é o piso para rótulo; texto que se lê tem 13px ou mais.
- Ícone de interface é Lucide. Leia o traçado em `node_modules/lucide-react/dist/esm/icons/`, nunca desenhe de memória. Desenho próprio só sem bom equivalente, e avisando.
- O mesmo conceito usa o mesmo ícone em todo lugar.

## Arte

- Texto fica sobre material sólido, não sobre a cena. A arte vai contida num recorte ou janela.
- Arte em painel translúcido some com `mask-image` em vários pontos; véu que termina em cor sólida deixa uma linha.
- Card destacado põe a tinta por cima do mesmo vidro dos irmãos, para não ficar mais transparente que eles.

## Movimento

- Interface abaixo de 300ms, com saída mais curta que a entrada. Curva que desacelera; sem `ease-in`.
- Anime `transform` e `opacity`. Cascata curta, que fecha em cerca de 300ms.
- Movimento comunica direção ou causa. O que já estava lá não reaparece animado a cada abertura, e nada fica piscando para chamar atenção.
- No combate, o efeito acompanha o acontecimento: impacto, depois número, depois etiqueta, com tempo para ler.
- Zoom de imagem é lento e não mexe em brilho nem saturação.
- Respeite `prefers-reduced-motion`.

## Já recusado, não proponha de novo

- Moldura física: chassi, parafuso, cartucho, LED, pinos. "Diegético" aqui é a linguagem do mundo, não um aparelho desenhado.
- Enfeite de HUD empilhado no login: miras, `01 //`, matriz de pontos, microtexto vertical.
- Pílula arredondada para erro ou aviso.
- Degradê ou brilho na espinha dos cards do chat.
- Botão que enche de baixo para cima no hover.
- Compêndio com cara de site de documentação. Ele é pensado como livro digital.
