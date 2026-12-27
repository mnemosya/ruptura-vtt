# Guia da revisão do livro RUPTURA 1.5

Leia este guia inteiro antes de começar. Ele junta o método da autora, o jeito de trabalhar com ela e o que a revisão do capítulo 23. ARSENAL ensinou (27/12/2026). Os oito md em `docs/revisao-livro/arsenal/` são o modelo de entrega.

## 1. O que é o trabalho

Revisar um capítulo do livro RUPTURA 1.5, que está no Notion, em três frentes ao mesmo tempo: redação editorial, design mecânico e consulta em mesa. O livro inteiro deve parecer escrito pela mesma pessoa.

- Página-mãe (lista os capítulos): https://app.notion.com/p/41d0a13635528095b961fe3c5a8e57bc
- O Notion é a fonte de verdade. `content/` e o Supabase estão atrasados. Use só páginas da RUPTURA (1.5); a busca devolve cópias 1.1, 1.2 e páginas pessoais com regras diferentes.
- **Não edite o Notion.** A entrega é um md por rodada em `docs/revisao-livro/<capitulo>/`. A aplicação no Notion acontece depois, em outra sessão, só com autorização dela, preservando estrutura, formatação e ilustrações.
- Responda sempre em português do Brasil.

## 2. Método

### Redação

- Direta, voz ativa, segunda pessoa, afirmativa.
- Corte o que a regra geral já cobre. Mantenha uma ressalva só quando ela resolve uma ambiguidade real.
- Concisão sem perder precisão mecânica.
- Ordem de uma característica: quando usar → o que faz → como resolve → quanto dura → limitações.
- Progressões em tabela.

### Convenções

- Títulos em CAIXA ALTA.
- Custo junto da ação: `Atacar 2 PA`.
- **+1 de vantagem** e **–1 de desvantagem**, em negrito.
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
4. Apresente a rodada no chat, linha por linha: trecho original, proposta pronta para o livro, e o que muda na mesa quando for mudança mecânica.
5. Ela responde copiando trechos seus e escrevendo depois de `->`. O que vem depois de `->` é a observação dela.
6. Gere o md da rodada e siga para a próxima.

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
- **Dinheiro:** 3.000 Ⱥ na criação, só itens Incomuns ou inferiores. Recompensa por operação, por integrante: F 750, E 1.000, D 1.500, C 2.000, B 2.750, A 4.000, S 6.000. Revenda: 75% novo, 50% usado.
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
- Rodapé da ficha: Espaços, Raridade e Preço, nessa ordem, separados por `<br />`. Confira por script que os três não mudaram sem querer.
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
- **Moldar magia (cap. 06):** Trivial, Fácil, Regular, Difícil e Insano. É uma escala diferente da Complexidade de testes do capítulo 11.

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
