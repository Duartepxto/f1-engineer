# F1 Engineer · design

Design da app F1 Engineer (F1 25, segundo monitor). Exportado do canvas de design.

## Estrutura
- `canvas.json` · mapa dos quadros e das páginas (App, Widgets, Explorações).
- Páginas: `Corrida`, `Qualificacao`, `Treinos` (os 3 perfis de painel), `Setup`, `Personalizar`, `Definicoes`.
- Barras: `AppBar`, `FlagBar`.
- Componente partilhado: `CarTop` (carro à escala: 5,6 m × 2,0 m; viewBox -4 0 208 562; prop `img` opcional para uma imagem própria).
- Widgets `W*.dc.html`. Cada um recebe `w`/`h` e indica a origem dos dados UDP no cabeçalho ou no rodapé.

## Formato dos ficheiros
Cada `.dc.html` é um componente: marcação em `<x-dc>` com espaços `{{caminho}}`, repetições `<sc-for>`, condições `<sc-if>` e filhos `<dc-import name="X">`. A lógica fica no `<script type="text/x-dc">`, numa `class Component` com `renderVals()`.
Para passar para React, Svelte ou outro: `renderVals()` dá os dados, `{{x}}` é a interpolação, `sc-for` é um map e `sc-if` é uma condição.

## Estilo
- Fundo #15151e, painel #1f1f2b, interior #181822, linhas #2c2c3a/#262634.
- Texto #f2f2f7, secundário #9a9ab0.
- Vermelho F1 #e10600, verde #00d85a, roxo #b14cff, amarelo #ffe600, azul #3aa0ff, âmbar #ffb020.
- Letra: Titillium Web (texto), Roboto Mono (números).
- Cabeçalho dos widgets: 30 px de altura, 12 px a 700, espaçamento entre letras .12em.

Nos widgets, a telemetria é simulada (volta de Spa com 106,8 s; setores 31,4 / 46,8 / 28,6 s). Na app real, liga-os aos pacotes UDP indicados em cada widget.
