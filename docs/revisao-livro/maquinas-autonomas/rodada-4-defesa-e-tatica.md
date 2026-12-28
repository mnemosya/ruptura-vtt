# MÁQUINAS AUTÔNOMAS · Rodada 4 · Defesa e Tática

Página no Notion: 27. MÁQUINAS AUTÔNOMAS (https://app.notion.com/p/4310a136355281eab4b9c659688555f5)
Texto atual conferido com o Notion em 27/12/2026.
Situação: aprovada em 27/12/2026, com as mudanças de regra já nos blocos NOVO.

## Como aplicar

- Cada item traz o bloco ATUAL, copiado literalmente da página, e o bloco NOVO.
- Localize o bloco ATUAL e substitua pelo NOVO. Não reescreva nem "melhore" o texto.
- Preserve o que não aparece aqui: toggles, títulos, divisores, imagens e menções.
- Mova as fichas indicadas: a seção fica na ordem Colmeia, Escudeiro, Perseguidora de Contenção, Perseguidora Elétrica, Perseguidora Explosiva.
- Se um bloco ATUAL não for encontrado exatamente, pare e avise; não adapte por conta própria.

## DEFESA E TÁTICA

### 1. COLMEIA

Mova a ficha para antes de ESCUDEIRO.

ATUAL

```
<toggle>
<b>COLMEIA</b>

<i>Raro · Drone</i>

Drone compacto equipado com compartimentos de lançamento e um enxame de microdrones especializados em interferência sensorial. Quando direcionado contra uma criatura, o enxame passa a persegui-la, circulando ao redor de seu corpo e dificultando suas manobras defensivas.

<b>Espaços:</b> 2<br /><b>Preço:</b> 2.200 Ⱥ

- <b>Atributos:</b> <b><code>Corpo 0</code></b>, <b><code>Mente 2</code></b>
- <b>Limite de PA:</b> 3
- <b>PD:</b> 9
- <b>Perícias:</b> <b><code>Robótica 2</code></b>, <b><code>Percepção 2</code></b>, <b><code>Mobilidade 1</code></b>
- <b>MIT:</b> 0
- <b>Reações:</b> 1 por rodada
- <b>Alcance de Controle:</b> 500 m
- <b>Encaixes modulares:</b> 1
- <b>Regiões:</b> Cabeça (sensores de identificação), Tronco (chassi, processamento e sistema de coordenação), Braços (compartimentos de lançamento e recolhimento), Pernas (propulsores e estabilizadores)
- <b>Sistemas:</b> sensores de identificação, compartimentos de microdrones, luzes, alto-falantes e propulsores
- <b>Rotinas:</b> acompanhar, perseguir, perturbar, recolher e retornar

<b>AÇÕES</b>

- <b>DESLOCAR-SE</b> <b><code>1 PA</code></b>
  <p>
  Voa até 10 m, podendo pairar e realizar deslocamentos verticais. Pode se deslocar enquanto seu enxame estiver ativo.
  </p>
- <b>DIRECIONAR ENXAME</b> <b><code>1 PA</code></b>
  <p>
  Escolhe uma criatura visível a até 10 m e envia seus microdrones para persegui-la.
  </p>

  <p>
  O enxame passa a circular ao redor da criatura, executando movimentos rápidos e produzindo interferências visuais, acústicas e físicas para dificultar suas manobras defensivas.
  </p>

  <p>
  A Colmeia pode perseguir apenas uma criatura por vez. Direcionar o enxame contra outra criatura encerra imediatamente a perseguição anterior.
  </p>
- <b>RECOLHER ENXAME</b> <b><code>1 PA</code></b>
  <p>
  Encerra a perseguição e ordena o retorno dos microdrones aos compartimentos do módulo central.
  </p>

<b>CARACTERÍSTICAS</b>

- <b>ENXAME PERSEGUIDOR</b>
  <p>
  Enquanto os microdrones estiverem circundando o alvo, ele sofre –1 de desvantagem nos testes para Esquivar, Aparar e Bloquear.
  </p>

  <p>
  O enxame acompanha automaticamente os movimentos da criatura designada, sem exigir novos comandos ou gastos de PA, desde que ela permaneça a até 15 m da Colmeia.
  </p>

  <p>
  Se o alvo ultrapassar esse alcance ou os microdrones forem impedidos de acompanhá-lo, a penalidade deixa de ser aplicada. A ordem permanece ativa, e o enxame procura restabelecer a perseguição dentro do alcance operacional a partir da última localização conhecida.
  </p>

  <p>
  A Colmeia pode se reposicionar utilizando suas ações normais. A penalidade volta a ser aplicada quando o enxame alcança e identifica novamente a criatura.
  </p>

  <p>
  A perseguição termina quando a Colmeia direciona o enxame contra outra criatura, ordena seu recolhimento ou deixa de funcionar.
  </p>

  <p>
  O efeito não é cumulativo com o de outras Colmeias.
  </p>

  <p>
  Os microdrones operam como uma única unidade, compartilhando os Atributos e a reserva de PD da Colmeia. Não possuem turnos, PA, Reações ou PD individuais.
  </p>

  <p>
  Ataques e efeitos capazes de atingir uma parcela significativa do enxame podem causar dano à máquina normalmente. Um mesmo ataque não causa dano múltiplas vezes por atingir vários microdrones.
  </p>

  <p>
  Os microdrones não podem realizar ataques individuais nem executar tarefas independentes do módulo central.
  </p>
</toggle>
```

NOVO

```
<toggle>
<b>COLMEIA</b>

<i>Raro · Drone</i>

Drone compacto equipado com compartimentos de lançamento e um enxame de microdrones especializados em interferência sensorial. Quando direcionado contra uma criatura, o enxame passa a persegui-la, circulando ao redor de seu corpo e dificultando suas manobras defensivas.

<b>Espaços:</b> 2

<b>Preço:</b> 2.200 Ⱥ

- <b>Atributos:</b> <b><code>Corpo 0</code></b>, <b><code>Mente 2</code></b>
- <b>Limite de PA:</b> 3
- <b>PD:</b> 9
- <b>Perícias:</b> <b><code>Robótica 2</code></b>, <b><code>Percepção 2</code></b>, <b><code>Mobilidade 1</code></b>
- <b>MIT:</b> 0
- <b>Reações:</b> 1 por rodada
- <b>Alcance de Controle:</b> 500 m
- <b>CD de Segurança:</b> 11
- <b>Encaixes modulares:</b> 1
- <b>Regiões:</b> Cabeça (sensores de identificação), Tronco (chassi, processamento e sistema de coordenação), Braços (compartimentos de lançamento e recolhimento), Pernas (propulsores e estabilizadores)
- <b>Sistemas:</b> sensores de identificação, compartimentos de microdrones, luzes, alto-falantes e propulsores
- <b>Rotinas:</b> acompanhar, perseguir, perturbar, recolher e retornar

<b>AÇÕES</b>

- <b>DESLOCAR-SE</b> <b><code>1 PA</code></b>
  <p>
  Voa até 10 m em qualquer direção e pode pairar, mesmo com o enxame ativo.
  </p>
- <b>DIRECIONAR ENXAME</b> <b><code>1 PA</code></b>
  <p>
  Escolhe uma criatura visível a até 10 m e envia os microdrones para persegui-la. Eles circulam ao redor do alvo e atrapalham suas defesas com movimentos rápidos e interferências visuais, acústicas e físicas.
  </p>

  <p>
  A Colmeia persegue uma criatura por vez. Direcionar o enxame para outra encerra a perseguição anterior.
  </p>
- <b>RECOLHER ENXAME</b> <b><code>1 PA</code></b>
  <p>
  Encerra a perseguição e traz os microdrones de volta aos compartimentos.
  </p>

<b>CARACTERÍSTICAS</b>

- <b>ENXAME PERSEGUIDOR</b>
  <p>
  Enquanto o enxame circular ao redor dele, o alvo sofre <b>–1 de desvantagem</b> em testes para <b><code>Esquivar</code></b>, <b><code>Aparar</code></b> e <b><code>Bloquear</code></b>. Enxames de Colmeias diferentes não se acumulam.
  </p>

  <p>
  O enxame acompanha o alvo sozinho, sem gastar PA, enquanto ele estiver a até 15 m da Colmeia. Se o alvo sair desse alcance ou os microdrones não conseguirem segui-lo, a penalidade para. Eles o procuram a partir da última localização conhecida, e a penalidade volta quando o alcançam dentro desses 15 m.
  </p>

  <p>
  A perseguição termina quando a Colmeia muda de alvo, recolhe o enxame ou deixa de funcionar.
  </p>

  <p>
  Os microdrones agem como uma unidade só e usam os Atributos e os PD da Colmeia. Eles não atacam nem executam outras tarefas. Cada ataque ou efeito que atinja boa parte do enxame causa dano à Colmeia uma vez só, não por microdrone.
  </p>
</toggle>
```

### 2. ESCUDEIRO

ATUAL

```
<toggle>
<b>ESCUDEIRO</b>

<i>Raro · Drone</i>

Drone de escolta equipado com placas blindadas articuladas, propulsores direcionais e sensores de ameaça. Projetado para acompanhar e proteger aliados, intercepta ataques com o próprio chassi, absorvendo impactos que seriam direcionados ao alvo protegido.

<b>Espaços:</b> 3<br /><b>Preço:</b> 2.500 Ⱥ

- <b>Atributos:</b> <b><code>Corpo 2</code></b>, <b><code>Mente 1</code></b>
- <b>Limite de PA:</b> 3
- <b>PD:</b> 16
- <b>Perícias:</b> <b><code>Reflexos 3</code></b>, <b><code>Mobilidade 2</code></b>, <b><code>Percepção 2</code></b>
- <b>MIT:</b> 1 (Braços, proteção Física). Demais Regiões: 0
- <b>Reações:</b> 2 por rodada
- <b>Alcance de Controle:</b> 500 m
- <b>Encaixes modulares:</b> 1
- <b>Regiões:</b> Cabeça (sensores de ameaça), Tronco (chassi e processamento), Braços (placas blindadas articuladas), Pernas (propulsores e estabilizadores)
- <b>Sistemas:</b> placas blindadas articuladas, propulsores direcionais, sensores de ameaça e estabilizadores
- <b>Rotinas:</b> escoltar, proteger, vigiar, posicionar e retornar

<b>AÇÕES</b>

- <b>DESLOCAR-SE</b> <b><code>1 PA</code></b>
  <p>
  Voa até 12 m, podendo pairar e realizar deslocamentos verticais. Seus propulsores direcionais permitem acompanhar aliados e ajustar seu posicionamento durante o deslocamento.
  </p>

<b>CARACTERÍSTICAS</b>

- <b>INTERCEPTAÇÃO DEFENSIVA</b>
  - <b>BLOQUEAR</b> <b><code>Reação</code></b>
    <p>
    O Escudeiro pode utilizar suas placas blindadas para interceptar um ataque contra si mesmo ou contra uma criatura adjacente em seu campo de visão, desde que consiga interpor fisicamente a proteção na trajetória do ataque.
    </p>

    <p>
    Realiza um teste de <b><code>Reflexos</code></b> contra o resultado do atacante.
    </p>

    - <b>Sucesso:</b> se o resultado for superior ao do atacante, o ataque é interceptado. O alvo original não sofre dano nem efeitos, e o dano é aplicado aos PD do Escudeiro. Utilize a MIT dos Braços quando aplicável.
    - <b>Sucesso crítico:</b> além dos efeitos do sucesso, reduza em 1d4 o dano aplicado aos PD do Escudeiro, conforme Bloquear.
    - <b>Falha:</b> o ataque continua normalmente contra o alvo original, que pode realizar sua própria defesa contra o resultado do atacante, sem penalidade adicional.

    <p>
    Um empate não é suficiente para interceptar o ataque.
    </p>

    <p>
    As placas fazem parte do próprio chassi e não possuem uma reserva de PD separada. O dano excedente continua sendo absorvido pelo Escudeiro, não pelo alvo protegido.
    </p>

    <p>
    Esta característica exige uma Reação disponível.
    </p>

    <p>
    Enquanto executa uma ordem de proteção, pode utilizar Bloquear autonomamente, sem exigir novos comandos do operador. A interceptação não permite deslocamento adicional: a máquina precisa estar em posição adequada no momento do ataque.
    </p>

    <p>
    A característica não protege automaticamente contra ataques ou efeitos em área.
    </p>
</toggle>
```

NOVO

```
<toggle>
<b>ESCUDEIRO</b>

<i>Raro · Drone</i>

Drone de escolta equipado com placas blindadas articuladas, propulsores direcionais e sensores de ameaça. Projetado para acompanhar e proteger aliados, intercepta ataques com o próprio chassi, absorvendo impactos que seriam direcionados ao alvo protegido.

<b>Espaços:</b> 3

<b>Preço:</b> 2.500 Ⱥ

- <b>Atributos:</b> <b><code>Corpo 2</code></b>, <b><code>Mente 1</code></b>
- <b>Limite de PA:</b> 3
- <b>PD:</b> 16
- <b>Perícias:</b> <b><code>Reflexos 3</code></b>, <b><code>Mobilidade 2</code></b>, <b><code>Percepção 2</code></b>
- <b>MIT:</b> 1 (Braços, proteção Física). Demais Regiões: 0
- <b>Reações:</b> 2 por rodada
- <b>Alcance de Controle:</b> 500 m
- <b>CD de Segurança:</b> 11
- <b>Encaixes modulares:</b> 1
- <b>Regiões:</b> Cabeça (sensores de ameaça), Tronco (chassi e processamento), Braços (placas blindadas articuladas), Pernas (propulsores e estabilizadores)
- <b>Sistemas:</b> placas blindadas articuladas, propulsores direcionais, sensores de ameaça e estabilizadores
- <b>Rotinas:</b> escoltar, proteger, vigiar, posicionar e retornar

<b>AÇÕES</b>

- <b>DESLOCAR-SE</b> <b><code>1 PA</code></b>
  <p>
  Voa até 12 m em qualquer direção e pode pairar.
  </p>

<b>CARACTERÍSTICAS</b>

- <b>INTERCEPTAÇÃO DEFENSIVA</b>
  - <b>BLOQUEAR</b> <b><code>Reação</code></b>
    <p>
    O Escudeiro usa suas placas para interceptar um ataque contra si mesmo ou contra uma criatura adjacente em seu campo de visão, desde que consiga pôr as placas na trajetória do ataque. Ele faz um teste de <b><code>Reflexos</code></b> contra o resultado do atacante. Um empate também intercepta o ataque.
    </p>

    - <b>Sucesso:</b> o dano vai para os PD do Escudeiro, reduzido pela MIT dos Braços quando ela se aplicar. O alvo original não sofre dano nem efeitos, mesmo que o dano passe dos PD restantes.
    - <b>Sucesso crítico:</b> além disso, reduza em <b>1d4</b> o dano aplicado aos PD.
    - <b>Falha:</b> o ataque segue contra o alvo original, que ainda pode se defender sem penalidade adicional.

    <p>
    O Escudeiro só pode bloquear se tiver uma Reação disponível. Com uma ordem de proteção, ele bloqueia sozinho, sem novos comandos. A interceptação não permite que ele se desloque nem protege automaticamente contra ataques ou efeitos em área.
    </p>
</toggle>
```

### 3. PERSEGUIDORA DE CONTENÇÃO

Mova a ficha para depois de ESCUDEIRO.

ATUAL

```
<toggle>
<b>PERSEGUIDORA DE CONTENÇÃO</b>

<i>Raro · Robô esférico</i>

Pequena máquina esférica equipada com sensores de rastreamento e um lançador de filamentos reforçados. Persegue criaturas designadas e dispara uma rede de contenção ao se aproximar, restringindo seus movimentos para facilitar a captura.

<b>Espaços:</b> 1<br /><b>Preço:</b> 1.100 Ⱥ

- <b>Atributos:</b> <b><code>Corpo 0</code></b>, <b><code>Mente 1</code></b>
- <b>Limite de PA:</b> 3
- <b>PD:</b> 5
- <b>Perícias:</b> <b><code>Mobilidade 3</code></b>, <b><code>Percepção 2</code></b>, <b><code>Furtividade 1</code></b>
- <b>MIT:</b> 0
- <b>Reações:</b> 1 por rodada
- <b>Alcance de Controle:</b> 500 m
- <b>Encaixes modulares:</b> 1
- <b>Regiões:</b> Cabeça (sensores de rastreamento), Tronco (chassi, processamento e módulo de contenção), Braços (lançador de filamentos e membros auxiliares retráteis), Pernas (locomoção omnidirecional)
- <b>Sistemas:</b> câmera, câmera térmica, corpo esférico motorizado, braços retráteis, lançador de rede e módulo de contenção consumível
- <b>Rotinas:</b> localizar, perseguir, contornar e conter

<b>AÇÕES</b>

- <b>DESLOCAR-SE</b> <b><code>1 PA</code></b>
  <p>
  Percorre até 12 m pelo solo utilizando sua locomoção omnidirecional. Pode realizar mudanças bruscas de direção e transpor pequenos obstáculos compatíveis com suas dimensões, com auxílio dos membros retráteis.
  </p>
- <b>LANÇAR REDE</b> <b><code>2 PA</code></b>
  <p>
  A Perseguidora dispara uma rede de filamentos reforçados contra uma criatura a até 1 m, envolvendo seus membros e restringindo seus movimentos.
  </p>

  <p>
  O alvo pode utilizar Esquivar contra CD 11. Em falha, fica <b><code>Imobilizado</code></b>.
  </p>

  <p>
  A criatura pode utilizar Escapar <b><code>2 PA</code></b>, realizando um teste de <b><code>Luta</code></b> ou <b><code>Vigor</code></b> contra CD 11 para romper ou remover a contenção.
  </p>

  <p>
  A rede permanece no alvo após o disparo, independentemente da posição da Perseguidora.
  </p>

  <p>
  O disparo consome o módulo de contenção, independentemente do resultado.
  </p>

<b>CARACTERÍSTICAS</b>

- <b>BUSCA AUTÔNOMA</b>
  <p>
  Ao receber a designação de uma criatura, a Perseguidora utiliza seus sensores e Rotinas para persegui-la, identificando trajetos acessíveis e contornando obstáculos. Se perder o alvo, procura restabelecer o contato a partir da última localização conhecida.
  </p>
- <b>MÓDULO CONSUMÍVEL</b>
  <p>
  A Perseguidora permanece operacional após lançar a rede. Para utilizar Lançar Rede novamente, instale um novo Módulo de Contenção, conforme Consumíveis de Reposição.
  </p>
</toggle>
```

NOVO

```
<toggle>
<b>PERSEGUIDORA DE CONTENÇÃO</b>

<i>Raro · Robô esférico</i>

Pequena máquina esférica equipada com sensores de rastreamento e um lançador de filamentos reforçados. Persegue criaturas designadas e dispara uma rede de contenção ao se aproximar, restringindo seus movimentos para facilitar a captura.

<b>Espaços:</b> 1

<b>Preço:</b> 1.100 Ⱥ

- <b>Atributos:</b> <b><code>Corpo 0</code></b>, <b><code>Mente 1</code></b>
- <b>Limite de PA:</b> 3
- <b>PD:</b> 5
- <b>Perícias:</b> <b><code>Mobilidade 3</code></b>, <b><code>Percepção 2</code></b>, <b><code>Furtividade 1</code></b>
- <b>MIT:</b> 0
- <b>Reações:</b> 1 por rodada
- <b>Alcance de Controle:</b> 500 m
- <b>CD de Segurança:</b> 11
- <b>Encaixes modulares:</b> 1
- <b>Regiões:</b> Cabeça (sensores de rastreamento), Tronco (chassi, processamento e módulo de contenção), Braços (lançador de filamentos e membros auxiliares retráteis), Pernas (locomoção omnidirecional)
- <b>Sistemas:</b> câmera, câmera térmica, corpo esférico motorizado, braços retráteis, lançador de rede e módulo de contenção consumível
- <b>Rotinas:</b> localizar, perseguir, contornar e conter

<b>AÇÕES</b>

- <b>DESLOCAR-SE</b> <b><code>1 PA</code></b>
  <p>
  Percorre até 12 m pelo solo e transpõe pequenos obstáculos compatíveis com suas dimensões, com ajuda dos membros retráteis.
  </p>
- <b>LANÇAR REDE</b> <b><code>2 PA</code></b>
  <p>
  Dispara uma rede de filamentos reforçados contra uma criatura de tamanho até Grande, a até 1 m, para envolver seus membros e restringir seus movimentos. A criatura pode <b><code>Esquivar</code></b> contra CD 11. Em caso de falha, ela fica <b><code>Imobilizada</code></b> até se soltar, mesmo que a Perseguidora se afaste.
  </p>

  <p>
  Para se soltar, a criatura usa <b><code>Escapar</code></b> <b><code>2 PA</code></b>, com um teste de <b><code>Luta</code></b> ou <b><code>Vigor</code></b> contra CD 11. Outra criatura adjacente pode soltá-la com o mesmo custo e o mesmo teste.
  </p>

  <p>
  O disparo gasta o módulo de contenção, acerte ou não.
  </p>

<b>CARACTERÍSTICAS</b>

- <b>BUSCA AUTÔNOMA</b>
  <p>
  Com uma criatura designada, a Perseguidora vai atrás dela sozinha, escolhe trajetos acessíveis e contorna obstáculos. Em combate, os deslocamentos continuam gastando os PA do operador. Se perder o alvo, procura-o a partir da última localização conhecida.
  </p>
- <b>MÓDULO CONSUMÍVEL</b>
  <p>
  A Perseguidora continua operacional depois do disparo. Para lançar outra rede, instale um Módulo de Contenção novo, com 1 minuto de trabalho fora do combate.
  </p>
- <b>VISÃO TÉRMICA</b>
  <p>
  A Perseguidora enxerga fontes de calor a até 20 m através de escuridão, fumaça leve, camuflagem e invisibilidade. Barreiras sólidas bloqueiam a leitura.
  </p>
</toggle>
```

### 4. PERSEGUIDORA ELÉTRICA

ATUAL

```
<toggle>
<b>PERSEGUIDORA ELÉTRICA</b>

<i>Incomum · Robô esférico</i>

Pequena máquina esférica equipada com sensores de rastreamento e um módulo de descarga elétrica. Persegue criaturas designadas e libera uma descarga concentrada ao se aproximar, incapacitando temporariamente o alvo sem destruir o próprio chassi.

<b>Espaços:</b> 1<br /><b>Preço:</b> 850 Ⱥ

- <b>Atributos:</b> <b><code>Corpo 0</code></b>, <b><code>Mente 1</code></b>
- <b>Limite de PA:</b> 3
- <b>PD:</b> 5
- <b>Perícias:</b> <b><code>Mobilidade 3</code></b>, <b><code>Percepção 2</code></b>, <b><code>Furtividade 1</code></b>
- <b>MIT:</b> 0
- <b>Reações:</b> 1 por rodada
- <b>Alcance de Controle:</b> 500 m
- <b>Encaixes modulares:</b> 1
- <b>Regiões:</b> Cabeça (sensores de rastreamento), Tronco (chassi, processamento e módulo elétrico), Braços (eletrodos e membros auxiliares retráteis), Pernas (locomoção omnidirecional)
- <b>Sistemas:</b> câmera, câmera térmica, corpo esférico motorizado, braços retráteis, eletrodos e módulo elétrico consumível
- <b>Rotinas:</b> localizar, perseguir, contornar e descarregar

<b>AÇÕES</b>

- <b>DESLOCAR-SE</b> <b><code>1 PA</code></b>
  <p>
  Percorre até 12 m pelo solo utilizando sua locomoção omnidirecional. Pode realizar mudanças bruscas de direção e transpor pequenos obstáculos compatíveis com suas dimensões, com auxílio dos membros retráteis.
  </p>
- <b>DESCARGA ELÉTRICA</b> <b><code>2 PA</code></b>
  <p>
  A Perseguidora libera uma descarga elétrica concentrada contra uma criatura a até 1 m.
  </p>

  <p>
  O alvo pode utilizar Resistir contra CD 11. Em falha, fica <b><code>Atordoado</code></b> até o fim de seu próximo turno.
  </p>

  <p>
  A descarga consome o módulo elétrico, independentemente do resultado.
  </p>

<b>CARACTERÍSTICAS</b>

- <b>BUSCA AUTÔNOMA</b>
  <p>
  Ao receber a designação de uma criatura, a Perseguidora utiliza seus sensores e Rotinas para persegui-la, identificando trajetos acessíveis e contornando obstáculos. Se perder o alvo, procura restabelecer o contato a partir da última localização conhecida.
  </p>
- <b>MÓDULO CONSUMÍVEL</b>
  <p>
  A Perseguidora permanece operacional após a descarga. Para utilizar Descarga Elétrica novamente, instale um novo Módulo de Descarga Elétrica, conforme Consumíveis de Reposição.
  </p>
</toggle>
```

NOVO

```
<toggle>
<b>PERSEGUIDORA ELÉTRICA</b>

<i>Incomum · Robô esférico</i>

Pequena máquina esférica equipada com sensores de rastreamento e um módulo de descarga elétrica. Persegue criaturas designadas e libera uma descarga concentrada ao se aproximar, incapacitando temporariamente o alvo sem destruir o próprio chassi.

<b>Espaços:</b> 1

<b>Preço:</b> 850 Ⱥ

- <b>Atributos:</b> <b><code>Corpo 0</code></b>, <b><code>Mente 1</code></b>
- <b>Limite de PA:</b> 3
- <b>PD:</b> 5
- <b>Perícias:</b> <b><code>Mobilidade 3</code></b>, <b><code>Percepção 2</code></b>, <b><code>Furtividade 1</code></b>
- <b>MIT:</b> 0
- <b>Reações:</b> 1 por rodada
- <b>Alcance de Controle:</b> 500 m
- <b>CD de Segurança:</b> 8
- <b>Encaixes modulares:</b> 1
- <b>Regiões:</b> Cabeça (sensores de rastreamento), Tronco (chassi, processamento e módulo elétrico), Braços (eletrodos e membros auxiliares retráteis), Pernas (locomoção omnidirecional)
- <b>Sistemas:</b> câmera, câmera térmica, corpo esférico motorizado, braços retráteis, eletrodos e módulo elétrico consumível
- <b>Rotinas:</b> localizar, perseguir, contornar e descarregar

<b>AÇÕES</b>

- <b>DESLOCAR-SE</b> <b><code>1 PA</code></b>
  <p>
  Percorre até 12 m pelo solo e transpõe pequenos obstáculos compatíveis com suas dimensões, com ajuda dos membros retráteis.
  </p>
- <b>DESCARGA ELÉTRICA</b> <b><code>2 PA</code></b>
  <p>
  Libera uma descarga contra uma criatura a até 1 m, que faz um teste de <b><code>Vigor</code></b> contra CD 11. Em caso de falha, ela fica <b><code>Atordoada</code></b> até o fim do próximo turno dela.
  </p>

  <p>
  A descarga gasta o módulo elétrico, funcione ou não.
  </p>

<b>CARACTERÍSTICAS</b>

- <b>BUSCA AUTÔNOMA</b>
  <p>
  Com uma criatura designada, a Perseguidora vai atrás dela sozinha, escolhe trajetos acessíveis e contorna obstáculos. Em combate, os deslocamentos continuam gastando os PA do operador. Se perder o alvo, procura-o a partir da última localização conhecida.
  </p>
- <b>MÓDULO CONSUMÍVEL</b>
  <p>
  A Perseguidora continua operacional depois da descarga. Para usar Descarga Elétrica de novo, instale um Módulo de Descarga Elétrica novo, com 1 minuto de trabalho fora do combate.
  </p>
- <b>VISÃO TÉRMICA</b>
  <p>
  A Perseguidora enxerga fontes de calor a até 20 m através de escuridão, fumaça leve, camuflagem e invisibilidade. Barreiras sólidas bloqueiam a leitura.
  </p>
</toggle>
```

### 5. PERSEGUIDORA EXPLOSIVA

Mova a ficha para depois de PERSEGUIDORA ELÉTRICA.

ATUAL

```
<toggle>
<b>PERSEGUIDORA EXPLOSIVA</b>

<i>Raro · Robô esférico</i>

Pequena máquina esférica equipada com sensores de rastreamento, locomoção omnidirecional e uma carga explosiva. Persegue autonomamente uma criatura designada, contornando obstáculos até alcançar uma posição adequada para detonar.

<b>Espaços:</b> 1<br /><b>Preço:</b> 650 Ⱥ

- <b>Atributos:</b> <b><code>Corpo 0</code></b>, <b><code>Mente 1</code></b>
- <b>Limite de PA:</b> 3
- <b>PD:</b> 5
- <b>Perícias:</b> <b><code>Mobilidade 3</code></b>, <b><code>Percepção 2</code></b>, <b><code>Furtividade 1</code></b>
- <b>MIT:</b> 0
- <b>Reações:</b> 1 por rodada
- <b>Alcance de Controle:</b> 500 m
- <b>Encaixes modulares:</b> 1
- <b>Regiões:</b> Cabeça (sensores de rastreamento), Tronco (chassi, processamento e carga explosiva), Braços (membros auxiliares retráteis), Pernas (locomoção omnidirecional)
- <b>Sistemas:</b> câmera, câmera térmica, corpo esférico motorizado, braços retráteis e carga explosiva integrada
- <b>Rotinas:</b> localizar, perseguir, contornar e detonar

<b>AÇÕES</b>

- <b>DESLOCAR-SE</b> <b><code>1 PA</code></b>
  <p>
  Percorre até 12 m pelo solo utilizando sua locomoção omnidirecional. Pode realizar mudanças bruscas de direção e transpor pequenos obstáculos compatíveis com suas dimensões, com auxílio dos membros retráteis.
  </p>
- <b>DETONAR</b> <b><code>2 PA</code></b>
  <p>
  A Perseguidora detona sua carga quando estiver a até 1 m do alvo, causando 1d6 de dano contundente + 1d6 de dano ígneo a todas as criaturas em um raio de 2 m.
  </p>

  <p>
  As criaturas atingidas podem utilizar Esquivar contra CD 11. Em sucesso, sofrem metade do dano, arredondada para baixo.
  </p>

<b>CARACTERÍSTICAS</b>

- <b>BUSCA AUTÔNOMA</b>
  <p>
  Ao receber a designação de uma criatura, a Perseguidora utiliza seus sensores e Rotinas para persegui-la, identificando trajetos acessíveis e contornando obstáculos. Se perder o alvo, procura restabelecer o contato a partir da última localização conhecida.
  </p>
- <b>CARGA DESCARTÁVEL</b>
  <p>
  A detonação destrói a máquina. A Perseguidora Explosiva não pode ser recuperada ou rearmada após utilizar sua carga.
  </p>
</toggle>
```

NOVO

```
<toggle>
<b>PERSEGUIDORA EXPLOSIVA</b>

<i>Raro · Robô esférico</i>

Pequena máquina esférica equipada com sensores de rastreamento, locomoção omnidirecional e uma carga explosiva. Persegue autonomamente uma criatura designada, contornando obstáculos até alcançar uma posição adequada para detonar.

<b>Espaços:</b> 1

<b>Preço:</b> 650 Ⱥ

- <b>Atributos:</b> <b><code>Corpo 0</code></b>, <b><code>Mente 1</code></b>
- <b>Limite de PA:</b> 3
- <b>PD:</b> 5
- <b>Perícias:</b> <b><code>Mobilidade 3</code></b>, <b><code>Percepção 2</code></b>, <b><code>Furtividade 1</code></b>
- <b>MIT:</b> 0
- <b>Reações:</b> 1 por rodada
- <b>Alcance de Controle:</b> 500 m
- <b>CD de Segurança:</b> 11
- <b>Encaixes modulares:</b> 1
- <b>Regiões:</b> Cabeça (sensores de rastreamento), Tronco (chassi, processamento e carga explosiva), Braços (membros auxiliares retráteis), Pernas (locomoção omnidirecional)
- <b>Sistemas:</b> câmera, câmera térmica, corpo esférico motorizado, braços retráteis e carga explosiva integrada
- <b>Rotinas:</b> localizar, perseguir, contornar e detonar

<b>AÇÕES</b>

- <b>DESLOCAR-SE</b> <b><code>1 PA</code></b>
  <p>
  Percorre até 12 m pelo solo e transpõe pequenos obstáculos compatíveis com suas dimensões, com ajuda dos membros retráteis.
  </p>
- <b>DETONAR</b> <b><code>2 PA</code></b>
  <p>
  Detona sua carga e causa <b>1d10 de dano contundente</b> e <b>1d6 de dano ígneo</b> a criaturas, objetos e estruturas a até 2 m. Uma criatura que <b><code>Esquivar</code></b> contra CD 11 sofre metade do dano, arredondada para baixo.
  </p>

<b>CARACTERÍSTICAS</b>

- <b>BUSCA AUTÔNOMA</b>
  <p>
  Com uma criatura designada, a Perseguidora vai atrás dela sozinha, escolhe trajetos acessíveis e contorna obstáculos. Em combate, os deslocamentos continuam gastando os PA do operador. Se perder o alvo, procura-o a partir da última localização conhecida.
  </p>
- <b>CARGA DESCARTÁVEL</b>
  <p>
  A detonação destrói a máquina, que não pode ser recuperada nem rearmada.
  </p>
- <b>VISÃO TÉRMICA</b>
  <p>
  A Perseguidora enxerga fontes de calor a até 20 m através de escuridão, fumaça leve, camuflagem e invisibilidade. Barreiras sólidas bloqueiam a leitura.
  </p>
</toggle>
```

## CONSUMÍVEIS DE REPOSIÇÃO

### 6. Abertura e tabela

ATUAL

```
Os componentes abaixo repõem os consumíveis dos Sistemas integrados das Perseguidoras. Não ocupam Encaixes modulares de personalização.

| Consumível | Compatibilidade | Espaços | Preço (Ⱥ) |
| --- | --- | --- | --- |
| Módulo de Descarga Elétrica | Perseguidora Elétrica | 1 | 150 |
| Módulo de Contenção | Perseguidora de Contenção | 1 | 200 |
```

NOVO

```
Os componentes abaixo repõem o módulo gasto de uma Perseguidora. Eles não ocupam Encaixes modulares.

| Consumível | Compatibilidade | Raridade | Espaços | Preço (Ⱥ) |
| --- | --- | --- | --- | --- |
| Módulo de Contenção | Perseguidora de Contenção | Raro | 1 | 200 |
| Módulo de Descarga Elétrica | Perseguidora Elétrica | Incomum | 1 | 150 |
```

### 7. MÓDULO DE CONTENÇÃO

Mova a ficha para antes de MÓDULO DE DESCARGA ELÉTRICA.

ATUAL

```
<toggle>
<b>MÓDULO DE CONTENÇÃO</b>

Componente consumível compatível exclusivamente com a Perseguidora de Contenção. Substituir um módulo utilizado permite executar Lançar Rede novamente, seguindo os custos e efeitos da ação. Exige acesso físico à máquina e 1 minuto de trabalho fora do combate.

<b>Espaços:</b> 1<br /><b>Preço:</b> 200 Ⱥ
</toggle>
```

NOVO

```
<toggle>
<b>MÓDULO DE CONTENÇÃO</b>

Componente consumível compatível apenas com a Perseguidora de Contenção. Substitui o módulo gasto e permite usar Lançar Rede mais uma vez. A troca exige acesso físico à máquina e 1 minuto de trabalho, fora do combate.

<b>Espaços:</b> 1

<b>Raridade:</b> Raro

<b>Preço:</b> 200 Ⱥ
</toggle>
```

### 8. MÓDULO DE DESCARGA ELÉTRICA

ATUAL

```
<toggle>
<b>MÓDULO DE DESCARGA ELÉTRICA</b>

Componente consumível compatível exclusivamente com a Perseguidora Elétrica. Substituir um módulo utilizado permite executar Descarga Elétrica novamente, seguindo os custos e efeitos da ação. Exige acesso físico à máquina e 1 minuto de trabalho fora do combate.

<b>Espaços:</b> 1<br /><b>Preço:</b> 150 Ⱥ
</toggle>
```

NOVO

```
<toggle>
<b>MÓDULO DE DESCARGA ELÉTRICA</b>

Componente consumível compatível apenas com a Perseguidora Elétrica. Substitui o módulo gasto e permite usar Descarga Elétrica mais uma vez. A troca exige acesso físico à máquina e 1 minuto de trabalho, fora do combate.

<b>Espaços:</b> 1

<b>Raridade:</b> Incomum

<b>Preço:</b> 150 Ⱥ
</toggle>
```

## Mudanças de regra aprovadas

Já estão nos blocos NOVO.

- **Item 2, Escudeiro:** um empate também intercepta o ataque.
- **Item 3, Perseguidora de Contenção:** a rede prende criaturas de tamanho até Grande; outra criatura adjacente pode soltar quem está preso.
- **Item 4, Perseguidora Elétrica:** o alvo faz um teste de `Vigor`, sem gastar Reação.
- **Item 5, Perseguidora Explosiva:** 1d10 contundente + 1d6 ígneo, também contra objetos e estruturas, e pode detonar sem um alvo ao lado.
- **Itens 6 a 8, consumíveis:** Módulo de Contenção, Raro; Módulo de Descarga Elétrica, Incomum.

## Decisões já aprovadas que entram aqui

- **Rodada 1:** linha CD de Segurança, 11 na Colmeia, no Escudeiro e nas Perseguidoras de Contenção e Explosiva, e 8 na Elétrica.
- **Rodada 2:** Visão Térmica a até 20 m nas três Perseguidoras.

## Para outros capítulos

- **23. ARSENAL:** a Perseguidora Explosiva causa o mesmo dano da Granada Explosiva. Se o dano da granada mudar, mudar também aqui.
