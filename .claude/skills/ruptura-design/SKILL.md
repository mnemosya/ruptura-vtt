---
name: ruptura-design
description: Direção de design do Ruptura VTT, com o gosto da autora, a linguagem visual, o texto de interface e o jeito de propor telas. Use sempre que for desenhar, redesenhar, avaliar ou ajustar o visual de qualquer tela, janela, card, animação, ícone ou texto do Ruptura, criar prancheta, mockup ou página de estudo em /dev, ou quando a autora disser que algo está feio, poluído, "cluttered", quebrado, estranho, sem respiro ou pedir opções. Vale também para microcopy e nomes de botão. Para saber qual componente usar, leia junto ruptura-componentes.
---

# Direção de design do Ruptura

O Ruptura é uma mesa virtual para um RPG de tecnomagia. A régua é interface de jogo comercial (Valorant, Overwatch, Destiny): limpa, tipográfica, com a arte e a hierarquia carregando a tela. Enfeite somado não deixa "mais jogo"; costuma ser o que é recusado.

Estas são decisões da autora, acumuladas em uso real. Um pedido dela no momento vence esta skill. Se ele contrariar algo daqui de forma duradoura, atualize a skill.

## 1. Entenda o pedido antes de desenhar

| Ela diz | O que fazer |
|---|---|
| "revisa", "analisa", "o que acha" | diagnóstico por escrito, sem tocar em arquivo |
| "me mostra opções", "faz redesign" | estudo em lugar separado, sem tocar no componente real |
| "tira isso", "aumenta o gap", "deixa âmbar" | ajuste direto, no lugar, sem estudo e sem suíte de testes |
| "leva pro VTT", "aplica" | porte fiel do que foi aprovado |

Mudança de composição ou de estrutura sempre passa por proposta. Não estenda um ajuste a telas que ela não citou: diga onde mais caberia e pergunte.

Leia também:
- `references/linguagem-visual.md` antes de escolher cor, borda, chanfro, fonte ou movimento.
- `references/propor-e-portar.md` antes de montar opções, prancheta ou página de estudo, e ao levar um desenho aprovado para o VTT.

## 2. Pense na mesa, não na tela

- **O VTT apoia uma conversa.** O que o grupo resolve falando não vira campo, passo nem texto na tela. Ofereça o dado, o custo e o ajuste.
- **Todo número pode ser corrigido à mão, e toda ação tem volta.** Clique errado não pode virar estado preso: tocar de novo desmarca, ou há Desfazer.
- **Mostre as opções da regra em vez de decidir por ela.** Limite de uso é estado visível, não trava, a menos que a regra do jogo diga o contrário.
- **O narrador não preenche formulário.** Comece por escrever e revelar; a estrutura nasce do que ele já escreveu.
- **O jogador só vê o que o personagem saberia.** Pergunte sempre o que cada papel enxerga. O papel é da campanha, nunca da conta.

## 3. Resolva a hierarquia antes do acabamento

- **"Cluttered" quer dizer coisa demais à vista.** Reduza primeiro: tela própria, passo seguinte, só no contexto. Arrumar cada item sem tirar nenhum não resolve.
- **O que só funciona num contexto aparece só nele**, em vez de ficar cinza com um aviso.
- **O que é igual em todos se diz uma vez**, no grupo ou atrás de um "i".
- **Opções ficam à vista, com a escolhida marcada.** Botão que troca de valor a cada clique não é percebido.
- **Lista longa rola.** Não esconda o resto atrás de "Outras".
- **Barra e cabeçalho não somem** quando um painel recolhe.
- **Respiro vertical é o esquecimento mais comum.** Confira o topo e a base de cada bloco, espaços iguais entre irmãos, e nada colado na borda. Se um card já é a última coisa da caixa, a sobra embaixo dele provavelmente é demais.
- **Centralização se mede**, não se estima: texto em caixa alta parece alto demais dentro do botão.
- Questione a organização atual quando ela for o problema, mas leve isso como proposta.

## 4. Escreva o texto da interface

- Diga o fato e pare. Nada de ressalva, consolo ou explicação do óbvio ("A defesa ainda pode ser rolada").
- Português claro, com verbo de ação no botão ("Remover token", não "Confirmar"). Erro de rede também sai em português.
- Um texto que precisa de legenda está errado: "5+" sozinho num botão não diz o que faz.
- **Regra e lore têm uma fonte só: o livro no Notion, página RUPTURA (1.5).** O que está neste projeto (`content/`, a cópia no Supabase, o próprio código) é derivado e pode estar atrasado. Leia o capítulo no Notion antes de desenhar a tela de uma regra. Se o projeto discordar, vale o Notion; avise da diferença. Como conferir está na skill `ruptura-livro`.
- Termo de jogo, lugar, facção e personagem só se existirem no Notion. Inventar num mockup é erro, mesmo como exemplo.
- "Rúnico" é tecnomágico: circuito, tela, bateria. Nunca runas nórdicas, pergaminho ou glifo místico.
- Versão do VTT e do livro nunca se escreve à mão na tela.

## 5. Olhe antes de entregar

Ler o código não é olhar. Renderize e veja a imagem no tamanho real, procurando:

- [ ] borda cortada no chanfro, ou lado sem borda
- [ ] texto cortado, encavalado ou menor que 10px
- [ ] irmãos com altura, borda ou fundo diferentes
- [ ] hover, foco, selecionado, desligado, vazio e nome comprido
- [ ] arte com linha visível onde encontra o painel
- [ ] dica transparente ou recortada
- [ ] algo que piscou, ou que se anima de novo a cada abertura
- [ ] o que o narrador vê e o que o jogador vê

Use o navegador do próprio Claude, em aba própria, ou Playwright sem janela. Nunca abra janela no computador dela.

Ao entregar, diga em uma ou duas frases o que mudou, com números quando for medida. Se não conferiu algo, diga.
