# Guia da revisão do livro RUPTURA 1.5

Leia este guia inteiro antes de começar. Ele junta o método da autora, o jeito de trabalhar com ela e o que as revisões dos capítulos 23. ARSENAL, 24. UTILIDADES, 25. TRAJES E MOBILIDADE, 26. ESCALPOS, 27. MÁQUINAS AUTÔNOMAS, 28. FARMÁCIA E VERTINAS e 29. BENS E SERVIÇOS ensinaram (28/12/2026). O modelo de entrega são os md em `docs/revisao-livro/`; os mais recentes estão em `bens-e-servicos/`.

## 1. O que é o trabalho

Revisar um capítulo do livro RUPTURA 1.5, que está no Notion, em três frentes ao mesmo tempo: redação editorial, design mecânico e consulta em mesa. O livro inteiro deve parecer escrito pela mesma pessoa.

- Página-mãe (lista os capítulos): https://app.notion.com/p/41d0a13635528095b961fe3c5a8e57bc
- O Notion é a fonte de verdade. `content/` e o Supabase estão atrasados. Use só páginas da RUPTURA (1.5); a busca devolve cópias 1.1, 1.2 e páginas pessoais com regras diferentes.
- **Não edite o Notion.** A entrega é um md por rodada em `docs/revisao-livro/<capitulo>/`. A aplicação no Notion acontece depois, em outra sessão, só com autorização dela, preservando estrutura, formatação e ilustrações.
- Responda sempre em português do Brasil.

## 2. Método

### Redação

- Direta, voz ativa, segunda pessoa, afirmativa.
- Corte o que a regra geral já cobre. Mantenha uma ressalva só quando ela resolve uma ambiguidade real. A medida do corte está na seção 10.
- Concisão sem perder precisão mecânica.
- Ordem de uma característica: quando usar → o que faz → como resolve → quanto dura → limitações.
- Progressões em tabela.

### Convenções

- Títulos em CAIXA ALTA.
- Custo junto da ação: `Atacar 2 PA`.
- **+1 de vantagem** e **–1 de desvantagem**, em negrito.
- Dano e cura com dados, também em negrito: **+1d6 de dano cortante**, **1d6 + 2 PV**. Vale no texto e nas células de efeito das tabelas. O campo "Dano:" das armas e as colunas que só trazem o dado ficam sem negrito.
- Cada campo do rodapé (Uso, Alcance, Usos, Espaços, Raridade, Preço) é um parágrafo próprio. Nada de Shift+Enter, que o fetch mostra como `<br />`.
- Distâncias em metros inteiros: 10 m.
- "Uma vez por rodada", por extenso.
- Dados: +1d4.
- Perícias, Atributos, Condições e ações em código: `Pontaria`, `Corpo`, `Envenenado`, `Mirar`.

### Crivo mecânico

Para cada item ou característica, pergunte: identidade, utilidade, progressão, sinergia, economia de ações, frequência, custo de oportunidade, sobreposição, complexidade, balanceamento. Questione o que só concede o que a regra geral já permite, a opção dominada por outra, e o preço ou porte que não bate com a entrega.

### Tipos de alteração

Diga sempre se a alteração é editorial, mecânica ou estrutural. Nunca mude o funcionamento em silêncio.

## 3. Fluxo de uma rodada

1. Leia o capítulo inteiro no Notion e guarde uma cópia no scratchpad. Página grande vem em arquivo: extraia o texto com `jq`.
2. Divida em rodadas por seção (o Arsenal teve oito).
3. Antes de propor, leia as regras de que a seção depende (ver a seção 6).
4. Apresente a rodada no chat, item por item: **Antes**, **Depois** e, só onde merece, uma linha de comentário. Mudança de regra vai separada, no fim, com o que muda na mesa.
5. Ela responde copiando trechos seus e escrevendo depois de `->`. O que vem depois de `->` é a observação dela.
6. Quando ela fechar a rodada, marque o md como aprovado, envie com `SendUserFile` e siga para a próxima.

### Formato do md

```
### N. Título

ATUAL

(bloco de código com o texto literal da página)

NOVO

(bloco de código com o texto novo)
```

- O ATUAL é cópia palavra por palavra do Notion, com a marcação que o fetch devolve (`<b>`, `<code>`, `<mention>`, tabelas), para a sessão que aplica achar o trecho.
- Cabeçalho com a data em que o texto foi conferido com o Notion.
- Gere o md por script e valide que cada bloco ATUAL existe na cópia da página. No Arsenal isso pegou erros de cópia e uma edição que ela fez na página no meio do trabalho.
- Se o bloco contém uma cerca de código, use quatro crases por fora.
- No fim do md, uma seção "Para outros capítulos" com o que a rodada obriga a mudar fora dali.

## 4. Como trabalhar com a autora

- **Silêncio é aprovação.** Proposta que ela vê e não contesta entra no md como aprovada. Vale para o que já passou. Só o Notion exige autorização expressa.
- **Não diga "não conheço X" nem "não li Y".** Se a conta depende de um número (PV, renda, MIT, CD), leia no Notion antes de responder. Ela cobra isso.
- **Recomende.** Quando ela pergunta "o que sugere?", responda com uma proposta única e pronta, não com um leque de opções.
- **"Tem certeza?" é para reabrir.** Refaça a conta de verdade; nas vezes em que ela perguntou, havia algo a mudar.
- **Corte pelo olhar de quem consulta.** Quem lê um item isolado não leu o resto do capítulo. Antes de tirar uma frase, pergunte se a ficha fica melhor ou pior para essa pessoa.
- **Preserve a identidade.** Antes de "consertar" uma mecânica, descubra se ela é a identidade da família ou do item. A Rajada com dano extra das Striker é; a proposta de enfraquecê-la foi retirada.
- **Fique no assunto dela.** Se ela está discutindo um item, não desvie para outro.
- **Nomes de regra são dela.** Não renomeie propriedade, módulo ou Perícia por conta própria. Se o nome precisa mudar, ofereça opções e deixe ela escolher.
- **Decisão de regra é dela; decisão técnica é sua.** Não pergunte como gerar o md, que ferramenta usar ou em que ordem ler.
- **Ela escreve rápido e curto.** Leia o `->` com atenção e responda só o que foi perguntado.

## 5. Erros já cometidos, para não repetir

- Avaliar dano sem olhar PV e MIT. Um +1d6 parece pequeno e não é, com 12 a 18 PV.
- Tirar uma frase da abertura sem conferir se a tabela já traz a informação. Confira primeiro e diga isso a ela.
- Propor regra que usa uma ação fora da definição dela. `Resistir` só vale contra deslocar, derrubar, arrastar ou imobilizar; para veneno, frio ou choque, o teste é de `Vigor`.
- Supor que teste de Perícia gasta Reação. Não gasta; só as ações defensivas gastam.
- Deixar tabela e ficha do mesmo item com valores diferentes. Confira as duas sempre.
- Confiar em trecho de busca. A busca do Notion devolve pedaços e versões antigas; leia a página inteira.
- Olhar um item sozinho. Compare sempre com o item vizinho (mesmo preço, mesma função) e com a característica de Classe que combina com ele.

## 6. O sistema, em números (conferido em 27/12/2026)

Confira de novo se a página foi editada; estes valores servem para fazer conta sem reler tudo.

- **Teste (cap. 11):** 1d10 + Atributo + Perícia + modificadores. Vantagem e desvantagem são +1 e –1 fixos, que se somam. Crítico: margem de +7, dá +1 dado de dano. Sucesso limitado: –1 no dano.
- **Atributos:** 0 a 5 (máximo 3 na criação). **Perícias:** máximo 3 (Ranks F a D), 4 (C e B), 5 (A em diante).
- **Perícias (cap. 12):** 23. `Pontaria` é a única de ataque à distância. `Precisão` e `Balística` deixaram de existir como Perícia em 27/12/2026; a propriedade de arma Precisão continua.
- **PV:** Combatente 13 + `Corpo`; Face 10 + `Corpo`. Não cresce com o Rank: de 12 a 18. Os adversários seguem a mesma escala.
- **PA (cap. 09):** 3 (F a D), 4 (C a A), 5 (S e S+).
- **Reações:** `Mente` + 1. Ação defensiva sem Reação: –2.
- **Dano e proteção (cap. 14):** a MIT subtrai do dano e perde 1 por impacto, por Região. Físico é reduzido por Proteção Física ou Híbrida; energético, por Energética ou Híbrida; ácido desgasta 2 de MIT; tóxico ignora MIT e escudos; psíquico ignora tudo. Dano em área atinge o Tronco. Escudo com 0 PD não dá cobertura.
- **Combate (cap. 21):** mapa hexagonal de 1 m; cone de 45°. `Mirar 1 PA` dá +1 no próximo ataque à distância. `Recarregar 1 PA`. `Interagir 1 PA` usa item sem custo indicado. Cobertura parcial +1, maior +2.
- **Condições (cap. 15):** `Envenenado` tira 1 PA por turno e causa dano tóxico no fim da rodada, sem duração; só o Antídoto (150 Ⱥ, 3 usos) encerra. `Atordoado` tira ações e Reações.
- **Dinheiro:** 3.000 Ⱥ na criação, só itens Incomuns ou inferiores. Recompensa por operação, por integrante: F 750, E 1.000, D 1.500, C 2.000, B 2.750, A 4.000, S 6.000. Revenda: 75% sem uso; 50% usado, reparado ou fabricado por um personagem; 25% danificado. Compra: 100%, 75% e 50%, na mesma ordem.
- **Classes do 1.5:** Especialista, Face, Combatente, Vanguarda, Técnico, Caçador, Âncora. As Subclasses ficam dentro da página de cada Classe. O capítulo 03 cita o Infiltrador, que não tem página no 1.5.

## 7. Decisões do Arsenal que valem para outros capítulos

- **Rajada (X):** até X disparos, –1 de desvantagem por disparo além do primeiro, munição consumida por disparo, um teste só, efeitos "uma vez por ataque" valem uma vez. À queima-roupa (até 5 m) ignora a desvantagem.
- **Cap. 24, Kit de Reparo:** volta a ter 3 usos.
- **Cap. 24, munição:** toda munição especial existe como flecha ou como virote.
- **Cap. 27:** Harpia e Chacal têm consumo fixo de balas na Rajada; rever com a regra nova.
- **Kravita:** saiu do Arsenal e virou Acessório, no capítulo 24. O Catalisador de Kravita agora se chama Kravelha: a I custa 1.000 Ⱥ e reduz 1 Mana, a II custa 2.500 Ⱥ e reduz 2, vale para magias de qualquer Vertente, com 3 usos por descanso longo, e ocupa uma posição de Acessório, mesmo preso a uma arma. Não existe mais arma, armadura ou escudo fabricado em Kravita com Catálise Arcana.
- **Módulo Sobrecamada:** era "Blindagem". O Artífice tem a Modificação "Blindagem Adicional", que é outra coisa.
- **Testes contra efeito de item:** `Vigor` contra CD 10 (munição e armas) ou CD 11 (granadas).
- **Arremesso de granada:** `Pontaria` contra CD 10; o desvio usa 1d6.
- **VTT:** o código usa queima-roupa de 6 m (`QUEIMA_ROUPA_M`); o livro diz 5 m.

## 8. Custos e ferramentas

- Leitura de outro capítulo: subagente com modelo haiku, pedindo texto literal com capítulo e seção, e a lista do que foi lido inteiro. Cada um gasta de 110 a 280 mil tokens; junte as perguntas num pedido só.
- Mande o subagente dizer o que **não** leu. Se a conclusão depende de uma página que ele só buscou, mande ler inteira antes de afirmar.
- Para saber quem depende do capítulo, a conferência de fim de capítulo é: preços repetidos em outros capítulos, nomes citados fora dali, características de Classe que tocam o tema, e exemplos de personagem ou adversários que usam os itens.

## 9. O que o capítulo 24. UTILIDADES ensinou (27/12/2026)

Os cinco md estão em `docs/revisao-livro/utilidades/`.

### Trabalhar com a autora

- **Ela lê no celular.** O link do md não abre lá. Envie cada md pronto com `SendUserFile`, e reenvie quando uma observação dela mudar o arquivo.
- **Espaços, posição, autonomia, carga e alcance são mecânica.** Uma frase como "não ocupa Espaços" parece redação e muda a mochila. Declare como mecânica, mesmo quando for uma linha.
- **Veja como o item está no VTT antes de propor.** Ela pergunta se fica igual. Se o livro passar a dizer outra coisa, anote o ajuste do VTT em "Para outros capítulos" e não mexa no código.
- **A palavra tem que combinar com o objeto.** Kit tem **usos** (Kit de Reparo, Medkit). Spray, tinta, detergente e bateria têm **cargas**.

### Fichas de equipamento

- A tabela e a ficha de cada item repetem o efeito. Mude as duas na mesma rodada.
- Nomes na tabela com "de" minúsculo: "Kit de Reparo", "Fivela de Retorno".
- Rodapé da ficha: Espaços, Raridade e Preço, nessa ordem, cada um em seu parágrafo. Confira por script que os três não mudaram sem querer.
- Item que mudar de nome muda de lugar: a tabela e as fichas seguem a ordem alfabética dentro da seção.
- Perguntas que as fichas deixavam sem resposta: qual ação usa o item, quanto uma carga cobre, o que acontece quando a autonomia acaba e como o alvo se livra do efeito.
- Item minúsculo pode ocupar "1 (até 10 unidades)". O capítulo 22 deixa a ficha definir o conjunto.

### Regras que estes itens usam (conferidas em 27/12/2026)

- **Desafio de Acesso (cap. 19):** `Acessar 2 PA`, com `Finesse` na proteção mecânica e `Tecnomagia` na digital. Toda proteção precisa de Segurança e Contramedida. Modelos prontos: tranca simples é Muito baixa e emperra; celular pessoal é Baixa e bloqueia a interface por 10 minutos.
- **Investigação (cap. 18):** copiar ou coletar é `Preservar 1 PA`; examinar é `Investigar 1 PA`; procurar é `Vasculhar 2 PA`.
- **`Finesse` (cap. 12):** cobre furtar, plantar e esconder objetos sem ser notado.
- **`Escapar 2 PA` (cap. 21):** soltar-se de um objeto usa `Luta` ou `Vigor`.
- **Mãos presas:** Energética não conjura com as mãos atadas. Material e Biótica precisam mover ao menos uma mão. Cognitiva e Sináptica não têm restrição escrita.
- **Perda de sinal (caps. 20 e 27):** encerra Sessões de Trama e corta a comunicação com máquinas, sem desligá-las.
- **RPI (cap. 26):** é lido por proximidade, não por imagem.
- **Moldar magia (cap. 06):** sai do livro, por decisão da autora em 27/12/2026. Fica só a Conjuração Livre. A lista do que muda está na rodada 5 do 28.

### Decisões do Utilidades que valem para outros capítulos

- **Kit Forense** é o nome novo do Kit de Rastreamento.
- **Kit de Lockpicking** é a grafia única.
- **Kit de Reparo:** 3 usos, `Engenharia` contra CD 10.
- **Bateria Rúnica:** 1 carga restaura toda a autonomia de um item, ou 1 carga de um Equipamento de Mobilidade.
- **Tinta Rúnica Invisível:** só aparece com Óculos de Realidade Aumentada ou com o Escalpo Óptica Rúnica.

### Conferência de fim de capítulo

- O exemplo da Nara, no capítulo 03, lista equipamentos com preço, posição, total gasto, espaços ocupados e cargas. Refaça essa conta sempre que um capítulo de equipamento mudar.
- O capítulo 30 cita equipamentos no meio da ambientação e pode trazer regra. Foi lá que apareceu que o bloqueador de sinal não impede magias.

### Descrição de item novo

- Releia as descrições dos itens vizinhos antes de escrever. A do livro começa pelo objeto, sem artigo ("Fivela com…", "Pulseira com…"), diz do que ele é feito e como funciona por dentro, em termos técnicos, e fala em "usuário".
- Nada de explicar o nome, de metáfora ou de "você" na descrição. O "você" começa no Efeito.

### Erros do Utilidades, para não repetir

- Concluir que um nome não existe porque a leitura não passou por ele. "Manejo Intuitivo" parecia órfão e é uma Marca do capítulo 07. Busque o nome no livro antes.
- Trocar um nome próprio por uma descrição. "Ópticas rúnicas" virou "outra óptica compatível", e era o Escalpo Óptica Rúnica.

## 10. O que o capítulo 25. TRAJES E MOBILIDADE ensinou (27/12/2026)

Os seis md estão em `docs/revisao-livro/trajes-e-mobilidade/`.

### A medida do corte

- **É um livro de RPG.** A descrição do item é ambientação e fica como está. O que sai é regra repetida, remissão vaga ("conforme as regras aplicáveis") e ressalva que não muda nenhuma decisão.
- **Não é 8 ou 80.** Na primeira rodada, o texto saiu mais carregado que o original; depois da crítica, enxuto demais. Uma observação dela corrige um ponto, não inverte o método.
- **A ficha se sustenta sozinha.** No VTT, o jogador vê só a ficha do item, sem o resto do capítulo. Regra que várias fichas repetem se encurta em cada uma; não vai para um quadro geral.
- **Não repita o que outra ficha já diz.** Se a magia Carga explica como recarrega um item, a ficha do item não precisa citar a magia.
- **Avisos de Inventário e de Mercado Noturno** saíram das aberturas do 24 e do 25. Os capítulos 26 a 29 não têm esse aviso.

### Entrega

- **As alterações vão escritas na conversa.** O md serve só para aplicar no Notion depois. Resumo do que mudou não substitui o texto.
- **Mudança de regra não se disfarça de esclarecimento.** Ela fica fora dos blocos NOVO, com uma recomendação única, até a autora dizer ok.
- **Rodada aprovada não ganha frase nova em silêncio.** Se algo precisar entrar depois, mostre antes.
- **Pergunta dela também é proposta.** "Os carros deveriam ter classificação de acesso?" virou a linha Segurança nas 18 fichas. Leia o capítulo da regra e responda com o texto pronto.

### Conferência de fim de capítulo

- Aplique todas as rodadas em sequência numa cópia da página. Isso mostra bloco que não encaixa, item esquecido e palavra que mudou numa rodada e ficou em outra.
- `notion-list-page-backlinks` lista as páginas que mencionam o capítulo. Quem cita um item só pelo nome não aparece ali: procure os nomes também.

### Regras que estes itens usam (conferidas em 27/12/2026)

- **Correr (cap. 21):** –1 em ataques à distância no mesmo turno; a falha no teste limita ao deslocamento normal.
- **Colisão e queda:** capítulo 16. **Vasculhar `2 PA`:** capítulo 18, com `Percepção`. A CD vem da tabela de Complexidade do capítulo 11: Baixa 5 a 8, Regular 9 a 11, Alta 12 a 14.
- **Medkit (cap. 28):** 3 usos, `2 PA`, `Medicina` contra CD 10, 1d6 + 2 PV.
- **Veículos na Trama (cap. 20):** Sistema Integrado para travas, alarme e navegação; Unidade Autônoma só quando há condução remota ou autônoma.

### Decisões do Trajes e Mobilidade que valem para outros capítulos

- **Proteção Ambiental (cap. 16):** o tipo já diz do que protege, sem via de exposição. Tóxica é o que se respira; Química, o que toca a pele; Térmica vale para frio e calor. A lista do que muda no 16 está na rodada 2.
- **Filtros:** 4 horas os comuns, 8 horas os industriais. Filtro Químico passou a se chamar Filtro de Gases.
- **Caído no ar (cap. 15):** quem fica `Caído` voando ou planando começa a cair. Texto pronto na rodada 4.
- **Condução (cap. 12):** `Reflexos` para reagir a um perigo, `Finesse` para manobra de precisão. Texto pronto na rodada 5.
- **Segurança de veículos (cap. 19):** Comum é Baixa e mecânica, Incomum é Regular e digital, Raro é Alta e digital.
- **Magia Carga (cap. 06, Energética):** alinhar com a Bateria Rúnica. Nota na rodada 3.
- **Vestir armadura e traje (cap. 21):** o texto remete a um procedimento que nem o 23 nem o 25 trazem. Resolver no 21.
- **Módulo-Clínica e Módulo-Oficina:** com o veículo parado, contam como infraestrutura médica e como oficina equipada, com +1 em `Medicina` ou `Engenharia`.

## 11. O que o capítulo 26. ESCALPOS ensinou (27/12/2026)

Os sete md estão em `docs/revisao-livro/escalpos/`. A rodada 7, de preços, é aplicada por último.

### Trabalhar com a autora

- **Diga de que item é o módulo e o que o item faz.** Ela não tem o capítulo aberto. "Queda Controlada" sozinho não diz nada; "Queda Controlada, módulo das Pernas Vetoriais" diz.
- **"O que acha de…" pede opinião.** Responda se concorda e por quê. Se concordar, leve ao NOVO e mostre o trecho pronto.
- **Ponto sem resposta segura o md.** Ele vai para "Em aberto", e o arquivo só é enviado quando a rodada fecha de verdade.
- **Antes de escolher a Perícia de um teste, releia as descrições no capítulo 12.** Notar uma projeção é `Percepção`; achar a contradição em uma história é `Lógica`.

### Entrega

- **Releia a página no Notion antes de fechar o capítulo.** A autora reorganizou o 26 durante a revisão: seções mudaram de ordem e os Mnemos entraram em um quadro. O texto era o mesmo, mas um bloco ATUAL deixou de bater, porque dentro de um quadro as linhas ganham dois espaços de recuo.
- **Guarde os scripts das rodadas.** Com eles, refazer os md sobre a página nova leva um comando.
- **Dois itens podem ter texto idêntico.** Inclua o título no bloco ATUAL para ele aparecer uma vez só.
- **Frase que termina em dois-pontos sem nada depois é tabela perdida.** A dos Protocolos de RPI estava em `content/v12/fontes_notion/`. A cópia antiga serve para recuperar o que sumiu, não como fonte de regra.

### Crivo mecânico

- Efeito com ativação responde a quatro perguntas: quanto custa, quanto dura, o que o encerra e se funciona com o personagem `Atordoado`.
- Efeito que engana alguém precisa dizer como se percebe. O padrão do capítulo é `Percepção` contra CD 12.
- Compare o Escalpo e o módulo com o item avulso que faz o mesmo. O Escalpo já cobra Integridade e a vaga daquela parte do corpo, então não pode custar muito mais. Foi o que baixou 66 preços na rodada 7.

### Decisões do Escalpos que valem para outros capítulos

- **Combinação:** um Escalpo de braço, um de perna e um óptico. Os demais se acumulam, sem repetir o mesmo.
- **Módulos:** 10 minutos com um biomecânico, sem teste; avulso, 1 espaço; o mesmo módulo não entra duas vezes no mesmo Escalpo.
- **Desgaste:** Funcional, Danificado e Inoperante. "Inativo" é só o efeito temporário: funciona como Danificado, sem receber Desgaste.
- **Quem não é Biomecânico** pode instalar, extrair e reparar com infraestrutura (clínica, oficina ou Módulo-Clínica) e `Biologia` contra CD 12. A falha dá 1 ponto de Desgaste.
- **Kits embutidos:** os Braços Polimórficos servem como Kit de Lockpicking, e a Interface Palmar, como Kit de Intrusão Digital.
- **ARS:** 3 de MIT na Cabeça; em cada Região, a Proteção é Física ou Energética, escolhida na instalação. Custa –1 de Integridade por Região, até –2 no total.
- **Integridade:** Óptica Rúnica custa 0; Beijo da Morte e Reserva de Mana, –1.
- **Raridade:** Braços-Lâmina, Polimórficos e Vetoriais e Pernas Sísmicas são Incomuns e podem ser comprados na criação.
- **Visão Térmica:** vence camuflagem e invisibilidade a até 20 m, como a Mira Térmica.
- **Deck Sináptico:** Civil com 3 Comandos e Corporativo com 6, à escolha de quem compra; Imperial com todos. O Neuroprocessador não dá acesso a Tramas.
- **RPI:** Protocolos de Nível 1, 2 e 3, com CD 8, 11 e 14 para contornar, a mesma escala das Tramas. Limpar um RPI Sinalizado custa metade do preço dele.

### Para as próximas revisões

- **23, Disrupção, e Sináptica:** resolvido no 27. Efeito que tira PA reduz o Limite de PA da máquina; a Redline perde o "com PA próprios".
- **Biótica:** oito magias pedem `Resistir`, inclusive contra efeitos que não deslocam nem imobilizam. Decidir na revisão das Vertentes.

## 12. O que o capítulo 27. MÁQUINAS AUTÔNOMAS ensinou (27/12/2026)

Os seis md estão em `docs/revisao-livro/maquinas-autonomas/`.

### Reescrever sem mudar o sentido

Foi o ponto fraco deste capítulo. A autora teve que contestar várias frases e pediu a revisão das seis rodadas. A comparação achou dezenas de trechos em que a redação mudou o sentido sem aviso. **Antes de mostrar uma rodada, compare cada frase nova com a original** e procure:

- **"Pode" e "tentar" que sumiram.** "Pode se prender com os grampos" virou "se prende", e uma opção virou obrigação.
- **Condição colada no verbo errado.** O teste de `Mobilidade` era do trajeto difícil e passou a parecer exigência para mudar de direção.
- **Exemplo que virou regra.** "Como sensores na Cabeça" virou "sensores na Cabeça".
- **Ressalva cortada que fazia falta.** "Salvo quando uma regra permitir", "por personagem", "máquina convencional", o limite de peso da Carga.
- **Palavra nova que traz regra.** "Sozinha" fez parecer que a máquina agia sem gastar PA.
- **Ambientação trocada.** "Interferências visuais, acústicas e físicas" virou "luzes e ruídos".

Se um corte ou acréscimo muda qualquer coisa na mesa, declare. Um script que imprime, por item, só as linhas que mudaram, sem as tags, torna a comparação rápida. Uma segunda leitura por um subagente que não escreveu os textos achou pontos que a primeira não viu; confira os achados dele antes de aceitar.

### Trabalhar com a autora

- **Regra trazida de outro capítulo por comparação se anuncia como comparação.** Abra a fonte e cite a frase exata. A instalação de módulos foi atribuída ao 23 com a Perícia errada.
- **Pergunte se a regra faz sentido na ficção**, não só se bate com a do capítulo vizinho. Mexer nos circuitos de uma máquina pede `Robótica`, mesmo que o módulo de uma arma não peça nada.
- **Não explique o óbvio.** A frase de que as runas não são vendidas separadamente saiu.

### Decisões das Máquinas Autônomas que valem para outros capítulos

- **Vocabulário:** "cenas organizadas em rodadas", não "cenas estruturadas"; "narrador" em minúscula; máquina com 0 PD fica inoperante e volta com pelo menos 1 PD.
- **CD de Segurança:** está na ficha de cada máquina: 8 Incomum, 11 Raro, 14 Muito Raro. Se a rede tiver CD maior, vale a da rede.
- **PA:** um efeito que tira PA reduz o Limite de PA. O turno da máquina é o do operador. Perícia fora da ficha vale 0. Máquina não tem `Ânimo` nem PE.
- **Dano ácido** aos PD de uma máquina é dobrado.
- **Reprogramar:** 10 minutos, ferramentas apropriadas e `Robótica` contra CD 10.
- **Módulos:** 10 minutos, ferramentas apropriadas e alguém com pelo menos 1 em `Robótica`, sem teste.
- **Repor kit integrado** (Operário, Socorrista) ou módulo de Perseguidora: um item novo e 1 minuto, fora do combate.
- **Visão Térmica a 20 m:** Farejador, Perseguidoras e Chacal. O Módulo de Camuflagem engana a Visão e a Mira Térmica.
- **Módulo de Interferência:** liga e desliga, e não corta o Vínculo da própria máquina.
- **Chacal e Harpia** não recarregam a própria arma.
- **Perseguidora Explosiva:** mesmo dano da Granada Explosiva, 1d10 contundente e 1d6 ígneo.

### Para as próximas revisões

- **Técnico e Sináptica:** as correções que o 27 pede estão em "Para outros capítulos", nas rodadas 1 e 6.
- **14 e 20:** incluir máquinas entre os alvos vulneráveis a ácido; citar a CD da rede no Nó de Unidade Autônoma.
- **28:** resolvido. O Medkit não mudou; a ação `Estabilizar` do Socorrista passa a `1 PA`, como os kits.

## 13. O que o capítulo 28. FARMÁCIA E VERTINAS ensinou (28/12/2026)

Os cinco md estão em `docs/revisao-livro/farmacia-e-vertinas/`.

### Trabalhar com a autora

- **"Precisa ser dito?" quase sempre quer dizer que não.** Três frases saíram assim: a remissão ao 13 nos Kits de Estabilização, o aviso de que os PA adicionais não aumentam o limite da janela rápida e a ordem de gasto da Mana temporária. Antes de mostrar a rodada, corte da ficha o que o capítulo da regra já responde.
- **CD de item é fixa.** O narrador ajusta a situação com vantagem ou desvantagem, pelo 11, não mudando a CD.
- **Uma regra pode sair do livro no meio da revisão.** Foi o caso de Moldar Magia. Procure no livro inteiro e nos md já aprovados quem depende dela e liste tudo em "Para outros capítulos".

### Entrega

- **Correção editorial vale para o livro inteiro.** Quebras e negrito das linhas que nenhuma rodada altera estão em `docs/revisao-livro/PASSADA-EDITORIAL.md`, para aplicar depois das rodadas.
- **Em lista, o parágrafo fica dentro do item.** Na marcação do Notion, é um `<p>` recuado sob o marcador. Uma linha em branco solta o texto do item.
- **Mexer num md aprovado pode quebrar o ATUAL de outro.** A rodada 7 do 26 parte do texto já com as rodadas 1 a 6. Depois de qualquer correção em lote, aplique tudo de novo numa cópia.

### Decisões da Farmácia e Vertinas que valem para outros capítulos

- **Kits de Estabilização:** `1 PA`. O Medkit continua com 3 usos, `2 PA`, CD 10 e 1d6 + 2 PV.
- **Doses únicas** (remédios, venenos e Vertinas) ocupam "1 (até 3 doses)".
- **Antídoto** remove `Envenenado` de qualquer origem.
- **Venenos:** `1 PA` para aplicar em arma cortante ou perfurante corpo a corpo, flecha, virote, comida ou bebida; `Vigor` contra CD 10. O Letal causa 1d10 e `Envenenado 3`, e é Raro.
- **Vertinas:** a partir da segunda dose desde o último descanso longo, `Vigor` contra CD 10, +1 por dose seguinte; a falha causa 1d4 de dano tóxico. A dependência é só interpretação.
- **Beijo de Bruxa** vale só para Conjuração Livre. **Raio Negro** vale para magias de Movimento. **Azulzinha** custa 250 Ⱥ.
- **Tipos de magia nas fichas:** Ataque, Controle, Suporte e Movimento. `Mobilidade` é Perícia.

### Para as próximas revisões

- **24, Foco Rúnico, e 07, Manejo Intuitivo:** resolvidos. A autora reescreveu os dois no Notion, para a Conjuração Livre (conferido em 28/12/2026).
- **16, INTOXICAÇÃO:** incluir `Atordoado` entre os efeitos das substâncias paralisantes.
- **VTT:** contar 1 Espaço a cada 3 doses e as doses de Vertina desde o último descanso longo.

## 14. O que o capítulo 29. BENS E SERVIÇOS ensinou (28/12/2026)

Os cinco md estão em `docs/revisao-livro/bens-e-servicos/`.

### Trabalhar com a autora

- **Nem tudo precisa de mecânica.** Comida, água e moradia existem na narrativa. A regra de fome e sede foi recusada. Só proponha regra quando ela responde a uma pergunta que alguém faria na mesa: quanto a corda aguenta, o que a oficina alugada oferece, se o segurança vai junto para a operação.
- **Remissão só quando faz falta.** Ela perguntou "precisa?" de três delas, e as três saíram. Antes de mostrar, apague cada remissão do texto novo e veja se a frase ainda se entende. Se sim, ela não entra.
- **Número exagerado pode ser ambientação.** O Metrô Cinético faz 10 km em 1,5 a 2 min de propósito, como demonstração de tecnomagia. Só proponha mudar um número desses se ele quebrar uma regra.
- **Regra com exceções que quase a anulam se escreve pelo caso que sobra.** "Clínicas tratam Ferimentos", com três dos quatro Ferimentos excluídos logo depois, virou "tratam Membros Feridos".

### Crivo de preço

- **Compare o serviço com o item já revisado que faz o mesmo.** A clínica oficial cobrava 550 Ⱥ e levava dias; um Medkit de 200 Ⱥ recupera quase o mesmo na hora.
- **Veja se duas compras pequenas vencem uma grande.** Dois atendimentos da primeira faixa custavam menos e eram mais rápidos que um da última.
- **Confira a ordem entre opções vizinhas.** A moto-táxi de Vosek podia custar menos que o ônibus.

### Conferência de fim de capítulo

- `notion-list-page-backlinks` lista as páginas que mencionam o capítulo. No 29 foram nove. Some a isso uma busca pelos nomes dos itens e serviços alterados.
- **Procure frase que o texto novo passou a contradizer**, não só nome repetido. O 39 pedia "permissões" num desembarque em que o 29 agora pede só o RPI.

### Decisões do Bens e Serviços que valem para outros capítulos

- **Serviços médicos:** risco só na clínica clandestina (5%, 10% e 15%). A oficial cobra 180, 250 e 350 Ⱥ; a clandestina, 100, 150 e 250 Ⱥ. A faixa de 14 pontos ou mais leva 8 horas nas duas. Um atendimento de PV e um de PE por dia em cada paciente. O magista particular não mudou e não trata Membros Feridos.
- **Reparo de equipamento:** 15 Ⱥ por ponto de MIT ou PD.
- **Oficina locada:** tem as ferramentas apropriadas, sem bônus. Materiais e Kits de Reparo são à parte.
- **Seguranças particulares** não acompanham o bando em operações.
- **RPI:** Protocolo Nível 1 na rede de transporte de Vosek, no desembarque da Plataforma Cinética e em hospedagens simples; Nível 2 em aluguel formal, hotéis de zonas nobres, viagens entre regiões e clínicas oficiais.
- **Viagens entre regiões:** trem de 8 a 12 h por 80 a 200 Ⱥ; voo de 3 a 5 h por 250 a 600 Ⱥ.
- **Corda convencional:** 10 m, aguenta 200 kg presa a um ponto firme. **Sinalizador luminoso:** dura 1 hora, visível a 2 km, ilumina 3 m.
- **Tranca ou cadeado convencional:** segurança Muito baixa, emperra como Contramedida.
- **Filtragem arcana doméstica:** Proteção Ambiental Arcana II com a residência fechada.

### Para as próximas revisões

- **14, Tratamento de Ferimentos:** a frase sobre as clínicas passa a falar de Membros Feridos e remete ao 29.
- **22, Posses Pessoais:** roupas vestidas também não ocupam a posição de Traje.
- **30:** resolvido na rodada 2 do capítulo.
- **38 e 39:** ajustar as frases sobre o desembarque da Plataforma Cinética. O texto está na rodada 3 do 29.

## 15. O que o capítulo 30. MERCADO NOTURNO ensinou (28/12/2026)

Os dois md estão em `docs/revisao-livro/mercado-noturno/`.

### Trabalhar com a autora

- **Nem todo número em aberto pede uma regra.** O desconto da pechincha foi recusado. O preço da lavagem entrou, mas os 20% propostos eram muito; ficou 10%.
- **Prefira a regra que muda a cena à que cobra recurso.** Para a supressão arcana, a proposta era gastar mais Mana. A ideia da autora foi melhor: um aparelho que torna toda magia evidente, até a disfarçada.
- **Nome novo pede lista longa e variada.** Cinco opções foram poucas. Agrupe por ideia (gíria, luz, som, nome técnico) e confira antes se o livro já usa a palavra. Um nome técnico com um apelido do Submundo funciona bem.
- **Negação só se alguém faria a pergunta ali.** "Não impedem a conjuração de magias" saiu do 30 e ficou na ficha do aparelho, no 24.

### Onde a regra mora

- **A regra fica no capítulo de quem precisa dela, não na ficha onde nasceu.** Mnemos estavam na ficha de um módulo de escalpo, mas qualquer pessoa vê um Mnemo em uma cabine. Foram para o 29.
- **Regra que muda de capítulo mexe em md aprovado.** Ajuste os dois lados e as remissões, anote a data na Situação e aplique tudo de novo numa cópia.
- **O texto do Notion muda durante a revisão.** O Foco Rúnico tinha sido reescrito, e o bloco ATUAL da rodada 5 do 24 já não batia. Texto que a autora reescreveu fica como está.

### Decisões do Mercado Noturno que valem para outros capítulos

- **Preço por condição:** a tabela de compra e revenda está no 30, sobre o preço de catálogo. Na criação de personagem, vale o preço de catálogo.
- **Item reparado ou fabricado por um personagem** é vendido por 50%.
- **Raridade** não diz se o item é legal.
- **Reveladores arcanos, ou matracas:** aparelhos fixos que intensificam a manifestação de toda magia na área, até com Surto de Discrição ou Sussurro Arcano. O portátil é a Matraca (24): raio de 10 m, 1 hora, Raro, 1.000 Ⱥ. Origem civil no Século das Cinzas; recolhidos no Reordenamento e proibidos pelo Império. Que a Casa Vireth seria a primeira exposta é boato, não fato.
- **Lavagem de dinheiro:** o intermediário fica com 10%, como referência.
- **Kravita:** a seção saiu do 30. A Kravelha está no 24.

### Para as próximas revisões

- **Técnico, Artífice:** tirar "da lista do Mercado Noturno", que não existe, e trocar "Muito comum/comum" por "Muito Comum ou Comum".
- **23:** grafia "Muito Comum" e "Muito Raro" no capítulo inteiro, depois de aplicar as rodadas.
- **34:** a frase sobre os reveladores arcanos já está aprovada, em `imperio-central/rodada-avulsa-matracas.md`. Junte à revisão do capítulo.
- **28:** "mercados noturnos" com maiúsculas na ficha da Azulzinha.
- **13:** "molda ou" ainda está na frase sobre custos adicionais de Mana.
