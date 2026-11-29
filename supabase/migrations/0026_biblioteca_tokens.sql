-- =====================================================================
--  Biblioteca de tokens do mestre
--  Imagens prontas (por personagem e variante: padrão, ferido, caído…)
--  para pôr no mapa com um toque. Só o mestre vê a biblioteca; ao pôr no
--  mapa, a imagem é copiada para o token (e o jogador só vê se o token
--  estiver visível).
-- =====================================================================
create table if not exists public.biblioteca_tokens (
  id             uuid primary key default gen_random_uuid(),
  mesa_id        uuid not null references public.mesas on delete cascade,
  chave          text not null,                -- id do manifest (ex.: moises_com_mascara)
  nome           text not null check (length(trim(nome)) between 1 and 80),
  grupo          text not null default '',     -- pasta/facção da história (Império, Rebelião…)
  variante       text not null default 'padrao',
  imagem_caminho text,
  faccao         text not null default 'neutro'
                 check (faccao in ('agente', 'aliado', 'neutro', 'inimigo', 'paranormal')),
  tamanho        int  not null default 1 check (tamanho between 1 and 8),
  visivel        boolean not null default true,  -- aparece para os jogadores ao pôr no mapa
  nota           text not null default '',
  personagem_id  uuid references public.personagens on delete set null,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  unique (mesa_id, chave)
);
create index if not exists biblioteca_tokens_mesa on public.biblioteca_tokens (mesa_id, grupo, nome);
create trigger tocar before update on public.biblioteca_tokens for each row execute function public.tg_cenas_tocar();

alter table public.biblioteca_tokens enable row level security;
create policy mestre on public.biblioteca_tokens for all using (eh_mestre(mesa_id)) with check (eh_mestre(mesa_id));
grant select, insert, update, delete on public.biblioteca_tokens to authenticated;
alter publication supabase_realtime add table public.biblioteca_tokens;

-- o token no mapa lembra de onde veio (para trocar de variante)
alter table public.tokens add column if not exists biblioteca_id uuid references public.biblioteca_tokens on delete set null;

-- imagens da biblioteca: biblioteca/<mesa>/<arquivo> — só o mestre lê
create policy "midia ler biblioteca" on storage.objects for select to authenticated using (
  bucket_id = 'midia' and (storage.foldername(name))[1] = 'biblioteca'
  and eh_mestre(uuid_ou_nulo((storage.foldername(name))[2]))
);

create or replace function public._tabelas_backup() returns text[]
language sql immutable as $$
  select array[
    'fichas', 'fichas_detalhes', 'personagens_privado',
    'grupos_ancora', 'presets_dados', 'modelos_ameaca', 'catalogo', 'personagem_itens',
    'lore_entradas', 'lore_entradas_reveladas', 'lore_notas_mestre', 'lore_conexoes',
    'lore_conexoes_reveladas', 'lore_imagens',
    'eventos', 'eventos_revelados', 'eventos_entradas',
    'notas_pessoais', 'arquivos_mesa', 'quadro_cartoes', 'quadro_ligacoes',
    'pins_legiveis', 'cenas', 'biblioteca_tokens', 'tokens'
  ]
$$;
