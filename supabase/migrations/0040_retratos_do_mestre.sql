-- 0040: retratos do modo Cinema controlados só pelo mestre.
--
-- retratos: a coleção de trajes de cada agente. Só o mestre lê e escreve.
-- Os arquivos ficam em midia/mestre/<mesa>/retratos/<personagem>/<id>.webp, com nome
-- sem o traje. O jogador só consegue abrir o arquivo que está em personagens.retrato_caminho,
-- e só o mestre pode mudar esse campo.

create table if not exists public.retratos (
  id             uuid primary key default gen_random_uuid(),
  mesa_id        uuid not null references public.mesas on delete cascade,
  personagem_id  uuid not null references public.personagens on delete cascade,
  traje          text not null default 'padrao',
  caminho        text not null unique,
  criado_em      timestamptz not null default now()
);
create index if not exists retratos_personagem on public.retratos (personagem_id);

alter table public.retratos enable row level security;
drop policy if exists mestre on public.retratos;
create policy mestre on public.retratos for all using (eh_mestre(mesa_id)) with check (eh_mestre(mesa_id));
grant select, insert, update, delete on public.retratos to authenticated;

-- ---------------------------------------------------------------- só o mestre troca o retrato ativo
create or replace function public.tg_retrato_so_mestre() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.retrato_caminho is distinct from (case when tg_op = 'UPDATE' then old.retrato_caminho end) then
    -- painel do Supabase (sem usuário) pode tudo
    if auth.uid() is not null and not eh_mestre(new.mesa_id) then
      raise exception 'Só o mestre escolhe o retrato.';
    end if;
    if new.retrato_caminho is not null
       and new.retrato_caminho not like 'mestre/' || new.mesa_id::text || '/retratos/' || new.id::text || '/%' then
      raise exception 'Retrato fora da pasta do agente.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists retrato_so_mestre on public.personagens;
create trigger retrato_so_mestre before insert or update of retrato_caminho on public.personagens
  for each row execute function public.tg_retrato_so_mestre();

-- retratos enviados antes desta regra (na pasta dos jogadores) deixam de valer
update public.personagens set retrato_caminho = null
 where retrato_caminho is not null and retrato_caminho not like 'mestre/%';

-- ---------------------------------------------------------------- leitura do arquivo
create or replace function public.pode_ver_retrato(p_caminho text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from personagens p where p.retrato_caminho = p_caminho and eh_membro(p.mesa_id))
$$;

drop policy if exists "midia ler mestre" on storage.objects;
create policy "midia ler mestre" on storage.objects for select to authenticated using (
  bucket_id = 'midia' and (storage.foldername(name))[1] = 'mestre'
  and (eh_mestre(uuid_ou_nulo((storage.foldername(name))[2])) or pode_ver_exibicao(name) or pode_ver_retrato(name))
);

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
    'pins_legiveis', 'cenas', 'cenas_mestre', 'biblioteca_tokens', 'tokens', 'tokens_ameaca', 'ilustracoes',
    'retratos'
  ]
$$;
