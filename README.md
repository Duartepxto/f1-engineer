<div align="center">

<picture>
  <source media="(prefers-color-scheme: light)" srcset="brand/logo/f1e-lockup-ink@2x.png">
  <img src="brand/logo/f1e-lockup@2x.png" alt="F1 Engineer" width="420">
</picture>

**O teu engenheiro de corrida, no segundo monitor.**

Telemetria e engenheiro para o **F1 25**. O jogo envia os dados por UDP; a app calcula delta, mini-setores,
desgaste, estratégia e análise por curva, e mostra tudo em painéis que mudam sozinhos com o tipo de sessão.

[![Release](https://img.shields.io/github/v/release/Duartepxto/f1-engineer?label=release&color=e10600&labelColor=15151e)](../../releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/Duartepxto/f1-engineer/ci.yml?branch=main&label=CI&labelColor=15151e)](../../actions/workflows/ci.yml)
![Windows](https://img.shields.io/badge/Windows-10%20%2F%2011-3aa0ff?labelColor=15151e)

<img src="docs/media/corrida.png" alt="Painel de corrida: classificação, mostrador, delta, mapa com mini-setores, pneus e travões, ERS, combustível, estratégia e engenheiro" width="860">

<sub>Tudo isto é a app real, em modo de simulação (<code>scripts/capture.cjs</code>).</sub>

**[Descarregar para Windows](../../releases/latest/download/F1-Engineer-Setup.exe)** · [Versão portátil](../../releases/latest/download/F1-Engineer-Portable.exe) · [Novidades](CHANGELOG.md) · [Correr a partir do código](#correr-a-partir-do-código)

</div>

---

## O que é

### Um painel por tipo de sessão

Três perfis: **Treinos**, **Qualificação** e **Corrida**. A app muda de perfil quando a sessão muda, e cada perfil
guarda o seu próprio layout. Na corrida vês classificação, estratégia e desgaste; em qualificação, delta e setores.

<p align="center"><img src="docs/media/quali.png" alt="Perfil de qualificação" width="760"></p>
<p align="center"><img src="docs/media/treinos.png" alt="Perfil de treinos" width="760"></p>

### Setup com ajuda

Diz como o carro se comporta (subviragem, sobreviragem, patina à saída…) numa matriz por tipo de curva.
O engenheiro cruza isso com a telemetria e propõe alterações. Podes aceitar ou ignorar cada uma, e guardar versões
do setup por pista para comparar o ritmo médio de 5 voltas.

<p align="center"><img src="docs/media/setup.png" alt="Página de setup" width="760"></p>

> O F1 25 não aceita alterações de setup por UDP: aplicas os valores no menu do jogo.

### O ecrã é teu

Arrasta e redimensiona os 27 widgets numa grelha de 24 × 16, com perfil, importação e exportação em JSON.

<p align="center"><img src="docs/media/personalizar.png" alt="Editor de layout" width="760"></p>

### Uma marca feita dos dados

O símbolo é o **Δ** do delta, a diferença para a melhor volta, pousado sobre os três setores nas cores da
cronometragem. Tudo está no [livro de marca](brand/index.html) e em [BRAND.md](brand/BRAND.md).

<p align="center"><img src="docs/media/marca-aplicacoes.png" alt="A marca aplicada: barra da app, autocolante, passe de pit wall, rádio do engenheiro e cartão social" width="760"></p>

### E mais

- **Formato UDP 2025**, os 16 pacotes, verificados contra os tamanhos oficiais.
- **Sem jogo?** O modo de simulação gera uma sessão em Spa com 20 carros, com os mesmos bytes que o jogo envia.
- **Gravação e replay** (`.f1rec`) com pausa, saltos e velocidade.
- **Engenheiro local** por regras, sem internet. Opcionalmente, um modelo da Anthropic para perguntas abertas.
- **Privado por omissão:** o serviço só ouve em `127.0.0.1`, a chave de API nunca chega à interface e o setup só vai para a nuvem se o ativares.
- **Bandeiras, rádio por voz, unidades, cor de destaque, densidade e escolha do monitor** nas Definições.

## Instalar

| | |
|---|---|
| **Instalador** | [`F1-Engineer-Setup.exe`](../../releases/latest/download/F1-Engineer-Setup.exe): instala e cria o atalho |
| **Portátil** | [`F1-Engineer-Portable.exe`](../../releases/latest/download/F1-Engineer-Portable.exe): corre sem instalar |

> O instalador ainda não está assinado: no Windows, carrega em *Mais informações → Executar mesmo assim*.

Depois liga a telemetria no jogo: **Definições → Telemetria → Telemetria UDP: Ligada, Formato 2025, IP `127.0.0.1`, Porta `20777`**.
Em alternativa, com o jogo fechado, usa **Definições → Configurar o F1 25 automaticamente** na app.

Sem o jogo à mão: **Definições → Usar modo de simulação**.

## Correr a partir do código

Requisitos: Node 22 ou mais recente.

```powershell
git clone https://github.com/Duartepxto/f1-engineer
cd f1-engineer
npm install
npm run app
```

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Serviço com recarga automática + interface Vite (`http://localhost:5173`) |
| `npm run server` | Só o serviço (`http://127.0.0.1:4785` depois de `npm run build`) |
| `npm run app` | Compila e abre a janela do Electron |
| `npm test` | Testes do descodificador e do circuito completo |
| `npm run build` | Verifica tipos, compila a interface e o processo do Electron |
| `npm run dist` | Gera o instalador e a versão portátil em `release/` |
| `npm run brand` | Gera outra vez o logótipo, os ícones, o favicon e as imagens do instalador |
| `npm run capture` | Volta a tirar as capturas de `docs/media` (serviço a correr em simulação) |

### Publicar uma versão

Muda a versão em `package.json`, atualiza o [CHANGELOG](CHANGELOG.md) e cria a tag. O GitHub Actions compila
o instalador e anexa-o à release, e é daí que vêm os links de descarga acima.

```powershell
git tag v0.3.1
git push origin v0.3.1
```

## Como funciona

```
F1 25 ──UDP 20777──▶ serviço local (Node) ──WebSocket──▶ interface (React)
                         │                                  ▲
                         ├─ grava as sessões (.f1rec)        │ Electron abre a janela
                         └─ engenheiro: regras locais + IA opcional
```

| Pasta | Conteúdo |
| --- | --- |
| [`src/server/udp`](src/server/udp) | Descodificador do formato 2025, guiado por esquemas |
| [`src/server/state`](src/server/state) | Estado da sessão: voltas, delta por distância, mapa, curvas, estratégia |
| [`src/server/engineer`](src/server/engineer) | Engenheiro local (regras) e engenheiro na nuvem (opcional) |
| [`src/server/sources`](src/server/sources) | Simulador, gravação e replay |
| [`src/ui`](src/ui) | Interface: 27 widgets, Personalizar, Setup e Definições |
| [`src/main`](src/main) | Processo principal do Electron |
| [`scripts/`](scripts) | Build do Electron e capturas da documentação |
| [`brand/`](brand) | Marca: símbolo, logótipo, ícones, cores, tipos e o livro de marca ([BRAND.md](brand/BRAND.md)) |
| [`design/`](design) | Ficheiros do design original |

**Por baixo:** o serviço serve a interface em HTTP e envia o estado por WebSocket (`/ws`, porta 4785) a 30 Hz;
os dados pesados (voltas, traços por distância, mapa) seguem quando mudam ou a cada 500 ms.
As voltas são indexadas por distância (5 m) para o delta e a comparação com a melhor volta.

## Engenheiro IA (opcional)

Por omissão o engenheiro é **local**: regras sobre a telemetria, sem internet. Em
**Definições → Engenheiro IA → Local e modelo na nuvem** podes juntar um modelo da Anthropic para responder a
perguntas abertas. A chave fica guardada só neste PC. Os números vêm sempre da telemetria; a IA interpreta e sugere.

## Dados

As definições, as gravações e as melhores voltas por pista ficam em `%APPDATA%\F1 Engineer`.
Sem conta e sem telemetria de utilização.

## Versões

| Versão | O que traz |
|---|---|
| **v0.3.1 · marca** | Identidade nova (Δ e três setores), ícone, instalador com imagens próprias, correção do ecrã em branco |
| v0.3 · redesenho | Reconstrução completa com o novo design, instalador para Windows, replay, Setup e editor de layout |
| v0.2.1 | A versão anterior, na tag [`v0.2.1-legacy`](../../tree/v0.2.1-legacy) |
| próximo | Voz para fazer perguntas ao engenheiro, nomes reais das curvas, comparação de ritmo com rivais |

Os detalhes de cada versão estão no [CHANGELOG](CHANGELOG.md).
