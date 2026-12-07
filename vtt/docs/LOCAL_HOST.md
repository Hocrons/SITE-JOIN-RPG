# Mapa 3D no computador do mestre (forma escolhida)

O servidor do mapa roda no PC do mestre só durante a sessão, com dois cliques. Funciona em **Windows e Linux**,
sem instalar nada (Node.js portátil e o túnel gratuito da Cloudflare vêm dentro do pacote). O site (Vercel) e o
Supabase continuam iguais.

## Como funciona
1. O mestre abre **"Iniciar Mapa 3D"**. O programa liga o servidor no PC (porta local 8787) e abre um túnel
   gratuito da Cloudflare (sem conta), que dá um endereço `https://….trycloudflare.com` novo a cada vez.
2. O programa abre o site no navegador do mestre em `/mapa3d?servidor=<endereço>`; o site do mestre grava o
   endereço na mesa (`mesas.vtt_url`, só o mestre pode). Se ele ainda não tiver entrado, grava assim que entrar.
3. Os jogadores abrem "Mapa 3D" no site, que usa o endereço salvo e avisa se o mapa estiver desligado.
4. Cenas e modelos ficam no PC do mestre: Windows `%LOCALAPPDATA%\ParatusMapa3D`, Linux
   `~/.local/share/paratus-mapa3d`. Trocar o programa por uma versão nova não apaga nada.

## Configuração (uma vez, feita por você)
1. **Supabase → SQL Editor**: rode `supabase/migrations/0041_mapa3d_servidor.sql`.
2. **GitHub → Settings → Secrets and variables → Actions → aba Variables**: crie `PARATUS_SITE_URL`
   (endereço do site, sem barra no fim), `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` (a chave **pública**).
3. **GitHub → Actions → "Mapa 3D – pacotes" → Run workflow** (gera os arquivos para baixar em "Artifacts"),
   ou crie a tag `mapa3d-v1` para publicar uma página de download (Releases) com os dois arquivos.
   Sem GitHub: `pnpm --filter @vtt/server package:local` com as mesmas variáveis gera em `vtt/dist-local/`.
4. Na Vercel **não precisa** de nada novo (`NEXT_PUBLIC_VTT_URL` é opcional, só para servidor fixo na nuvem).

## Uso pelo mestre
Baixar `Mapa3D-Paratus-windows.zip` (ou `-linux.tar.gz`), **extrair** a pasta e seguir o `LEIA-ME.txt`:
dois cliques em "Iniciar Mapa 3D", esperar "PRONTO!", deixar a janela aberta durante a sessão.

## Atualização automática (desde mapa3d-v2)
- O pacote tem um iniciador fixo (`sistema/iniciar.mjs`, `src/start-local.ts`) e o app (`sistema/app/`). Ao abrir,
  o iniciador consulta as Releases **deste repositório** (`config.json` → `atualizacoes`), escolhe a maior
  `mapa3d-vN` acima da instalada, baixa só `mapa3d-app.json.gz` (~2 MB) e confere com o
  `mapa3d-app.json.gz.sha256` da mesma release; caminhos com `..`/absolutos e Node mais antigo que o exigido são
  recusados (`src/updater.ts`). Instala em `sistema/atualizacoes/<tag>/` (guarda as duas últimas).
- Falha de rede ou arquivo ruim → usa a versão que já tem. Versão nova que não abre → volta para a anterior
  sozinha. Node e cloudflared não se atualizam (versão que precisar de Node novo pede o pacote completo).
- Publicar uma atualização = criar a tag `mapa3d-vN` seguinte (o workflow anexa o arquivo de atualização).
  Pacotes `dev` (montados sem tag) não se atualizam.
- Confiança: quem consegue publicar Releases neste repositório consegue mandar código para o PC do mestre
  (mesmo nível de confiança de baixar o pacote manualmente). Proteja a conta do GitHub com 2FA.
- O pacote `mapa3d-v1` não tem o iniciador: baixe a v2 uma vez; daí em diante é automático.

## Limites conhecidos
- O endereço muda a cada vez que o programa abre; o site atualiza sozinho pelo navegador do mestre.
- Túnel rápido da Cloudflare: gratuito, sem garantia de disponibilidade (feito para testes/uso pessoal).
  Alternativa estável depois: túnel com nome (precisa de domínio próprio) ou servidor na nuvem (DEPLOY_AZURE.md).
- Os modelos 3D saem pela internet de envio (upload) do mestre; a cada sessão o navegador baixa de novo
  (endereço novo = cache novo).
- Windows pode mostrar "O Windows protegeu o computador" no primeiro uso (Mais informações → Executar assim mesmo).
- Pacote testado de ponta a ponta no Linux (túnel real). Windows: montado e verificado (checksums), **não
  executado** aqui — teste no PC do mestre.
