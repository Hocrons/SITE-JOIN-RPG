-- 0038: mapas importados em lote (com versão do mestre) e ilustrações mostradas na mesa.
--
-- cenas_mestre: o que é só do mestre num mapa: a versão numerada, a legenda, a sessão
--   e a chave do pacote (para reimportar sem duplicar). Jogadores não leem esta tabela.
-- ilustracoes: biblioteca de imagens de cena e de itens, só do mestre.
-- exibicoes: a ilustração que está na tela dos jogadores agora (uma por mesa).
--   Jogadores leem só isto e só a imagem que está sendo exibida.
--
-- Arquivos só do mestre ficam em midia/mestre/<mesa>/...

-- ---------------------------------------------------------------- mapas
create table if not exists public.cenas_mestre (
  cena_id                    uuid primary key references public.cenas on delete cascade,
  mesa_id                    uuid not null references public.mesas on delete cascade,
  chave                      text,
  sessao                     int,
  andar                      text,
  legenda                    text not null default '',
  secreta                    boolean not null default false,
  mapa_mestre_caminho        text,
  mapa_mestre_leve_caminho   text,
  atualizado_em              timestamptz not null default now()
);
create unique index if not exists cenas_mestre_chave on public.cenas_mestre (mesa_id, chave) where chave is not null;

alter table public.cenas_mestre enable row level security;
drop policy if exists mestre on public.cenas_mestre;
create policy mestre on public.cenas_mestre for all using (eh_mestre(mesa_id)) with check (eh_mestre(mesa_id));
grant select, insert, update, delete on public.cenas_mestre to authenticated;

-- ---------------------------------------------------------------- ilustrações
create table if not exists public.ilustracoes (
  id              uuid primary key default gen_random_uuid(),
  mesa_id         uuid not null references public.mesas on delete cascade,
  chave           text,
  nome            text not null check (length(trim(nome)) between 1 and 120),
  local           text not null default '',
  tipo            text not null default 'cena' check (tipo in ('cena', 'item')),
  sessao          int,
  nota            text not null default '',
  secreta         boolean not null default false,
  imagem_caminho  text,
  largura         int,
  altura          int,
  ordem           int not null default 0,
  criado_em       timestamptz not null default now()
);
create unique index if not exists ilustracoes_chave on public.ilustracoes (mesa_id, chave) where chave is not null;
create index if not exists ilustracoes_mesa on public.ilustracoes (mesa_id, local, ordem);

alter table public.ilustracoes enable row level security;
drop policy if exists mestre on public.ilustracoes;
create policy mestre on public.ilustracoes for all using (eh_mestre(mesa_id)) with check (eh_mestre(mesa_id));
grant select, insert, update, delete on public.ilustracoes to authenticated;

create table if not exists public.exibicoes (
  mesa_id         uuid primary key references public.mesas on delete cascade,
  ilustracao_id   uuid references public.ilustracoes on delete set null,
  nome            text,           -- nulo quando o mestre esconde o título
  imagem_caminho  text not null,
  largura         int,
  altura          int,
  transicao       text not null default 'esmaecer' check (transicao in ('esmaecer', 'zoom', 'cortina', 'corte')),
  iniciada_em     timestamptz not null default now()
);
alter table public.exibicoes enable row level security;
drop policy if exists ver on public.exibicoes;
create policy ver on public.exibicoes for select using (eh_membro(mesa_id));
grant select on public.exibicoes to authenticated;

create or replace function public.exibir_ilustracao(p_mesa uuid, p_ilustracao uuid, p_mostrar_nome boolean default true, p_transicao text default 'esmaecer')
returns exibicoes
language plpgsql security definer set search_path = public as $$
declare
  i ilustracoes;
  e exibicoes;
begin
  if not eh_mestre(p_mesa) then raise exception 'Só o mestre mostra ilustrações.' using errcode = '42501'; end if;
  select * into i from ilustracoes where id = p_ilustracao and mesa_id = p_mesa;
  if not found then raise exception 'Ilustração de outra mesa.'; end if;
  if i.imagem_caminho is null then raise exception 'A ilustração ainda não tem imagem.'; end if;
  insert into exibicoes (mesa_id, ilustracao_id, nome, imagem_caminho, largura, altura, transicao, iniciada_em)
  values (p_mesa, i.id, case when coalesce(p_mostrar_nome, true) then i.nome end, i.imagem_caminho, i.largura, i.altura,
          coalesce(nullif(p_transicao, ''), 'esmaecer'), now())
  on conflict (mesa_id) do update set
    ilustracao_id = excluded.ilustracao_id, nome = excluded.nome, imagem_caminho = excluded.imagem_caminho,
    largura = excluded.largura, altura = excluded.altura, transicao = excluded.transicao, iniciada_em = now()
  returning * into e;
  return e;
end $$;
revoke all on function public.exibir_ilustracao(uuid, uuid, boolean, text) from public, anon;
grant execute on function public.exibir_ilustracao(uuid, uuid, boolean, text) to authenticated;

create or replace function public.encerrar_ilustracao(p_mesa uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not eh_mestre(p_mesa) then raise exception 'Só o mestre encerra a ilustração.' using errcode = '42501'; end if;
  delete from exibicoes where mesa_id = p_mesa;
end $$;
revoke all on function public.encerrar_ilustracao(uuid) from public, anon;
grant execute on function public.encerrar_ilustracao(uuid) to authenticated;

-- jogador pode ler o arquivo só enquanto ele está sendo exibido na mesa dele
create or replace function public.pode_ver_exibicao(p_caminho text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from exibicoes e where e.imagem_caminho = p_caminho and eh_membro(e.mesa_id))
$$;

-- ---------------------------------------------------------------- arquivos só do mestre
drop policy if exists "midia ler mestre" on storage.objects;
create policy "midia ler mestre" on storage.objects for select to authenticated using (
  bucket_id = 'midia' and (storage.foldername(name))[1] = 'mestre'
  and (eh_mestre(uuid_ou_nulo((storage.foldername(name))[2])) or pode_ver_exibicao(name))
);

-- ---------------------------------------------------------------- ao vivo
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'cenas_mestre') then
    alter publication supabase_realtime add table public.cenas_mestre;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'ilustracoes') then
    alter publication supabase_realtime add table public.ilustracoes;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'exibicoes') then
    alter publication supabase_realtime add table public.exibicoes;
  end if;
end $$;
-- a exibição apagada precisa chegar com a mesa_id (para o filtro do tempo real)
alter table public.exibicoes replica identity full;

-- ---------------------------------------------------------------- backup
create or replace function public._tabelas_backup() returns text[]
language sql immutable as $$
  select array[
    'fichas', 'fichas_detalhes', 'personagens_privado',
    'grupos_ancora', 'presets_dados', 'modelos_ameaca', 'bestiario', 'catalogo', 'personagem_itens',
    'lore_entradas', 'lore_entradas_reveladas', 'lore_notas_mestre', 'lore_conexoes',
    'lore_conexoes_reveladas', 'lore_imagens',
    'eventos', 'eventos_revelados', 'eventos_entradas',
    'notas_pessoais', 'arquivos_mesa', 'quadro_cartoes', 'quadro_ligacoes',
    'pins_legiveis', 'cenas', 'cenas_mestre', 'biblioteca_tokens', 'tokens', 'tokens_ameaca', 'ilustracoes'
  ]
$$;
