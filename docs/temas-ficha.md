# Temas do modo Cinema

O modo Cinema mostra a ficha do jogador em tela cheia, com fundo, moldura e ornamentos do tema.
Os dados são os mesmos da ficha clássica; só muda a apresentação. O jogador escolhe o tema
no seletor do topo, e a escolha fica salva em `personagens.tema_ficha` (migração 0039).

## Onde fica cada parte

| Parte | Arquivo |
|---|---|
| Cores, fontes, fundo e partículas | `src/lib/temasFicha.ts` (entrada em `TEMAS_FICHA`) |
| Ornamentos em SVG (águia, coroa, meandro, selo, moldura) | `src/components/cinema/temas/<tema>.tsx` |
| Layout, painéis, barras e animações | `src/components/cinema/cinema.css` |
| Imagens de fundo | `public/temas/<id>/fundo-largo.webp` (16:9) e `fundo-alto.webp` (9:16) |

## Como adicionar um tema

1. Copie a entrada `paratus-pergaminho` em `TEMAS_FICHA` e troque `id` (minúsculas, números e hífen),
   `nome`, `categoria` (`elemento`, `faccao` ou `paratus`), cores e fontes.
2. Coloque os dois fundos em `public/temas/<id>/` como WebP (até ~400 KB cada).
3. Se as fontes forem novas, instale com `npm i @fontsource/<fonte>` e importe no topo de `FichaCinema.tsx`.
4. Se o tema tiver ornamentos próprios, crie `temas/<id>.tsx` com as mesmas peças e escolha-as pelo `tema.id`.
5. Regras que valem para todo tema: arte original (nada de símbolos oficiais de Ordem Paranormal),
   painéis opacos sobre o fundo, contraste legível, e todas as animações param com movimento reduzido.

## O que o tema não pode mostrar

O Cinema sempre mostra os valores da ficha em uso, sem rótulo nem diferença visual entre fichas.
Nenhum tema deve exibir nome, ícone ou dica de mecânica secreta.

## Retratos

Só o mestre controla os retratos (migração 0040). No Escudo, o botão **Retratos** importa um
`.zip` de PNGs transparentes nomeados `agente_traje.png` e mostra os trajes de cada agente; tocar
num traje coloca ele na ficha do jogador. Os arquivos ficam em `mestre/<mesa>/retratos/<agente>/`
com nomes aleatórios, a tabela `retratos` (com o nome dos trajes) é só do mestre, e o jogador só
consegue abrir o retrato ativo. Um gatilho no banco impede o jogador de trocar `retrato_caminho`.
