---
name: ruptura-componentes
description: Qual peça de interface usar no Ruptura VTT e onde ela mora (botão, switch, slider, dica, aviso, janela, modal, menu, campo, chip, ícone, barra de rolagem, estado vazio). Use sempre que for criar, trocar ou corrigir qualquer controle, janela, botão, tooltip, mensagem de erro ou CSS de tela no Ruptura, mesmo num ajuste pequeno, e quando a autora disser que algo "tá usando componente antigo", "não parece do VTT" ou pedir para padronizar. Leia antes de escrever um <button>, <input>, <select>, title=, z-index ou keydown de Esc.
---

# Componentes do Ruptura

O Ruptura já tem uma peça para quase todo controle. O erro que mais se repete é desenhar outra, ou copiar uma antiga porque estava na tela que vai ser substituída. Esta skill diz qual é a atual. A aparência e o gosto estão na skill `ruptura-design`. Regras do jogo e lore têm como fonte o Notion, nunca este projeto.

## Antes de criar um controle

1. Ache o papel dele na tabela abaixo e abra o arquivo indicado. O comentário no topo traz as opções e os motivos; esta skill só aponta.
2. Não está na tabela? Busque por **nome e por classe**, em português e inglês (`Switch`, `Chave`, `Seletor`, `rv-`, `jf-`, `og-`, `pt-`, `hx-`). Buscar só por atributo ARIA já deixou passar o switch.
3. Olhe a tela vizinha **mais recente** da mesma família, não a que está sendo trocada. `git log -3 --format='%ad %s' --date=short -- <arquivo>` mostra qual é nova.
4. Não existe mesmo? Estenda a peça mais próxima com uma variante. Se for desenho novo, ele passa antes pela aprovação descrita em `ruptura-design`.

## Qual peça usar

Todas estão montadas em `/dev/componentes`.

**Canto reto.** Caixa, campo, opção e botão têm os quatro cantos retos. Dois cantos opostos cortados são a marca de peça antiga: a regra geral que fazia isso saiu de `vtt-chassi.css` em 31/12/2026, e não deve voltar numa folha própria. Estar em uso não prova que uma peça é atual; quando a autora disser que uma é velha, ela é, e a troca vai nas telas e nesta tabela.

| Preciso de | Use | Onde |
|---|---|---|
| Botão | classe `.botao` e variantes | `src/styles/botoes.css`, prévia em `/dev/botoes` |
| Botão de rolar dado | `BotaoDeRolar` (segurar carrega a força) | `src/features/vtt/combate/mao.tsx` |
| Liga/desliga | `SwitchVtt` (`quadrado` nas ferramentas) | `src/features/campanhas/global/SwitchVtt.tsx` |
| Slider | `label.jf-faixa` + `--jf-p` | `src/features/vtt/tema/janelas-f.css`; exemplo em `painel/ImagensTab.tsx` |
| Escolha entre poucas opções | `Opcoes`; na ferramenta do mapa, `.jf-tile` | `src/features/vtt/painel/ui/Opcoes.tsx` |
| Campo de texto | classe `.campo` | `src/styles/campo.css` |
| Lista longa de opções | lista que rola, sem botão de "outras" | `src/features/vtt/combate/ListaDePericias.tsx` |
| Cor | `SeletorCor` | `src/components/ui/SeletorCor.tsx` |
| Dica (tooltip) | `useDicaPortal` | `src/features/vtt/painel/ui/DicaPortal.tsx` |
| Recusa, falha, estado da mesa | `avisar(frase)` ou `Aviso` em `AvisosNoTopo` | `src/components/ui/` |
| Vazio, carregando, erro de leitura | `EstadoVazio` (ícone, título, frase), `EsqueletoLista`, `EstadoErro` | `src/features/vtt/painel/Estados.tsx` |
| Menu do botão direito | `MenuContextual` | `src/features/vtt/shell/MenuContextual.tsx` |
| Menu preso a um botão, no lugar de `<select>` | `MenuAncorado` | `src/features/vtt/painel/ui/MenuAncorado.tsx` |
| Pedir um texto ou confirmar | `DialogoTexto`, `DialogoConfirmar` | `src/features/vtt/painel/ui/Dialogo.tsx` |
| Janela | depende da família: veja abaixo | |
| Esc, foco e Tab de algo que abre por cima | `useCamada`; em trecho condicional, `CamadaModal` | `src/hooks/camadas.ts`, `src/components/ui/CamadaModal.tsx` |
| Animação de saída | `usePresence` | `src/hooks/usePresence.ts` |
| Enter que confirma | `ehEnter` (respeita acento em composição) | `src/components/ui/teclado.ts` |
| Ícone de interface | Lucide (`lucide-react`) | |
| Ícone de item, arma, armadura | `ItemCategoryIcon` e `FilledIcon` | `src/components/icons/` |
| Avatar de conta, moldura de token, logotipo | `AvatarUsuario`, `MolduraToken`, `MarcaRuptura` | `src/components/ui/` |
| Magista escolhendo o dado de Sobrecarga | `useEscolhaDoDado` + `FaixaDoDado` | `src/features/vtt/combate/useEscolhaDoDado.tsx` |

## Botões

`.botao` sozinho é o soft de 42px. Escolha pelo papel, não pela aparência:

| Tipo | Papel |
|---|---|
| `--solid` | a decisão principal da tela; um por tela. Num fluxo em passos, só quando já dá para concluir |
| soft (sem classe) | confirma a ação de uma janela; `--tonal` põe o texto na cor |
| `--outline` | ação dentro de uma aba, e o Cancelar |
| `--ghost` | ação discreta |

- **Cor diz algo ou é neutra.** `--vermelho` é perigo, `--laranja` é Surto, Ruptura ou escolhido, ciano é o padrão. Na ficha, o comum é `--neutro`. Neutro no Ruptura é azulado e petróleo, nunca cinza. Outra cor: `--botao-cor` no elemento.
- **Tamanhos:** `--m` (36px), `--p` (30px), `--icone`, `--largo` (sozinho na linha). Botões lado a lado têm o mesmo tamanho.
- **Sobre o mapa ou uma arte:** `--sobre`, que dá fundo opaco.
- Carregando é `aria-busy="true"`. Não escreva hover, foco nem `:disabled` por fora.
- Sem tecla de atalho escrita dentro do botão.
- Não são `.botao`: abas, cartões, chips, − / +, o X de fechar e links de texto.

```tsx
<button type="button" className="botao botao--neutro botao--outline botao--m" onClick={cancelar}>Cancelar</button>
<button type="button" className="botao botao--vermelho botao--m" disabled={ocupado} onClick={remover}>Remover</button>
```

## Janelas: descubra a família primeiro

Cada lugar da mesa tem uma moldura. Misturar as famílias é o que faz uma janela "parecer antiga".

| Onde abre | Moldura | Escolha | Campo |
|---|---|---|---|
| Menu da mesa (Configurações, Participantes, Organizador) | `.og-fundo` > `.og.og-ch` > `.og-casco.og-ch` > `.og-janela-cab` | `Opcoes` | `.campo` |
| Ferramenta do mapa (medir, áreas, objetos…) | `JanelaFerramenta` | `.jf-tile` | ver `janelas-f.css` |
| Cartão, menu e faixa do combate e do mapa | `Caixa`, `Cabecalho`, `Linha` de `combate/Cartao.tsx` | `.seg` com `aria-pressed` | `.campo` |
| Ficha do personagem | `JanelaFicha`, sobre `ModalFichaHud` | ver a janela vizinha | |

- Família `og`: o modelo atual é `painel/janelas/configuracoes/JanelaConfiguracoes.tsx`. Importe `organizador.css` e `participantes.css`, e não recrie os valores. Rótulo é `.og-tag`; fechar é `.og-quad`.
- As classes do combate só valem dentro de um ancestral `.cbt`.
- `JanelaInterna` (`pn-jan`) ainda sustenta janelas existentes. Não comece uma janela nova por ela.
- Ajuste pedido para a mesa não muda a janela da ficha, e vice-versa. Se a peça é compartilhada, diga o que mais muda antes de mexer.

## Dicas

- `useDicaPortal(texto, { frase: true })` para texto corrido; sem `frase`, sai como etiqueta em caixa alta. `noInicio` alinha com o começo do alvo. Fora de janela, dentro de caixa que rola, existe `useDicaFlutuante`.
- Nada de balão próprio nem de contar com o `title`: o balão nativo é desligado no app inteiro (`SemDicaNativa`).
- O balão é sempre opaco. Se um botão com dica fica apagado, apague os filhos, nunca o botão com `opacity`: ela atravessa para o balão.

## Avisos

- O que a mesa recusou ou não conseguiu fazer: `avisar("Frase.")`. Sai no topo, por cima de tudo, e some sozinho.
- Estado que dura (pausa, sem conexão): `<Aviso tom rotulo>` como filho de `AvisosNoTopo`.
- Falha de **leitura** fica no lugar do conteúdo que não veio: `EstadoErro`, com "Tentar de novo". Vazio dentro de uma seção pequena é só uma frase, sem o hexágono.
- Nada de pílula arredondada, aviso no rodapé ou caixa vermelha dentro da janela.

## Regras de CSS que quebram fácil

- **Rolagem:** o desenho é único, em `src/styles/rolagem.css`. Não escreva `::-webkit-scrollbar`, `scrollbar-color` nem `scrollbar-width: thin`: no Chrome, as duas últimas desligam o desenho. Mude só `--rolagem-*`. A área que rola leva `scrollbar-gutter: stable`, e a margem direita desconta 10px.
- **Fontes:** `var(--font-oxanium)` em título e botão, `var(--font-corpo)` em texto, `var(--font-mono)` em rótulo e número técnico. O nome literal (`"Oxanium"`) não resolve com `next/font`.
- **Portal:** o que sai para o `document.body` perde as variáveis do pai. Leve a classe de escopo junto (`rc-cursor-scope`, `cbt`, `og`).
- **Botão que não obedece à classe:** as folhas têm resets com escopo (`.rm-root button`, `:where(.og) button`, `.cbt .u`). Aumente a especificidade no módulo, em vez de `!important` ou de mudar a folha compartilhada.
- **Movimento:** use `--mo-*` de `src/styles/motion.css` onde o escopo existe.

## Antes de entregar

Rode a conferência, que lê só as linhas acrescentadas no trabalho atual:

```bash
node .claude/skills/ruptura-componentes/scripts/conferir.mjs
```

Ela aponta peça nativa, barra de rolagem própria, letra pequena demais e afins. É uma pista, não uma trava: há exceções legítimas, como a própria implementação da peça. Para conferir um commit, passe `--commit <hash>`.

Ao criar ou aposentar uma peça, atualize a tabela desta skill e a página `src/app/dev/componentes` no mesmo trabalho.
