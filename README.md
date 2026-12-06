# Ordem VTT

Mesa virtual 3D original para campanhas de horror e investigação compatíveis com Ordem Paranormal RPG.
O mestre controla a narrativa; os jogadores exploram um mundo 3D compartilhado com câmera livre estilo
"The Sims", interiores com cortes de parede, objetos interativos (gavetas, armários, portas) e névoa de guerra
**aplicada no servidor** — o que está oculto não é enviado ao jogador.

> Estado atual: **spike técnico (M1)**. Funciona localmente em um navegador, com a autoridade do servidor
> simulada. Ainda não há multijogador, persistência ou login. Veja `docs/PROJECT_STATUS.md`.

## Requisitos

- Node.js ≥ 22 (testado com 26.14) e pnpm (testado com 12.26)
- Navegador desktop com WebGL2 (Chrome, Edge ou Firefox recentes)

## Como rodar

```bash
pnpm install
pnpm dev          # abre em http://localhost:5173
pnpm test         # testes automatizados
pnpm typecheck    # checagem de tipos
pnpm build        # build de produção do cliente
```

## O que testar no spike

1. Troque a **Visão de** (Mestre / Jogador A / Jogador B) no topo — cada visão recebe só o que pode saber.
2. Gire a câmera (arrastar), mova (botão direito), zoom (roda); atalhos T/I/P, PgUp/PgDn, W, R, F.
3. Como Jogador A: abra a porta do armário no escritório, pegue a chave, abra a gaveta e veja a carta.
4. Como Mestre: revele/oculte regiões (painel esquerdo) e veja o efeito na visão dos jogadores.

Roteiro completo: `docs/TESTING.md` (checklist VTT-012).

## Documentação

| Arquivo | Conteúdo |
|---|---|
| `docs/PROJECT_STATUS.md` | Estado atual e próxima ação |
| `docs/ROADMAP.md` / `docs/BACKLOG.md` | Marcos e tarefas |
| `docs/ARCHITECTURE.md`, `docs/decisions/` | Arquitetura e decisões (ADRs) |
| `docs/specs/` | Especificações (visibilidade, multiplayer, integração com a mesa React) |
| `ORDEM_VTT_MASTER_PROMPT.md` | Brief original do produto |

A documentação técnica está em inglês (consistente com o código); este README e os resumos ao dono do projeto ficam em pt-BR.

## Aviso de propriedade intelectual

Todo conteúdo atual é original/placeholder. Nenhum texto, arte ou marca oficial de Ordem Paranormal é usado.
Revisão de direitos antes de qualquer distribuição pública: tarefa VTT-092.
