# Subir o back-end do mapa 3D na Azure

> Forma escolhida pelo dono em 2026-12-06: **servidor no PC do mestre** (docs/LOCAL_HOST.md). Este guia fica
> como alternativa para um servidor fixo na nuvem.

O site (Next.js) continua na Vercel e o banco no Supabase. Na Azure fica só o **servidor do mapa 3D**
(`vtt/`): API, WebSocket em tempo real, arquivos 3D (GLB) e a página do mapa que o site embute.

## Por que uma VM (e não App Service/Container Apps) por enquanto

Hoje o servidor guarda as cenas num SQLite no disco e mantém as salas na memória. Por isso:
- precisa de **uma única instância** sempre ligada;
- o SQLite precisa de **disco local**. No App Service e no Container Apps o disco persistente é um
  compartilhamento de rede (Azure Files/SMB), onde o SQLite costuma dar "database is locked".

Uma VM pequena com Docker resolve isso de forma simples e barata. Quando a persistência passar para o Postgres
do Supabase (tarefa VTT-064), o servidor fica sem estado e dá para migrar para Container Apps.

## O que você precisa configurar

### 1. Na Azure (portal)
1. **Grupo de recursos**: `paratus`, região **Brazil South**.
2. **Máquina virtual**: Ubuntu Server 24.04 LTS, tamanho **B1ms** (1 vCPU, 2 GiB) ou B2s.
   - Autenticação: chave SSH (guarde o arquivo `.pem`).
   - Portas de entrada: **22 (SSH), 80 (HTTP) e 443 (HTTPS)**. Depois de configurar, restrinja a 22 ao seu IP.
3. Em **IP público → Configuração**: defina um **rótulo DNS** (ex.: `paratus-vtt`). O endereço fica
   `paratus-vtt.brazilsouth.cloudapp.azure.com`. (Ou aponte um domínio seu para o IP.)
4. **Backup**: ative o **Azure Backup** da VM (diário), porque as cenas ficam no disco dela.

Custos (confira na calculadora da Azure antes de criar): a VM, o disco, o IP público e o backup são cobrados
por mês. Não criei nenhum recurso.

### 2. Na VM (por SSH)
```bash
sudo apt update && sudo apt install -y docker.io docker-compose-v2 git
sudo usermod -aG docker $USER && newgrp docker
git clone https://github.com/Hocrons/SITE-JOIN-RPG.git && cd SITE-JOIN-RPG && git checkout vtt-3d && cd vtt
cp deploy/.env.example deploy/.env && nano deploy/.env     # preencha (abaixo)
docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d --build
curl https://SEU-DOMINIO/api/health                        # {"ok":true}
```
O Caddy obtém o certificado HTTPS sozinho (as portas 80/443 precisam estar abertas e o DNS apontando).
Para atualizar: `git pull && docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d --build`.

### 3. Variáveis do servidor (`vtt/deploy/.env`, nunca no Git)
| Variável | Valor |
|---|---|
| `VTT_DOMAIN` | domínio da VM (ex.: `paratus-vtt.brazilsouth.cloudapp.azure.com`) |
| `SUPABASE_URL` | o mesmo `NEXT_PUBLIC_SUPABASE_URL` do site |
| `SUPABASE_PUBLISHABLE_KEY` | a mesma chave **publishable/anon** do site (**não** use a service_role) |
| `PARATUS_SITE_ORIGINS` | endereço do site, sem barra no fim (ex.: `https://paratus.vercel.app`); vários separados por vírgula |

Não existe login de desenvolvimento em produção (`VTT_DEV_AUTH` fica desligado).

### 4. Na Vercel (site)
- Nova variável: `NEXT_PUBLIC_VTT_URL=https://SEU-DOMINIO` → **Redeploy**.
- O site ganha "Mapa 3D" no menu do mestre e "Abrir mapa 3D" na aba Mesa do jogador.

### 5. No Supabase
Nada novo: o servidor do mapa usa a chave pública e o token de cada pessoa, então as regras (RLS) de `membros`
continuam valendo.

## Como o login funciona
1. A pessoa entra no site como sempre (código da mesa + PIN, login anônimo do Supabase).
2. A página "Mapa 3D" abre o VTT num iframe e entrega o token da sessão **só** para o endereço do VTT.
3. O servidor do VTT pergunta ao Supabase quem é e lê a linha em `membros` daquela mesa: mestre vira GM da mesa;
   jogador vira o seu personagem (o mesmo em qualquer aparelho).
4. A primeira entrada do mestre cria a "Cena 1"; ele pode criar outras ("Nova cena").
