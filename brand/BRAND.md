# F1 Engineer · marca

> **O teu engenheiro de corrida, no segundo monitor.**

Livro de marca: [`brand/index.html`](index.html) (abre no browser, funciona sem servidor).

## Ideia

Na rádio, tudo começa no **delta**: a diferença para a melhor volta. O símbolo é esse **Δ**,
pousado sobre a volta dividida em **três setores**, nas cores da cronometragem
(roxo, verde, amarelo). A marca não decora os dados, é feita deles.

Personalidade: **preciso**, **calmo sob pressão**, **do teu lado da garagem**.

## Símbolo

Construção ([`logo/f1e-construction.svg`](logo/f1e-construction.svg)), na grelha de 100:

- Δ quase equilátero, 92 × 80. O vazio é o mesmo Δ encolhido no incentro, por isso o traço tem **13** nos três lados.
- Barra dos setores com a largura do Δ, **3 partes iguais**, folga 3,5, espessura 9, a 4,5 da base.
- Tudo inclinado **12°**, o mesmo ângulo do nome. Nunca se endireita.
- ≤ 32 px: versão de traço 19 e barra contínua ([`icons/f1e-small.svg`](icons/f1e-small.svg)).

| Ficheiro | Uso |
|---|---|
| `logo/f1e-lockup.svg` / `@2x.png` | Principal: símbolo + nome + assinatura, fundo escuro |
| `logo/f1e-lockup-ink.svg` / `@2x.png` | O mesmo para fundo claro (amarelo escurecido) |
| `logo/f1e-lockup-plain.svg` | Sem assinatura, abaixo de 240 px de largura |
| `logo/f1e-wordmark.svg` / `-ink` | Só o nome, em contornos |
| `logo/f1e-mark*.svg` | Símbolo: cor, mono, vermelho, fundo claro, uma cor |
| `icons/f1e-icon.svg` | Ícone da app: carbono, luz vermelha por baixo, Δ metálico |
| `icons/favicon.svg` | Favicon e tamanhos pequenos |
| `icons/installer-*.svg` | Imagens do instalador do Windows (lateral 164 × 314, cabeçalho 150 × 57) |
| `social-preview.png` | Cartão do GitHub (1280 × 640) |

O nome é **Titillium Web 900**, maiúsculas, inclinado 12°, em contornos (não depende do tipo instalado).
A assinatura (`RACE ENGINEER · F1 25`) é Roboto Mono 500 e corre na linha da barra dos setores.

## Cor

Tokens em [`tokens.css`](tokens.css); a interface usa os mesmos valores.

| Token | Hex | Papel |
|---|---|---|
| `--f1e-carbon` | `#15151e` | Fundo, 70 % de tudo |
| `--f1e-pit` / `--f1e-panel` / `--f1e-inner` | `#101017` `#1f1f2b` `#181822` | Barras e superfícies |
| `--f1e-line` | `#2c2c3a` | Bordas 1 px |
| `--f1e-white` / `--f1e-text` / `--f1e-muted` | `#ffffff` `#e8e8f0` `#8a8aa0` | Números, texto, etiquetas |
| `--f1e-red` | `#e10600` | **Único** vermelho: marca, ação, alerta |
| `--f1e-purple` | `#b14cff` | Dados: melhor da sessão |
| `--f1e-green` | `#00d85a` | Dados: o teu melhor, bom |
| `--f1e-yellow` | `#ffe600` | Dados: mais lento, atenção (`#e8b400` em fundo claro) |
| `--f1e-blue` / `--f1e-amber` | `#3aa0ff` `#ffb020` | Frio, informação · aviso |

As cores dos dados só aparecem para dizer alguma coisa. Fora do símbolo, nunca são decoração.

## Tipografia

- **Titillium Web:** 900 inclinado para a marca, 700 para títulos, 600/400 para texto.
- **Roboto Mono:** todos os números que mudam (para os dígitos não saltarem) e etiquetas em maiúsculas a 11–12 px, espaçamento +16 %.

As duas vêm do Fontsource; os ficheiros usados pelo livro de marca estão em `fonts/`, com as licenças (SIL OFL 1.1 e Apache 2.0).

## Voz

Como na rádio: curto, o número primeiro, depois o que fazer.

- ✅ “Pneus traseiros a 108 °C. Alivia na saída da 9.”
- ✅ “Ganhaste 0.2 no setor 2. Mantém.”
- ❌ “Atenção: a temperatura do pneu traseiro esquerdo excedeu o limite ideal recomendado.”

## Não fazer

Endireitar o Δ, mudar as cores dos setores, esticar, pôr o símbolo sobre cores dos dados, sombras duras
ou contornos, escrever o nome noutro tipo, e **imitar o logótipo oficial da Formula 1**.
O F1 Engineer é um projeto independente, sem ligação à Formula 1, à FIA ou à EA.

## Gerar outra vez

```powershell
npm run brand
```

Gera os SVG a partir de [`scripts/build.mjs`](scripts/build.mjs) (uma só geometria) e rasteriza com o Electron
([`scripts/render.cjs`](scripts/render.cjs)): ícones em `icons/png`, `build/icon.png`, as imagens BMP do
instalador em `build/`, o favicon e o logótipo da interface em `src/ui/public`, e o cartão social.
