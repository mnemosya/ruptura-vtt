# TRAJES E MOBILIDADE · Rodada 5 · Veículos

Página no Notion: 25. TRAJES E MOBILIDADE (https://app.notion.com/p/4310a136355281d68fb3ed41c1920530)
Texto atual conferido com o Notion em 27/12/2026.
Situação: aprovada em 27/12/2026, com as mudanças de regra listadas abaixo.

## Como aplicar

- Cada item traz o bloco ATUAL, copiado literalmente da página, e o bloco NOVO.
- Localize o bloco ATUAL e substitua pelo NOVO. Não reescreva nem "melhore" o texto.
- As descrições dos veículos não mudam. Nas tabelas de modelos, só muda a Carga do VELYS ATRIUM. Preserve também toggles, títulos, divisores, imagens e menções.
- Se um bloco ATUAL não for encontrado exatamente, pare e avise; não adapte por conta própria.

## Mudanças de regra aprovadas

- Condução: teste de `Reflexos` para reagir a um perigo e de `Finesse` para uma manobra de precisão.
- Segurança em todos os veículos, com os níveis do capítulo 19. Comum: Baixa, mecânica. Incomum: Regular, digital. Raro: Alta, digital.
- VELYS ATRIUM: Carga de Grande (60 Espaços) para Média (30 Espaços).

## REGRAS GERAIS

### 1. Abertura

ATUAL

```
Veículos são meios de transporte independentes, destinados a deslocar uma ou mais pessoas em outra escala. Eles possuem função própria no transporte, na logística, na fuga e no trabalho em Vosek.
```

NOVO

```
Veículos deslocam pessoas e carga em outra escala. Em Vosek, servem ao trabalho, à logística e, quando algo dá errado, à fuga.
```

### 2. ESTATÍSTICAS DE VEÍCULOS

ATUAL

```
<toggle heading="h3">
ESTATÍSTICAS DE VEÍCULOS

- <b>Velocidade:</b> velocidade máxima do modelo. Infraestrutura, tráfego, regulamentação e condições da via continuam limitando o uso cotidiano.
- <b>Capacidade:</b> quantidade de ocupantes que o veículo transporta normalmente.
- <b>Carga:</b> capacidade de transporte de equipamento.
- <b>PD:</b> durabilidade estrutural do veículo. Ao atingir 0 PD, o veículo torna-se inoperante. A natureza dos danos determina se ele pode ser reparado.
- <b>Preço:</b> valor de mercado em Ⱥ.
</toggle>
```

NOVO

```
<toggle heading="h3">
ESTATÍSTICAS DE VEÍCULOS

- <b>Velocidade:</b> velocidade máxima do modelo. Tráfego, regulamentação e condições da via limitam o uso cotidiano.
- <b>Capacidade:</b> quantidade de ocupantes, incluindo quem conduz.
- <b>Carga:</b> quantidade de Espaços disponível para equipamentos, conforme a tabela de CAPACIDADE DE CARGA.
- <b>PD:</b> durabilidade da estrutura. Com 0 PD, o veículo para de funcionar, e o narrador decide se ele ainda pode ser reparado.
- <b>Segurança:</b> nível e tipo da proteção contra acesso não autorizado, conforme a seção SEGURANÇA.
- <b>Encaixes modulares:</b> quantidade de MÓDULOS BORAN que o veículo recebe. Apenas o M8 e o M12 possuem encaixes.
</toggle>
```

### 3. CAPACIDADE DE CARGA, com os toggles novos CONDUÇÃO e SEGURANÇA

ATUAL

```
<toggle heading="h3">
CAPACIDADE DE CARGA

| Categoria | Capacidade |
| --- | --- |
| Mínima | 5 espaços |
| Pequena | 15 espaços |
| Média | 30 espaços |
| Grande | 60 espaços |
| Muito Grande | 120 espaços |

A capacidade em Espaços está condicionada às dimensões físicas do compartimento. Itens classificados como Carga exigem acomodação apropriada.
</toggle>
```

NOVO

```
<toggle heading="h3">
CAPACIDADE DE CARGA

| Categoria | Capacidade |
| --- | --- |
| Mínima | 5 Espaços |
| Pequena | 15 Espaços |
| Média | 30 Espaços |
| Grande | 60 Espaços |
| Muito Grande | 120 Espaços |

O item precisa caber no compartimento. Itens classificados como Carga exigem acomodação apropriada, como uma caçamba ou uma baia.
</toggle>

<toggle heading="h3">
CONDUÇÃO

Conduzir em condições normais não exige teste. Em perseguições, manobras arriscadas ou vias ruins, o narrador pode pedir um teste de <b><code>Reflexos</code></b>, para reagir a um perigo, ou de <b><code>Finesse</code></b>, para executar uma manobra de precisão. Em caso de falha, o veículo perde velocidade, sai da rota ou bate. O dano de uma batida segue COLISÕES E ESMAGAMENTOS, em <b><mention url="https://app.notion.com/p/4310a13635528135a422df8cb7d0f584">16. PERIGOS E AMBIENTES</mention></b>.
</toggle>

<toggle heading="h3">
SEGURANÇA

A ficha indica a proteção do veículo, resolvida conforme <b><mention url="https://app.notion.com/p/4310a13635528146bb70ca9d2b7d3523">19. ACESSOS E SEGURANÇA</mention></b>. Superá-la abre o veículo e permite ligá-lo. Como Contramedida, ele aciona o alarme; os modelos Raros também travam e enviam a localização ao proprietário.

<b><code>Arrombar</code></b> uma porta ou quebrar um vidro dá acesso ao interior, mas não permite ligar o veículo.

Veículos são registrados e rastreáveis, o que dificulta usar ou vender um modelo roubado.
</toggle>
```

### 4. SISTEMAS SINÁPTICOS

ATUAL

```
<toggle heading="h3">
SISTEMAS SINÁPTICOS

Veículos tecnológicos podem possuir sistemas embarcados conectados à Malha, permitindo acesso remoto a informações, controles auxiliares e, em modelos compatíveis, funções de condução.

As possibilidades de interação dependem da arquitetura do veículo:

- <b>Sistemas embarcados:</b> permitem utilizar funções eletrônicas, como navegação, rastreamento, sensores, câmeras, alarmes e travas.
- <b>Condução remota:</b> permite que um operador autorizado controle a movimentação do veículo através de uma interface conectada.
- <b>Condução autônoma:</b> permite que o próprio veículo execute deslocamentos e rotinas programadas sem exigir um condutor ativo.

A condução remota ou autônoma exige que essas capacidades estejam previstas no modelo ou em modificações instaladas.

O acesso não autorizado aos sistemas conectados segue as regras de <b><mention url="https://app.notion.com/p/4310a136355281b69bc6dec835b0ddb9">20. TECENDO A MALHA</mention></b>. Controlar um sistema embarcado não concede automaticamente acesso aos mecanismos de condução.

Veículos com condução autônoma podem executar suas rotinas normais sem iniciar uma Sessão. Em circunstâncias excepcionais, como perseguições, obstáculos imprevistos ou manobras extremas, suas limitações continuam aplicáveis.
</toggle>
```

NOVO

```
<toggle heading="h3">
SISTEMAS SINÁPTICOS

Veículos podem ter sistemas embarcados conectados à Malha, como navegação, rastreamento, sensores, câmeras, alarmes e travas. Alguns também podem ser conduzidos sem ninguém ao volante:

- <b>Condução remota:</b> um operador autorizado controla o veículo à distância, por uma interface conectada.
- <b>Condução autônoma:</b> o próprio veículo segue rotas e rotinas programadas. Suas rotinas normais não iniciam uma Sessão.

O veículo só possui condução remota ou autônoma quando a ficha indicar ou quando receber uma modificação para isso. O acesso aos demais sistemas não dá controle sobre a condução.

O acesso não autorizado segue as regras de <b><mention url="https://app.notion.com/p/4310a136355281b69bc6dec835b0ddb9">20. TECENDO A MALHA</mention></b>.
</toggle>
```

## CONDUÇÃO AUTÔNOMA

### 5. ORISON VIA

ATUAL

```
- <b>CONDUÇÃO AUTÔNOMA</b>
  <p>
  O veículo pode realizar deslocamentos urbanos rotineiros, seguir rotas, estacionar e buscar passageiros sem que uma criatura o conduza. Um usuário autorizado pode chamá-lo remotamente para um ponto acessível pela malha viária.
  </p>

  <p>
  Situações excepcionais, como terreno inadequado, infraestrutura comprometida, perseguições ou manobras extremas, exigem que um ocupante assuma o controle.
  </p>
```

NOVO

```
- <b>CONDUÇÃO AUTÔNOMA</b>
  <p>
  O veículo pode realizar deslocamentos urbanos rotineiros, seguir rotas, estacionar e buscar passageiros sem ninguém ao volante. Um usuário autorizado pode chamá-lo à distância para um ponto acessível pela malha viária.
  </p>

  <p>
  Em perseguições, terreno inadequado, infraestrutura comprometida ou manobras extremas, um ocupante precisa assumir o controle.
  </p>
```

### 6. VELYS ATRIUM

ATUAL

```
- <b>VOO AUTÔNOMO</b>
  <p>
  O Atrium pode realizar deslocamentos rotineiros pelas rotas aéreas, decolar, pousar, estacionar e buscar passageiros sem que uma criatura o conduza. Um usuário autorizado pode chamá-lo remotamente para um ponto acessível pelo tráfego aéreo. Situações excepcionais, como perseguições, rotas não mapeadas, infraestrutura comprometida ou manobras extremas, exigem controle manual.
  </p>
```

NOVO

```
- <b>VOO AUTÔNOMO</b>
  <p>
  O Atrium pode seguir rotas aéreas, decolar, pousar, estacionar e buscar passageiros sem piloto. Um usuário autorizado pode chamá-lo à distância para um ponto acessível pelo tráfego aéreo.
  </p>

  <p>
  Em perseguições, rotas não mapeadas, infraestrutura comprometida ou manobras extremas, um ocupante precisa assumir o controle.
  </p>
```

### 7. VELYS IRIS

ATUAL

```
- <b>VOO AUTÔNOMO</b>
  <p>
  A Iris pode realizar deslocamentos rotineiros pelas rotas aéreas, decolar, pousar, estacionar e buscar passageiros sem que uma criatura a conduza. Um usuário autorizado pode chamá-la remotamente para um ponto acessível pelo tráfego aéreo. Situações excepcionais, como perseguições, rotas não mapeadas, infraestrutura comprometida ou manobras extremas, exigem controle manual.
  </p>
```

NOVO

```
- <b>VOO AUTÔNOMO</b>
  <p>
  A Iris pode seguir rotas aéreas, decolar, pousar, estacionar e buscar passageiros sem piloto. Um usuário autorizado pode chamá-la à distância para um ponto acessível pelo tráfego aéreo.
  </p>

  <p>
  Em perseguições, rotas não mapeadas, infraestrutura comprometida ou manobras extremas, um ocupante precisa assumir o controle.
  </p>
```

## FICHAS

### 8. BORAN T6: estatísticas

ATUAL

```
<b>Velocidade:</b> 195 km/h

<b>Capacidade:</b> 5 pessoas

<b>Carga:</b> Média

<b>PD:</b> 28

<b>Preço:</b> 18.000 Ⱥ
```

NOVO

```
<b>Velocidade:</b> 195 km/h

<b>Capacidade:</b> 5 pessoas

<b>Carga:</b> Média (30 Espaços)

<b>PD:</b> 28

<b>Segurança:</b> Baixa, mecânica

<b>Preço:</b> 18.000 Ⱥ
```

### 9. KARDEN R5: estatísticas

ATUAL

```
<b>Velocidade:</b> 360 km/h

<b>Capacidade:</b> 2 pessoas

<b>Carga:</b> Mínima

<b>PD:</b> 15

<b>Preço:</b> 45.000 Ⱥ
```

NOVO

```
<b>Velocidade:</b> 360 km/h

<b>Capacidade:</b> 2 pessoas

<b>Carga:</b> Mínima (5 Espaços)

<b>PD:</b> 15

<b>Segurança:</b> Alta, digital

<b>Preço:</b> 45.000 Ⱥ
```

### 10. ORISON VIA: estatísticas

ATUAL

```
<b>Velocidade:</b> 225 km/h

<b>Capacidade:</b> 5 pessoas

<b>Carga:</b> Média

<b>PD:</b> 22

<b>Preço:</b> 24.000 Ⱥ
```

NOVO

```
<b>Velocidade:</b> 225 km/h

<b>Capacidade:</b> 5 pessoas

<b>Carga:</b> Média (30 Espaços)

<b>PD:</b> 22

<b>Segurança:</b> Regular, digital

<b>Preço:</b> 24.000 Ⱥ
```

### 11. VEYRA N4: estatísticas

ATUAL

```
<b>Velocidade:</b> 190 km/h

<b>Capacidade:</b> 4 pessoas

<b>Carga:</b> Pequena

<b>PD:</b> 20

<b>Preço:</b> 10.000 Ⱥ
```

NOVO

```
<b>Velocidade:</b> 190 km/h

<b>Capacidade:</b> 4 pessoas

<b>Carga:</b> Pequena (15 Espaços)

<b>PD:</b> 20

<b>Segurança:</b> Baixa, mecânica

<b>Preço:</b> 10.000 Ⱥ
```

### 12. VEYRA N6: estatísticas

ATUAL

```
<b>Velocidade:</b> 220 km/h

<b>Capacidade:</b> 5 pessoas

<b>Carga:</b> Média

<b>PD:</b> 24

<b>Preço:</b> 15.000 Ⱥ
```

NOVO

```
<b>Velocidade:</b> 220 km/h

<b>Capacidade:</b> 5 pessoas

<b>Carga:</b> Média (30 Espaços)

<b>PD:</b> 24

<b>Segurança:</b> Baixa, mecânica

<b>Preço:</b> 15.000 Ⱥ
```

### 13. VEYRA NX: estatísticas

ATUAL

```
<b>Velocidade:</b> 270 km/h

<b>Capacidade:</b> 4 pessoas

<b>Carga:</b> Pequena

<b>PD:</b> 20

<b>Preço:</b> 21.000 Ⱥ
```

NOVO

```
<b>Velocidade:</b> 270 km/h

<b>Capacidade:</b> 4 pessoas

<b>Carga:</b> Pequena (15 Espaços)

<b>PD:</b> 20

<b>Segurança:</b> Regular, digital

<b>Preço:</b> 21.000 Ⱥ
```

### 14. VEYRA T7: estatísticas

ATUAL

```
<b>Velocidade:</b> 210 km/h

<b>Capacidade:</b> 5 pessoas

<b>Carga:</b> Média

<b>PD:</b> 28

<b>Preço:</b> 23.000 Ⱥ
```

NOVO

```
<b>Velocidade:</b> 210 km/h

<b>Capacidade:</b> 5 pessoas

<b>Carga:</b> Média (30 Espaços)

<b>PD:</b> 28

<b>Segurança:</b> Regular, digital

<b>Preço:</b> 23.000 Ⱥ
```

### 15. AERA C2: estatísticas

ATUAL

```
<b>Velocidade:</b> 240 km/h

<b>Capacidade:</b> 4 pessoas

<b>Carga:</b> Pequena

<b>PD:</b> 22

<b>Preço:</b> 22.000 Ⱥ
```

NOVO

```
<b>Velocidade:</b> 240 km/h

<b>Capacidade:</b> 4 pessoas

<b>Carga:</b> Pequena (15 Espaços)

<b>PD:</b> 22

<b>Segurança:</b> Regular, digital

<b>Preço:</b> 22.000 Ⱥ
```

### 16. VELYS ATRIUM: estatísticas

ATUAL

```
<b>Velocidade:</b> 250 km/h

<b>Capacidade:</b> 6 pessoas

<b>Carga:</b> Grande

<b>PD:</b> 26

<b>Preço:</b> 70.000 Ⱥ
```

NOVO

```
<b>Velocidade:</b> 250 km/h

<b>Capacidade:</b> 6 pessoas

<b>Carga:</b> Média (30 Espaços)

<b>PD:</b> 26

<b>Segurança:</b> Alta, digital

<b>Preço:</b> 70.000 Ⱥ
```

### 17. SORYN M2: estatísticas

ATUAL

```
<b>Velocidade:</b> 210 km/h

<b>Capacidade:</b> 2 pessoas

<b>Carga:</b> Pequena

<b>PD:</b> 15

<b>Preço:</b> 4.000 Ⱥ
```

NOVO

```
<b>Velocidade:</b> 210 km/h

<b>Capacidade:</b> 2 pessoas

<b>Carga:</b> Pequena (15 Espaços)

<b>PD:</b> 15

<b>Segurança:</b> Baixa, mecânica

<b>Preço:</b> 4.000 Ⱥ
```

### 18. SORYN VANTA: estatísticas

ATUAL

```
<b>Velocidade:</b> 320 km/h

<b>Capacidade:</b> 2 pessoas

<b>Carga:</b> Mínima

<b>PD:</b> 13

<b>Preço:</b> 15.000 Ⱥ
```

NOVO

```
<b>Velocidade:</b> 320 km/h

<b>Capacidade:</b> 2 pessoas

<b>Carga:</b> Mínima (5 Espaços)

<b>PD:</b> 13

<b>Segurança:</b> Alta, digital

<b>Preço:</b> 15.000 Ⱥ
```

### 19. NYXEN LARK: estatísticas

ATUAL

```
<b>Velocidade:</b> 250 km/h

<b>Capacidade:</b> 2 pessoas

<b>Carga:</b> Mínima

<b>PD:</b> 13

<b>Preço:</b> 15.000 Ⱥ
```

NOVO

```
<b>Velocidade:</b> 250 km/h

<b>Capacidade:</b> 2 pessoas

<b>Carga:</b> Mínima (5 Espaços)

<b>PD:</b> 13

<b>Segurança:</b> Regular, digital

<b>Preço:</b> 15.000 Ⱥ
```

### 20. NYXEN RAZE: estatísticas

ATUAL

```
<b>Velocidade:</b> 350 km/h

<b>Capacidade:</b> 1 pessoa

<b>Carga:</b> Mínima

<b>PD:</b> 12

<b>Preço:</b> 35.000 Ⱥ
```

NOVO

```
<b>Velocidade:</b> 350 km/h

<b>Capacidade:</b> 1 pessoa

<b>Carga:</b> Mínima (5 Espaços)

<b>PD:</b> 12

<b>Segurança:</b> Alta, digital

<b>Preço:</b> 35.000 Ⱥ
```

### 21. VELYS IRIS: estatísticas

ATUAL

```
<b>Velocidade:</b> 270 km/h

<b>Capacidade:</b> 2 pessoas

<b>Carga:</b> Mínima

<b>PD:</b> 14

<b>Preço:</b> 28.000 Ⱥ
```

NOVO

```
<b>Velocidade:</b> 270 km/h

<b>Capacidade:</b> 2 pessoas

<b>Carga:</b> Mínima (5 Espaços)

<b>PD:</b> 14

<b>Segurança:</b> Alta, digital

<b>Preço:</b> 28.000 Ⱥ
```

### 22. AERA L8: estatísticas

ATUAL

```
<b>Velocidade:</b> 220 km/h

<b>Capacidade:</b> 4 pessoas

<b>Carga:</b> Grande

<b>PD:</b> 30

<b>Preço:</b> 42.000 Ⱥ
```

NOVO

```
<b>Velocidade:</b> 220 km/h

<b>Capacidade:</b> 4 pessoas

<b>Carga:</b> Grande (60 Espaços)

<b>PD:</b> 30

<b>Segurança:</b> Alta, digital

<b>Preço:</b> 42.000 Ⱥ
```

### 23. BORAN M8: estatísticas

ATUAL

```
<b>Velocidade:</b> 185 km/h

<b>Capacidade:</b> 2 pessoas

<b>Carga:</b> Grande

<b>PD:</b> 32

<b>Encaixes modulares:</b> 1

<b>Preço:</b> 22.000 Ⱥ
```

NOVO

```
<b>Velocidade:</b> 185 km/h

<b>Capacidade:</b> 2 pessoas

<b>Carga:</b> Grande (60 Espaços)

<b>PD:</b> 32

<b>Segurança:</b> Baixa, mecânica

<b>Encaixes modulares:</b> 1

<b>Preço:</b> 22.000 Ⱥ
```

### 24. BORAN M12: estatísticas

ATUAL

```
<b>Velocidade:</b> 175 km/h

<b>Capacidade:</b> 4 pessoas

<b>Carga:</b> Muito Grande

<b>PD:</b> 40

<b>Encaixes modulares:</b> 2

<b>Preço:</b> 30.000 Ⱥ
```

NOVO

```
<b>Velocidade:</b> 175 km/h

<b>Capacidade:</b> 4 pessoas

<b>Carga:</b> Muito Grande (120 Espaços)

<b>PD:</b> 40

<b>Segurança:</b> Regular, digital

<b>Encaixes modulares:</b> 2

<b>Preço:</b> 30.000 Ⱥ
```

### 25. ORISON VECTA: estatísticas

ATUAL

```
<b>Velocidade:</b> 190 km/h

<b>Capacidade:</b> 8 pessoas

<b>Carga:</b> Média

<b>PD:</b> 26

<b>Preço:</b> 26.000 Ⱥ
```

NOVO

```
<b>Velocidade:</b> 190 km/h

<b>Capacidade:</b> 8 pessoas

<b>Carga:</b> Média (30 Espaços)

<b>PD:</b> 26

<b>Segurança:</b> Regular, digital

<b>Preço:</b> 26.000 Ⱥ
```

## TABELA

### 26. CARROS PLANADOS: linha do VELYS ATRIUM

ATUAL

```
| VELYS ATRIUM | Planado executivo autônomo | Raro | 250 | 6 | Grande | 26 | 70.000 |
```

NOVO

```
| VELYS ATRIUM | Planado executivo autônomo | Raro | 250 | 6 | Média | 26 | 70.000 |
```

## Para outros capítulos

- **12. ATRIBUTOS E PERÍCIAS, APLICAÇÕES DAS PERÍCIAS** (https://app.notion.com/p/4310a136355281f4a848d5e7e4b309d2): citar condução em FINESSE e REFLEXOS.

ATUAL (FINESSE)

```
<b><code>Finesse</code></b> permite furtar, ocultar, plantar ou substituir objetos discretamente, realizar truques de prestidigitação, manipular mecanismos delicados, desarmar armadilhas mecânicas e utilizar um <b><code>Kit de Lockpicking</code></b> para abrir fechaduras.
```

NOVO

```
<b><code>Finesse</code></b> permite furtar, ocultar, plantar ou substituir objetos discretamente, realizar truques de prestidigitação, manipular mecanismos delicados, desarmar armadilhas mecânicas e utilizar um <b><code>Kit de Lockpicking</code></b> para abrir fechaduras. Também é usada para executar manobras de precisão ao conduzir um veículo.
```

ATUAL (REFLEXOS)

```
<b><code>Reflexos</code></b> permitem agir diante de movimentos repentinos, agarrar um objeto em queda ou reagir a disparos e armadilhas.
```

NOVO

```
<b><code>Reflexos</code></b> permitem agir diante de movimentos repentinos, agarrar um objeto em queda ou reagir a disparos e armadilhas. Ao conduzir um veículo, permitem evitar colisões e reagir a perigos da via.
```

- **VTT:** os dezoito veículos estão no catálogo de `content/v12` com o texto antigo. Atualizar quando o capítulo for aplicado.
