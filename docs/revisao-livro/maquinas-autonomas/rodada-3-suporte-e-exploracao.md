# MÁQUINAS AUTÔNOMAS · Rodada 3 · Suporte e Exploração

Página no Notion: 27. MÁQUINAS AUTÔNOMAS (https://app.notion.com/p/4310a136355281eab4b9c659688555f5)
Texto atual conferido com o Notion em 27/12/2026.
Situação: aprovada em 27/12/2026, com as mudanças de regra já nos blocos NOVO.

## Como aplicar

- Cada item traz o bloco ATUAL, copiado literalmente da página, e o bloco NOVO.
- Localize o bloco ATUAL e substitua pelo NOVO. Não reescreva nem "melhore" o texto.
- Preserve o que não aparece aqui: toggles, títulos, divisores, imagens e menções.
- Se um bloco ATUAL não for encontrado exatamente, pare e avise; não adapte por conta própria.

## SUPORTE E EXPLORAÇÃO

### 1. MULA

ATUAL

```
<toggle>
<b>MULA</b>

<i>Incomum · Robô</i>

Robô quadrúpede de chassi robusto, equipado com suportes dorsais, guincho e mecanismos de recolhimento. Projetado para transportar suprimentos, recuperar materiais e evacuar pessoas incapacitadas, acompanha trajetos e executa operações de carga autonomamente.

<b>Espaços:</b> Carga<br /><b>Preço:</b> 1.400 Ⱥ

- <b>Atributos:</b> <b><code>Corpo 3</code></b>, <b><code>Mente 1</code></b>
- <b>Limite de PA:</b> 3
- <b>PD:</b> 14
- <b>Perícias:</b> <b><code>Mobilidade 2</code></b>, <b><code>Percepção 1</code></b>, <b><code>Finesse 1</code></b>
- <b>MIT:</b> 0
- <b>Reações:</b> 1 por rodada
- <b>Alcance de Controle:</b> 500 m
- <b>Encaixes modulares:</b> 2
- <b>Regiões:</b> Cabeça (sensores e navegação), Tronco (chassi, compartimentos e guincho), Braços (membros anteriores e mecanismos de recolhimento), Pernas (membros posteriores e estabilizadores)
- <b>Sistemas:</b> suportes de carga ajustáveis, compartimentos de carga, guincho motorizado, braços mecânicos, berço retrátil de transporte e sensores de navegação
- <b>Rotinas:</b> acompanhar, transportar, recolher, entregar e retornar
- <b>Capacidade de Transporte:</b> 10 Espaços, uma Carga compatível ou uma criatura de porte compatível

<b>AÇÕES</b>

- <b>DESLOCAR-SE</b> <b><code>1 PA</code></b>
  <p>
  Percorre até 10 m utilizando suas quatro pernas articuladas. Pode atravessar terrenos irregulares, degraus e pequenos obstáculos compatíveis com suas dimensões e com a carga transportada.
  </p>
- <b>INTERAGIR</b> <b><code>1 PA</code></b>
  <p>
  Utiliza seus mecanismos de manipulação para pegar, posicionar, entregar ou soltar objetos pequenos e acessíveis. Quando a operação exigir precisão ou apresentar dificuldade relevante, realiza um teste de <b><code>Finesse</code></b>.
  </p>
- <b>RECOLHER</b> <b><code>2 PA</code></b>
  <p>
  Utiliza seu guincho e mecanismos de recolhimento para levantar, acomodar e prender uma Carga compatível ou uma criatura incapacitada ou que consinta com o transporte.
  </p>

  <p>
  O alvo precisa estar ao alcance dos mecanismos de recolhimento, e deve haver espaço suficiente para a operação. Objetos presos ao ambiente ou obstáculos que dificultem o recolhimento podem exigir ações ou testes adicionais.
  </p>

<b>CARACTERÍSTICAS</b>

- <b>RECOLHIMENTO AUTÔNOMO</b>
  <p>
  A Mula pode receber ordens para recuperar cargas ou criaturas e transportá-las até um destino designado, utilizando suas Rotinas de navegação e recolhimento.
  </p>

  <p>
  Sua estrutura admite três configurações alternativas de transporte:
  </p>

  - <b>Equipamentos:</b> até 10 Espaços em compartimentos e suportes externos.
  - <b>Carga:</b> um objeto classificado como Carga, desde que suas dimensões e peso sejam compatíveis com a estrutura.
  - <b>Evacuação:</b> uma criatura de porte compatível, acomodada e presa ao berço de transporte.

  <p>
  Essas configurações não são cumulativas. A Mula precisa descarregar ou reorganizar seus suportes antes de substituir uma configuração ocupada por outra.
  </p>

  <p>
  Objetos e criaturas precisam caber fisicamente na estrutura e permanecer presos durante o deslocamento.
  </p>

  <p>
  Enquanto transporta uma carga compatível, a Mula mantém seu deslocamento normal, desde que o terreno permita sua passagem.
  </p>
</toggle>
```

NOVO

```
<toggle>
<b>MULA</b>

<i>Incomum · Robô</i>

Robô quadrúpede de chassi robusto, equipado com suportes dorsais, guincho e mecanismos de recolhimento. Projetado para transportar suprimentos, recuperar materiais e evacuar pessoas incapacitadas, acompanha trajetos e executa operações de carga autonomamente.

<b>Espaços:</b> Carga

<b>Preço:</b> 1.400 Ⱥ

- <b>Atributos:</b> <b><code>Corpo 3</code></b>, <b><code>Mente 1</code></b>
- <b>Limite de PA:</b> 3
- <b>PD:</b> 14
- <b>Perícias:</b> <b><code>Mobilidade 2</code></b>, <b><code>Percepção 1</code></b>, <b><code>Finesse 1</code></b>
- <b>MIT:</b> 0
- <b>Reações:</b> 1 por rodada
- <b>Alcance de Controle:</b> 500 m
- <b>CD de Segurança:</b> 8
- <b>Encaixes modulares:</b> 2
- <b>Regiões:</b> Cabeça (sensores e navegação), Tronco (chassi, compartimentos e guincho), Braços (membros anteriores e mecanismos de recolhimento), Pernas (membros posteriores e estabilizadores)
- <b>Sistemas:</b> suportes de carga ajustáveis, compartimentos de carga, guincho motorizado, braços mecânicos, berço retrátil de transporte e sensores de navegação
- <b>Rotinas:</b> acompanhar, transportar, recolher, entregar e retornar
- <b>Capacidade de Transporte:</b> 10 Espaços, uma Carga ou uma criatura de tamanho até Médio

<b>AÇÕES</b>

- <b>DESLOCAR-SE</b> <b><code>1 PA</code></b>
  <p>
  Percorre até 10 m com suas quatro pernas articuladas e transpõe degraus e pequenos obstáculos compatíveis com suas dimensões e com a carga. Ignora terreno difícil causado pelas condições da superfície, como entulho, lama e areia.
  </p>
- <b>INTERAGIR</b> <b><code>1 PA</code></b>
  <p>
  Pega, posiciona, entrega ou solta objetos pequenos e acessíveis. Quando a operação exigir precisão ou apresentar dificuldade relevante, faz um teste de <b><code>Finesse</code></b>.
  </p>
- <b>RECOLHER</b> <b><code>2 PA</code></b>
  <p>
  Com o guincho e os braços mecânicos, levanta, acomoda e prende uma Carga ou uma criatura incapacitada ou que aceite o transporte. O alvo precisa estar a até 10 m, com o caminho do cabo livre. Se estiver preso ou bloqueado, o recolhimento pode exigir outras ações ou testes. Soltar o que transporta custa <b><code>Interagir</code></b> <b><code>1 PA</code></b>.
  </p>

<b>CARACTERÍSTICAS</b>

- <b>RECOLHIMENTO AUTÔNOMO</b>
  <p>
  Com uma ordem, a Mula busca cargas ou criaturas e as leva até o destino indicado. Ela transporta uma destas opções por vez:
  </p>

  - <b>Equipamentos:</b> até 10 Espaços, em compartimentos e suportes externos.
  - <b>Carga:</b> um objeto classificado como Carga, com dimensões e peso compatíveis com a estrutura.
  - <b>Evacuação:</b> uma criatura de tamanho até Médio, presa ao berço de transporte.

  <p>
  Para trocar de opção, ela precisa descarregar o que transporta ou reorganizar os suportes. A carga não reduz seu deslocamento.
  </p>
</toggle>
```

### 2. OPERÁRIO

ATUAL

```
<toggle>
<b>OPERÁRIO</b>

<i>Incomum · Robô voador</i>

Robô voador de manutenção, equipado com braços articulados, ferramentas industriais e mecanismos de ancoragem. Projetado para executar reparos, instalar componentes e realizar intervenções técnicas em locais perigosos ou de difícil acesso, operando autonomamente conforme as instruções recebidas.

<b>Espaços:</b> 3<br /><b>Preço:</b> 1.500 Ⱥ

- <b>Atributos:</b> <b><code>Corpo 1</code></b>, <b><code>Mente 2</code></b>
- <b>Limite de PA:</b> 3
- <b>PD:</b> 8
- <b>Perícias:</b> <b><code>Engenharia 3</code></b>, <b><code>Finesse 2</code></b>, <b><code>Percepção 1</code></b>
- <b>MIT:</b> 0
- <b>Reações:</b> 1 por rodada
- <b>Alcance de Controle:</b> 500 m
- <b>Encaixes modulares:</b> 1
- <b>Regiões:</b> Cabeça (sensores de inspeção), Tronco (chassi, processamento e ferramentas integradas), Braços (manipuladores articulados), Pernas (propulsores e mecanismos de ancoragem)
- <b>Sistemas:</b> dois braços mecânicos, soldador, cortador, ferramentas de montagem, sensores de inspeção, grampos de fixação e Kit de Reparo integrado (3 cargas)
- <b>Rotinas:</b> inspecionar, instalar, desmontar, reparar, transportar e retornar

<b>AÇÕES</b>

- <b>DESLOCAR-SE</b> <b><code>1 PA</code></b>
  <p>
  Voa até 12 m, podendo pairar e realizar deslocamentos verticais. Seus sistemas de estabilização permitem executar operações leves enquanto permanece suspenso.
  </p>
- <b>INTERAGIR</b> <b><code>1 PA</code></b>
  <p>
  Utiliza seus manipuladores e ferramentas integradas para segurar, posicionar, conectar ou remover pequenos componentes. Pode realizar cortes, soldagens e outras operações técnicas compatíveis com suas ferramentas, utilizando testes de <b><code>Engenharia</code></b> ou <b><code>Finesse</code></b> quando necessário.
  </p>

  <p>
  Trabalhos mais complexos podem exigir tempo, materiais e procedimentos adicionais, conforme sua natureza.
  </p>
- <b>REPARAR</b> <b><code>3 PA</code></b>
  <p>
  Utiliza o Kit de Reparo integrado para restaurar PD ou MIT de um equipamento, objeto, máquina ou veículo danificado.
  </p>

  <p>
  Realiza um teste de <b><code>Engenharia</code></b> contra a CD definida pelo narrador.
  </p>

  - <b>Sucesso:</b> restaura 1d6 PD ou MIT.
  - <b>Falha:</b> restaura metade do resultado, arredondada para baixo.
  - <b>Consumo:</b> 1 carga do Kit de Reparo integrado.

  <p>
  A recuperação de MIT e PD segue as regras do Kit de Reparo de <b><mention url="https://app.notion.com/p/4310a1363552816aad56fc0bb61a4bf2">24. UTILIDADES</mention></b>.
  </p>

<b>CARACTERÍSTICAS</b>

- <b>OFICINA EMBARCADA</b>
  <p>
  O Operário possui ferramentas integradas para executar procedimentos programados de manutenção, montagem, desmontagem e reparo em equipamentos e estruturas acessíveis.
  </p>

  <p>
  Seus mecanismos de ancoragem permitem fixar-se a superfícies compatíveis, estabilizando o chassi para realizar operações que exijam força ou precisão. A fixação pode ser realizada como parte de uma interação normal.
  </p>

  <p>
  Trabalhos que exijam peças, materiais ou consumíveis específicos continuam dependendo desses recursos.
  </p>

  <p>
  Para repor todas as cargas do Kit de Reparo integrado, consuma um novo Kit de Reparo. Os efeitos dos reparos seguem <b><mention url="https://app.notion.com/p/4310a1363552816aad56fc0bb61a4bf2">24. UTILIDADES</mention></b>.
  </p>
</toggle>
```

NOVO

```
<toggle>
<b>OPERÁRIO</b>

<i>Incomum · Robô voador</i>

Robô voador de manutenção, equipado com braços articulados, ferramentas industriais e mecanismos de ancoragem. Projetado para executar reparos, instalar componentes e realizar intervenções técnicas em locais perigosos ou de difícil acesso, operando autonomamente conforme as instruções recebidas.

<b>Espaços:</b> 3

<b>Preço:</b> 1.500 Ⱥ

- <b>Atributos:</b> <b><code>Corpo 1</code></b>, <b><code>Mente 2</code></b>
- <b>Limite de PA:</b> 3
- <b>PD:</b> 8
- <b>Perícias:</b> <b><code>Engenharia 3</code></b>, <b><code>Finesse 2</code></b>, <b><code>Percepção 1</code></b>
- <b>MIT:</b> 0
- <b>Reações:</b> 1 por rodada
- <b>Alcance de Controle:</b> 500 m
- <b>CD de Segurança:</b> 8
- <b>Encaixes modulares:</b> 1
- <b>Regiões:</b> Cabeça (sensores de inspeção), Tronco (chassi, processamento e ferramentas integradas), Braços (manipuladores articulados), Pernas (propulsores e mecanismos de ancoragem)
- <b>Sistemas:</b> dois braços mecânicos, soldador, cortador, ferramentas de montagem, sensores de inspeção, grampos de fixação e Kit de Reparo integrado (3 usos)
- <b>Rotinas:</b> inspecionar, instalar, desmontar, reparar, transportar e retornar

<b>AÇÕES</b>

- <b>DESLOCAR-SE</b> <b><code>1 PA</code></b>
  <p>
  Voa até 12 m em qualquer direção e pode pairar. Enquanto paira, consegue executar operações leves.
  </p>
- <b>INTERAGIR</b> <b><code>1 PA</code></b>
  <p>
  Segura, posiciona, conecta ou remove pequenos componentes. Também corta, solda e realiza outras operações compatíveis com suas ferramentas, com testes de <b><code>Engenharia</code></b> ou <b><code>Finesse</code></b> quando necessário. Trabalhos mais complexos podem exigir tempo, materiais e outros procedimentos.
  </p>
- <b>REPARAR</b> <b><code>3 PA</code></b>
  <p>
  Gasta 1 dos 3 usos do Kit de Reparo integrado e faz um teste de <b><code>Engenharia</code></b> contra CD 10 para reparar um equipamento, objeto, drone, robô ou veículo danificado. Pode reparar a si mesmo.
  </p>

  <p>
  Em sucesso, restaura <b>1d6 MIT ou PD</b>. Em falha, restaura metade do valor rolado, arredondada para baixo. A distribuição da MIT entre as Regiões segue <b><mention url="https://app.notion.com/p/4310a136355281a384a5eec8b5dbe35b">14. DANO, PROTEÇÃO E RECUPERAÇÃO</mention></b>.
  </p>

<b>CARACTERÍSTICAS</b>

- <b>OFICINA EMBARCADA</b>
  <p>
  O Operário executa procedimentos programados de manutenção, montagem, desmontagem e reparo em equipamentos e estruturas acessíveis. Peças, materiais e consumíveis específicos continuam necessários.
  </p>

  <p>
  Em operações que exijam força ou precisão, ele pode se prender a uma superfície com os grampos, como parte de <b><code>Interagir</code></b>.
  </p>

  <p>
  Para repor os 3 usos do Kit de Reparo integrado, gaste um Kit de Reparo novo e 1 minuto de trabalho, fora do combate.
  </p>
</toggle>
```

### 3. SOCORRISTA

ATUAL

```
<toggle>
<b>SOCORRISTA</b>

<i>Raro · Drone</i>

Drone médico compacto, equipado com sensores biométricos, manipuladores de precisão e compartimentos de suprimentos. Projetado para monitorar pacientes, administrar tratamentos de emergência e prestar primeiros socorros autonomamente, priorizando aqueles em condições críticas.

<b>Espaços:</b> 2<br /><b>Preço:</b> 1.800 Ⱥ

- <b>Atributos:</b> <b><code>Corpo 0</code></b>, <b><code>Mente 2</code></b>
- <b>Limite de PA:</b> 3
- <b>PD:</b> 6
- <b>Perícias:</b> <b><code>Medicina 3</code></b>, <b><code>Mobilidade 1</code></b>, <b><code>Percepção 2</code></b>
- <b>MIT:</b> 0
- <b>Reações:</b> 1 por rodada
- <b>Alcance de Controle:</b> 500 m
- <b>Encaixes modulares:</b> 1
- <b>Regiões:</b> Cabeça (sensores biométricos), Tronco (chassi, processamento e compartimentos médicos), Braços (manipuladores e instrumentos de atendimento), Pernas (propulsores e estabilizadores)
- <b>Sistemas:</b> sensores biométricos, instrumentos médicos, braços mecânicos, propulsores, Medkit integrado (3 usos) e Kit de Estabilização (PV) integrado (1 uso)
- <b>Rotinas:</b> monitorar, examinar, atender, acompanhar e retornar

<b>AÇÕES</b>

- <b>DESLOCAR-SE</b> <b><code>1 PA</code></b>
  <p>
  Voa até 12 m, podendo pairar e realizar deslocamentos verticais. Seus sistemas de estabilização permitem executar procedimentos médicos simples enquanto permanece suspenso.
  </p>
- <b>EXAMINAR</b> <b><code>1 PA</code></b>
  <p>
  Examina uma criatura acessível utilizando seus sensores biométricos e instrumentos de diagnóstico. Pode identificar Ferimentos, alterações fisiológicas e sinais de comprometimento das funções vitais, realizando testes de <b><code>Medicina</code></b> quando necessário.
  </p>
- <b>APLICAR MEDKIT</b> <b><code>2 PA</code></b>
  <p>
  Utiliza seu Medkit integrado para tratar uma criatura adjacente. Realiza um teste de <b><code>Medicina</code></b>, CD 10. Em sucesso, o alvo recupera 1d6 + 2 PV. Em falha, recupera metade do valor rolado, incluindo o modificador, arredondada para baixo.
  </p>

  <p>
  O Medkit possui 3 usos. Cada aplicação consome 1 uso, independentemente do resultado, e segue as regras de <b><mention url="https://app.notion.com/p/4310a136355281378b4acdc4c701bdf5">28. FARMÁCIA E VERTINAS</mention></b>.
  </p>
- <b>ESTABILIZAR</b> <b><code>2 PA</code></b>
  <p>
  Utiliza seu Kit de Estabilização (PV) integrado em uma criatura adjacente que esteja em Colapso físico. Estabiliza o alvo automaticamente, sem teste, interrompendo o avanço do Marcador de Colapso. A criatura não recupera PV nem deixa de estar <b><code>Morrendo</code></b>.
  </p>

  <p>
  <b>Consumo:</b> 1 uso do Kit de Estabilização (PV). Consulte <b><mention url="https://app.notion.com/p/4310a13635528190b074d03af41b9825">13. VIDA, ESTRESSE E MANA</mention></b> e <b><mention url="https://app.notion.com/p/4310a136355281378b4acdc4c701bdf5">28. FARMÁCIA E VERTINAS</mention></b>.
  </p>

<b>CARACTERÍSTICAS</b>

- <b>TRIAGEM AUTÔNOMA</b>
  <p>
  O Socorrista utiliza seus sensores biométricos para monitorar criaturas visíveis a até 10 m, identificando alterações nos sinais vitais e situações que exijam atendimento.
  </p>

  <p>
  Ao receber uma ordem de assistência, o Socorrista identifica e classifica pacientes conforme as prioridades programadas, incluindo aqueles em Colapso ou em condições mais graves. Continua seguindo essas prioridades enquanto possuir suprimentos e conseguir alcançar os alvos.
  </p>

  <p>
  Tratamentos que exijam instalações médicas especializadas continuam dependendo delas.
  </p>

  <p>
  A reposição dos suprimentos e os efeitos dos consumíveis instalados seguem <b><mention url="https://app.notion.com/p/4310a136355281378b4acdc4c701bdf5">28. FARMÁCIA E VERTINAS</mention></b>.
  </p>
</toggle>
```

NOVO

```
<toggle>
<b>SOCORRISTA</b>

<i>Raro · Drone</i>

Drone médico compacto, equipado com sensores biométricos, manipuladores de precisão e compartimentos de suprimentos. Projetado para monitorar pacientes, administrar tratamentos de emergência e prestar primeiros socorros autonomamente, priorizando aqueles em condições críticas.

<b>Espaços:</b> 2

<b>Preço:</b> 1.800 Ⱥ

- <b>Atributos:</b> <b><code>Corpo 0</code></b>, <b><code>Mente 2</code></b>
- <b>Limite de PA:</b> 3
- <b>PD:</b> 6
- <b>Perícias:</b> <b><code>Medicina 3</code></b>, <b><code>Mobilidade 1</code></b>, <b><code>Percepção 2</code></b>
- <b>MIT:</b> 0
- <b>Reações:</b> 1 por rodada
- <b>Alcance de Controle:</b> 500 m
- <b>CD de Segurança:</b> 11
- <b>Encaixes modulares:</b> 1
- <b>Regiões:</b> Cabeça (sensores biométricos), Tronco (chassi, processamento e compartimentos médicos), Braços (manipuladores e instrumentos de atendimento), Pernas (propulsores e estabilizadores)
- <b>Sistemas:</b> sensores biométricos, instrumentos médicos, braços mecânicos, propulsores, Medkit integrado (3 usos) e Kit de Estabilização (PV) integrado (1 uso)
- <b>Rotinas:</b> monitorar, examinar, atender, acompanhar e retornar

<b>AÇÕES</b>

- <b>DESLOCAR-SE</b> <b><code>1 PA</code></b>
  <p>
  Voa até 12 m em qualquer direção e pode pairar. Enquanto paira, consegue executar procedimentos médicos simples.
  </p>
- <b>EXAMINAR</b> <b><code>1 PA</code></b>
  <p>
  Examina uma criatura acessível com seus sensores biométricos e instrumentos de diagnóstico. Identifica Ferimentos, alterações fisiológicas e sinais de comprometimento das funções vitais, com testes de <b><code>Medicina</code></b> quando necessário.
  </p>
- <b>APLICAR MEDKIT</b> <b><code>2 PA</code></b>
  <p>
  Gasta 1 dos 3 usos do Medkit integrado e faz um teste de <b><code>Medicina</code></b> contra CD 10 para tratar uma criatura adjacente. Em sucesso, ela recupera <b>1d6 + 2 PV</b>. Em falha, recupera metade do total, arredondada para baixo.
  </p>
- <b>ESTABILIZAR</b> <b><code>2 PA</code></b>
  <p>
  Gasta o Kit de Estabilização (PV) integrado para estabilizar, sem teste, uma criatura adjacente em Colapso físico. O Marcador de Colapso para de avançar, mas a criatura não recupera PV nem deixa de estar <b><code>Morrendo</code></b>, conforme <b><mention url="https://app.notion.com/p/4310a13635528190b074d03af41b9825">13. VIDA, ESTRESSE E MANA</mention></b>.
  </p>

<b>CARACTERÍSTICAS</b>

- <b>TRIAGEM AUTÔNOMA</b>
  <p>
  Os sensores biométricos monitoram as criaturas visíveis a até 10 m e indicam alterações nos sinais vitais e quem precisa de atendimento.
  </p>

  <p>
  Com uma ordem de assistência, o Socorrista classifica os pacientes conforme as prioridades programadas, como quem está em Colapso ou em condição mais grave. Ele os atende nessa ordem enquanto tiver suprimentos e conseguir alcançá-los.
  </p>

  <p>
  Tratamentos que exigem instalações médicas continuam dependendo delas. Para repor cada suprimento integrado, gaste um item novo do mesmo tipo, Medkit ou Kit de Estabilização (PV), e 1 minuto de trabalho, fora do combate.
  </p>
</toggle>
```

## Mudanças de regra aprovadas

Já estão nos blocos NOVO.

- **Item 1, Mula:** o guincho recolhe a até 10 m; a criatura transportada tem tamanho até Médio; soltar o que transporta custa `Interagir` `1 PA`.
- **Item 2, Operário:** pode reparar a si mesmo; repor os usos do kit gasta um Kit de Reparo novo e 1 minuto.
- **Item 3, Socorrista:** repor os suprimentos gasta um Medkit ou um Kit de Estabilização (PV) novo e 1 minuto.

## Decisões já aprovadas que entram aqui

- **Rodada 1:** linha CD de Segurança, 8 na Mula e no Operário e 11 no Socorrista.
- **Rodada 2:** a Mula ignora terreno difícil causado pelas condições da superfície.
- **24. UTILIDADES:** o Reparar do Operário tem CD 10, e o Kit de Reparo integrado tem 3 usos, não cargas.

## Para outros capítulos

- **28. FARMÁCIA E VERTINAS:** o Medkit e o Kit de Estabilização (PV) do Socorrista batem com as fichas do 28. Se elas mudarem na revisão do 28, mudar também aqui. A ficha do Medkit diz que suas regras valem para os Medkits integrados em Máquinas Autônomas.
