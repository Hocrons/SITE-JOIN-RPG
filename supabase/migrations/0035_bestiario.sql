-- =====================================================================
--  BESTIÁRIO (só o mestre)
--  * bestiario: fichas de ameaças e NPCs no formato do Livro de Regras.
--    A ficha completa fica em `ficha` (jsonb); nome, facção, VD e o token
--    ligado ficam em colunas para busca e filtro.
--  * tokens_ameaca: cada token no mapa ligado a uma ficha tem o próprio PV
--    (Guarda 1, Guarda 2…). Só o mestre lê: os jogadores não recebem o PV.
--  * participantes.token_id / bestiario_id: a linha do combate e o token
--    dividem o mesmo PV (um gatilho mantém os dois iguais).
--  * Os "modelos de ameaça" antigos do combate viram fichas do bestiário.
--  Pode rodar de novo.
-- =====================================================================

create table if not exists public.bestiario (
  id            uuid primary key default gen_random_uuid(),
  mesa_id       uuid not null references public.mesas on delete cascade,
  nome          text not null check (length(trim(nome)) between 1 and 80),
  tipo          text not null default 'ameaca' check (tipo in ('ameaca', 'npc')),
  faccao        text not null default 'independentes'
                check (faccao in ('imperio', 'rebeliao', 'cidade', 'independentes', 'criaturas')),
  vd            int  not null default 0 check (vd >= 0),
  token_chave   text,
  ficha         jsonb not null default '{}'::jsonb,
  nota          text not null default '',
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists bestiario_mesa on public.bestiario (mesa_id, faccao, nome);

drop trigger if exists tocar on public.bestiario;
create trigger tocar before update on public.bestiario for each row execute function public.tg_cenas_tocar();

alter table public.bestiario enable row level security;
drop policy if exists mestre on public.bestiario;
create policy mestre on public.bestiario for all using (eh_mestre(mesa_id)) with check (eh_mestre(mesa_id));
grant select, insert, update, delete on public.bestiario to authenticated;

-- PV de cada token ligado a uma ficha
create table if not exists public.tokens_ameaca (
  token_id     uuid primary key references public.tokens on delete cascade,
  mesa_id      uuid not null references public.mesas on delete cascade,
  bestiario_id uuid references public.bestiario on delete set null,
  pv_atual     int not null default 0,
  pv_max       int not null default 0
);
create index if not exists tokens_ameaca_mesa on public.tokens_ameaca (mesa_id);
alter table public.tokens_ameaca enable row level security;
drop policy if exists mestre on public.tokens_ameaca;
create policy mestre on public.tokens_ameaca for all using (eh_mestre(mesa_id)) with check (eh_mestre(mesa_id));
grant select, insert, update, delete on public.tokens_ameaca to authenticated;

alter table public.participantes add column if not exists token_id uuid references public.tokens on delete set null;
alter table public.participantes add column if not exists bestiario_id uuid references public.bestiario on delete set null;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'bestiario') then
    alter publication supabase_realtime add table public.bestiario;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'tokens_ameaca') then
    alter publication supabase_realtime add table public.tokens_ameaca;
  end if;
end $$;

-- ----------------------------------------------------------- PV igual no token e no combate
create or replace function public.tg_pv_token_para_combate() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if pg_trigger_depth() > 1 then return null; end if;
  update participantes p
     set pv_atual = new.pv_atual, pv_max = new.pv_max
    from combates c
   where p.token_id = new.token_id and c.id = p.combate_id and c.ativo
     and (p.pv_atual is distinct from new.pv_atual or p.pv_max is distinct from new.pv_max);
  return null;
end $$;
drop trigger if exists pv_para_combate on public.tokens_ameaca;
create trigger pv_para_combate after update of pv_atual, pv_max on public.tokens_ameaca
  for each row execute function public.tg_pv_token_para_combate();

create or replace function public.tg_pv_combate_para_token() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if pg_trigger_depth() > 1 or new.token_id is null then return null; end if;
  update tokens_ameaca t
     set pv_atual = coalesce(new.pv_atual, t.pv_atual), pv_max = coalesce(new.pv_max, t.pv_max)
   where t.token_id = new.token_id
     and (t.pv_atual is distinct from new.pv_atual or t.pv_max is distinct from new.pv_max);
  return null;
end $$;
drop trigger if exists pv_para_token on public.participantes;
create trigger pv_para_token after update of pv_atual, pv_max on public.participantes
  for each row execute function public.tg_pv_combate_para_token();

revoke all on function public.tg_pv_token_para_combate() from public, anon, authenticated;
revoke all on function public.tg_pv_combate_para_token() from public, anon, authenticated;

-- ----------------------------------------------------------- modelos antigos viram fichas
insert into public.bestiario (mesa_id, nome, tipo, faccao, vd, ficha, nota)
select m.mesa_id, m.nome, m.tipo, 'independentes', 0,
       jsonb_build_object(
         'pv', m.pv_max,
         'machucado', m.pv_max / 2,
         'defesa', m.defesa,
         'sentidos', jsonb_build_object(
           'iniciativa',
           case when m.iniciativa_dados > 0 then m.iniciativa_dados::text || 'O' else '0O' end
           || case when m.iniciativa_bonus > 0 then '+' || m.iniciativa_bonus
                   when m.iniciativa_bonus < 0 then m.iniciativa_bonus::text else '' end
         )
       ),
       m.anotacoes
  from public.modelos_ameaca m
 where not exists (select 1 from public.bestiario b where b.mesa_id = m.mesa_id and lower(b.nome) = lower(m.nome));

-- ----------------------------------------------------------- backup da mesa inclui o bestiário
create or replace function public._tabelas_backup() returns text[]
language sql immutable as $$
  select array[
    'fichas', 'fichas_detalhes', 'personagens_privado',
    'grupos_ancora', 'presets_dados', 'modelos_ameaca', 'bestiario', 'catalogo', 'personagem_itens',
    'lore_entradas', 'lore_entradas_reveladas', 'lore_notas_mestre', 'lore_conexoes',
    'lore_conexoes_reveladas', 'lore_imagens',
    'eventos', 'eventos_revelados', 'eventos_entradas',
    'notas_pessoais', 'arquivos_mesa', 'quadro_cartoes', 'quadro_ligacoes',
    'pins_legiveis', 'cenas', 'biblioteca_tokens', 'tokens', 'tokens_ameaca'
  ]
$$;
