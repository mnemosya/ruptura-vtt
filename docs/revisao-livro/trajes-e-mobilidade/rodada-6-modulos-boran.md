# TRAJES E MOBILIDADE · Rodada 6 · Módulos Boran

Página no Notion: 25. TRAJES E MOBILIDADE (https://app.notion.com/p/4310a136355281d68fb3ed41c1920530)
Texto atual conferido com o Notion em 27/12/2026.
Situação: aprovada em 27/12/2026, com as mudanças de regra listadas abaixo.

## Como aplicar

- Cada item traz o bloco ATUAL, copiado literalmente da página, e o bloco NOVO.
- Localize o bloco ATUAL e substitua pelo NOVO. Não reescreva nem "melhore" o texto.
- Preserve o que não aparece aqui: toggles, títulos, divisores, imagens e menções.
- Se um bloco ATUAL não for encontrado exatamente, pare e avise; não adapte por conta própria.

## Mudanças de regra aprovadas

- Baia de Unidades: recolher uma máquina custa `1 PA`, como lançar.
- Compartimento Oculto: encontrá-lo exige `Vasculhar 2 PA`, com um teste de `Percepção` contra CD 13.

## REGRAS GERAIS

### 1. Abertura

ATUAL

```
Os encaixes modulares presentes no M8 e M12 permitem instalar estruturas especializadas diretamente sobre o chassi.

Cada módulo ocupa 1 encaixe modular. Um módulo instalado passa a fazer parte do veículo e não ocupa sua Carga.

Instalar ou remover um módulo exige que o veículo esteja parado, ferramentas adequadas e tempo suficiente para realizar a conversão. Módulos não podem ser substituídos durante uma cena.
```

NOVO

```
Os encaixes modulares do M8 e do M12 recebem estruturas especializadas, instaladas diretamente sobre o chassi. Cada módulo ocupa 1 encaixe e não ocupa a Carga do veículo.

Instalar ou remover um módulo exige ferramentas adequadas e o veículo parado, e não pode ser feito durante uma cena.
```

### 2. Tabela de módulos

ATUAL

```
| Módulo | Efeito | Raridade | Preço (Ⱥ) |
| --- | --- | --- | --- |
| Baia de Unidades | Transporta até 2 Máquinas Autônomas de 1 a 3 espaços ou 1 classificada como Carga. | Incomum | 800 |
| Compartimento Oculto | Armazenamento clandestino de 15 espaços. | Incomum | 500 |
| Módulo de Transporte | +4 ocupantes, reduz Carga em 1 categoria. | Comum | 300 |
| Módulo-Clínica | Infraestrutura médica móvel. | Incomum | 1.000 |
| Módulo-Gerador | Fornece energia a equipamentos conectados. | Incomum | 600 |
| Módulo-Oficina | Infraestrutura de reparação móvel. | Incomum | 700 |
```

NOVO

```
| Módulo | Efeito | Raridade | Preço (Ⱥ) |
| --- | --- | --- | --- |
| Baia de Unidades | Transporta 2 Máquinas Autônomas de 1 a 3 Espaços ou 1 classificada como Carga. | Incomum | 800 |
| Compartimento Oculto | Esconde até 15 Espaços, fora da Carga do veículo. | Incomum | 500 |
| Módulo de Transporte | +4 ocupantes e –1 categoria de Carga. | Comum | 300 |
| Módulo-Clínica | Infraestrutura médica. <b>+1 de vantagem</b> em <b><code>Medicina</code></b> e +2 PV por uso de Medkit. | Incomum | 1.000 |
| Módulo-Gerador | Equipamentos conectados funcionam sem gastar autonomia. | Incomum | 600 |
| Módulo-Oficina | Oficina equipada. <b>+1 de vantagem</b> em <b><code>Engenharia</code></b> e +2 PD ou MIT por uso de Kit de Reparo. | Incomum | 700 |
```

## FICHAS

### 3. BAIA DE UNIDADES

ATUAL

```
<toggle>
<b>BAIA DE UNIDADES</b>

<i>Incomum</i>

Suportes articulados, travas de retenção, conexões de dados e pontos de energia permitem transportar Máquinas Autônomas em compartimentos próprios, mantendo-as presas e prontas para operação.

- <b>ARMAZENAMENTO DE UNIDADES</b>
  <p>
  A baia comporta até 2 Máquinas Autônomas que ocupem de 1 a 3 Espaços cada ou 1 Máquina Autônoma classificada como Carga. Em qualquer caso, as unidades precisam caber fisicamente no compartimento e não ocupam a Carga normal do veículo.
  </p>
- <b>LANÇAR UNIDADE</b> <b><code>1 PA</code></b>
  <p>
  Uma criatura dentro do veículo pode liberar uma máquina armazenada na baia em um espaço adjacente ao veículo, desde que exista uma saída desobstruída.
  </p>

Uma máquina pode ser recolhida novamente quando estiver adjacente ao veículo e houver espaço para acomodá-la.

A baia fornece conexões adequadas para diagnóstico, programação e manutenção.

<b>Preço:</b> 800 Ⱥ
</toggle>
```

NOVO

```
<toggle>
<b>BAIA DE UNIDADES</b>

<i>Incomum</i>

Suportes articulados, travas de retenção, conexões de dados e pontos de energia permitem transportar Máquinas Autônomas em compartimentos próprios, mantendo-as presas e prontas para operação.

- <b>ARMAZENAMENTO DE UNIDADES</b>
  <p>
  A baia comporta até 2 Máquinas Autônomas de 1 a 3 Espaços cada ou 1 classificada como Carga. Elas não ocupam a Carga do veículo.
  </p>
- <b>LANÇAR OU RECOLHER UNIDADE</b> <b><code>1 PA</code></b>
  <p>
  De dentro do veículo, libere uma máquina da baia em um espaço adjacente a ele ou recolha uma máquina adjacente, se houver espaço na baia. A saída precisa estar desobstruída.
  </p>

O módulo também oferece conexões para diagnóstico, programação e manutenção das máquinas.

<b>Preço:</b> 800 Ⱥ
</toggle>
```

### 4. COMPARTIMENTO OCULTO

ATUAL

```
<toggle>
<b>COMPARTIMENTO OCULTO</b>

<i>Incomum</i>

Painéis falsos, cavidades estruturais e acessos independentes escondem uma segunda área de armazenamento entre a baia e a carroceria.

- <b>COMPARTIMENTO OCULTO</b>
  <p>
  Permite armazenar uma quantidade de equipamento equivalente a uma Carga Pequena (15 espaços) sem ocupar a Carga normal do veículo.
  </p>

  <p>
  Localizar o compartimento exige uma busca direcionada capaz de identificar modificações ou compartimentos clandestinos.
  </p>

<b>Preço:</b> 500 Ⱥ
</toggle>
```

NOVO

```
<toggle>
<b>COMPARTIMENTO OCULTO</b>

<i>Incomum</i>

Painéis falsos, cavidades estruturais e acessos independentes escondem uma segunda área de armazenamento entre a baia e a carroceria.

- <b>COMPARTIMENTO OCULTO</b>
  <p>
  Guarda até 15 Espaços sem ocupar a Carga do veículo.
  </p>

  <p>
  Encontrá-lo exige <b><code>Vasculhar</code></b> <b><code>2 PA</code></b>, com um teste de <b><code>Percepção</code></b> contra CD 13.
  </p>

<b>Preço:</b> 500 Ⱥ
</toggle>
```

### 5. MÓDULO DE TRANSPORTE

ATUAL

```
<toggle>
<b>MÓDULO DE TRANSPORTE</b>

<i>Comum</i>

Fileiras de assentos retráteis, suportes individuais e sistemas de segurança transformam a baia utilitária em um compartimento para passageiros.

- <b>TRANSPORTE</b>
  <p>
  Aumenta a Capacidade do veículo em 4 pessoas e reduz sua Carga em 1 categoria.
  </p>

<b>Preço:</b> 300 Ⱥ
</toggle>
```

NOVO

```
<toggle>
<b>MÓDULO DE TRANSPORTE</b>

<i>Comum</i>

Fileiras de assentos retráteis, suportes individuais e sistemas de segurança transformam a baia utilitária em um compartimento para passageiros.

- <b>TRANSPORTE</b>
  <p>
  Aumenta a Capacidade do veículo em 4 pessoas e reduz sua Carga em 1 categoria: para Média (30 Espaços) no M8 ou Grande (60 Espaços) no M12.
  </p>

<b>Preço:</b> 300 Ⱥ
</toggle>
```

### 6. MÓDULO-CLÍNICA

ATUAL

```
<toggle>
<b>MÓDULO-CLÍNICA</b>

<i>Incomum</i>

O módulo transforma a baia em uma unidade médica compacta, equipada com maca estabilizada, armazenamento refrigerado, monitores, iluminação cirúrgica e instrumentos para diagnóstico e intervenção.

- <b>CLÍNICA MÓVEL</b>
  <p>
  Enquanto o veículo estiver parado, o módulo conta como infraestrutura médica adequada para cuidados físicos, diagnóstico e tratamento de Ferimentos, incluindo atendimento especializado de Membros Feridos. Aplique as regras de tratamento de Ferimentos de <b><mention url="https://app.notion.com/p/4310a136355281a384a5eec8b5dbe35b">14. DANO, PROTEÇÃO E RECUPERAÇÃO</mention></b>.
  </p>

  <p>
  Testes de <b><code>Medicina</code></b> realizados no módulo para essas atividades recebem <b>+1 de vantagem</b>.
  </p>

  <p>
  Ao utilizar um Medkit no módulo, o alvo recupera +2 PV além do valor normalmente restaurado.
  </p>

<b>Preço:</b> 1.000 Ⱥ
</toggle>
```

NOVO

```
<toggle>
<b>MÓDULO-CLÍNICA</b>

<i>Incomum</i>

O módulo transforma a baia em uma unidade médica compacta, equipada com maca estabilizada, armazenamento refrigerado, monitores, iluminação cirúrgica e instrumentos para diagnóstico e intervenção.

- <b>CLÍNICA MÓVEL</b>
  <p>
  Enquanto o veículo estiver parado, o módulo serve de infraestrutura médica para cuidados físicos, diagnóstico e tratamento de Ferimentos, inclusive Membros Feridos, conforme <b><mention url="https://app.notion.com/p/4310a136355281a384a5eec8b5dbe35b">14. DANO, PROTEÇÃO E RECUPERAÇÃO</mention></b>. Testes de <b><code>Medicina</code></b> realizados nele para essas atividades recebem <b>+1 de vantagem</b>.
  </p>

  <p>
  Cada uso de um Medkit no módulo recupera +2 PV. Também serve para instalar, extrair e reparar Escalpos.
  </p>

<b>Preço:</b> 1.000 Ⱥ
</toggle>
```

### 7. MÓDULO-GERADOR

ATUAL

```
<toggle>
<b>MÓDULO-GERADOR</b>

<i>Incomum</i>

Um gerador rúnico de alta saída distribui energia por conexões internas e externas, permitindo que o veículo funcione como fonte móvel para ferramentas, terminais, iluminação e outras instalações.

- <b>FONTE EXTERNA</b>
  <p>
  Enquanto o veículo estiver parado e funcionando, equipamentos conectados diretamente ao módulo podem permanecer ativos sem consumir cargas utilizadas exclusivamente para determinar sua duração de funcionamento.
  </p>

<b>Preço:</b> 600 Ⱥ
</toggle>
```

NOVO

```
<toggle>
<b>MÓDULO-GERADOR</b>

<i>Incomum</i>

Um gerador rúnico de alta saída distribui energia por conexões internas e externas, permitindo que o veículo funcione como fonte móvel para ferramentas, terminais, iluminação e outras instalações.

- <b>FONTE EXTERNA</b>
  <p>
  Enquanto o veículo estiver parado e ligado, equipamentos conectados ao módulo funcionam sem gastar autonomia nem as cargas que mantêm seu funcionamento.
  </p>

<b>Preço:</b> 600 Ⱥ
</toggle>
```

### 8. MÓDULO-OFICINA

ATUAL

```
<toggle>
<b>MÓDULO-OFICINA</b>

<i>Incomum</i>

Bancadas retráteis, ferramentas pesadas, sistemas de diagnóstico, braços de sustentação e compartimentos para peças transformam a baia em uma oficina móvel.

- <b>OFICINA MÓVEL</b>
  <p>
  Enquanto o veículo estiver parado, o módulo conta como uma oficina equipada para reparar, desmontar e modificar equipamentos, objetos, drones, robôs e veículos.
  </p>

  <p>
  Testes de <b><code>Engenharia</code></b> realizados no módulo para essas atividades recebem <b>+1 de vantagem</b>.
  </p>

  <p>
  Ao utilizar um Kit de Reparo no módulo, restaure +2 PD ou MIT além do valor normalmente restaurado.
  </p>

<b>Preço:</b> 700 Ⱥ
</toggle>
```

NOVO

```
<toggle>
<b>MÓDULO-OFICINA</b>

<i>Incomum</i>

Bancadas retráteis, ferramentas pesadas, sistemas de diagnóstico, braços de sustentação e compartimentos para peças transformam a baia em uma oficina móvel.

- <b>OFICINA MÓVEL</b>
  <p>
  Enquanto o veículo estiver parado, o módulo serve de oficina equipada para reparar, desmontar e modificar equipamentos, objetos, drones, robôs e veículos. Testes de <b><code>Engenharia</code></b> realizados nele para essas atividades recebem <b>+1 de vantagem</b>.
  </p>

  <p>
  Cada uso de um Kit de Reparo no módulo restaura +2 PD ou MIT.
  </p>

<b>Preço:</b> 700 Ⱥ
</toggle>
```

## Para outros capítulos

- **VTT:** os seis módulos estão no catálogo de `content/v12` com o texto antigo. Atualizar quando o capítulo for aplicado.
