-- =====================================================================
--  1. Bloqueios na grade (paredes, obstáculos): quadrados onde o token do
--     jogador não pode parar. O mestre move livre.
--  2. Quadro pessoal: cada jogador tem um quadro só dele (o mestre também vê).
-- =====================================================================

-- ---------- 1. bloqueios ----------
alter table public.cenas add column if not exists bloqueios text[] not null default '{}';  -- "coluna:linha"

create or replace function public.token_mover(p_token uuid, p_coluna int, p_linha int)
returns public.tokens
language plpgsql security definer set search_path = public as $$
declare
  t tokens;
  b text[];
begin
  select * into t from tokens where id = p_token for update;
  if not found then raise exception 'Token não encontrado.'; end if;
  if eh_mestre(t.mesa_id) then
    update tokens set coluna = p_coluna, linha = p_linha where id = p_token returning * into t;
    return t;
  end if;
  if not (t.personagem_id is not null and eh_dono(t.personagem_id) and not t.oculto and pode_ver_cena(t.cena_id)) then
    raise exception 'Você só pode mover o seu próprio token.' using errcode = '42501';
  end if;
  select bloqueios into b from cenas where id = t.cena_id;
  if exists (
    select 1 from generate_series(0, t.tamanho - 1) dx, generate_series(0, t.tamanho - 1) dy
     where ((p_coluna + dx)::text || ':' || (p_linha + dy)::text) = any(coalesce(b, '{}'))
  ) then
    raise exception 'Esse lugar está bloqueado.' using errcode = 'P0001';
  end if;
  update tokens set coluna = p_coluna, linha = p_linha where id = p_token returning * into t;
  return t;
end $$;

-- ---------- 2. quadro pessoal ----------
alter table public.quadro_cartoes  add column if not exists personagem_id uuid references public.personagens on delete cascade;
alter table public.quadro_ligacoes add column if not exists personagem_id uuid references public.personagens on delete cascade;
create index if not exists quadro_cartoes_pessoal on public.quadro_cartoes (personagem_id) where personagem_id is not null;

create or replace function public.pode_usar_quadro(p_mesa uuid, p_personagem uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select eh_membro(p_mesa) and (p_personagem is null or eh_mestre(p_mesa) or eh_dono(p_personagem))
$$;

drop policy if exists membros on public.quadro_cartoes;
drop policy if exists membros on public.quadro_ligacoes;
create policy membros on public.quadro_cartoes for all
  using (pode_usar_quadro(mesa_id, personagem_id)) with check (pode_usar_quadro(mesa_id, personagem_id));
create policy membros on public.quadro_ligacoes for all
  using (pode_usar_quadro(mesa_id, personagem_id)) with check (pode_usar_quadro(mesa_id, personagem_id));

-- o cartão não muda de quadro depois de criado
create or replace function public.tg_quadro_cartao() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    select coalesce(p.nome, m.nome_exibicao, case when m.papel = 'mestre' then 'Mestre' end)
      into new.autor
      from membros m left join personagens p on p.id = m.personagem_id
     where m.user_id = auth.uid() and m.mesa_id = new.mesa_id;
  else
    new.mesa_id := old.mesa_id;
    new.criado_por := old.criado_por;
    new.autor := old.autor;
    new.personagem_id := old.personagem_id;
  end if;
  new.atualizado_em := now();
  return new;
end $$;

-- fio só entre cartões do mesmo quadro (o da mesa ou o pessoal do mesmo jogador)
create or replace function public.tg_quadro_ligacao() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o quadro_cartoes;
  d quadro_cartoes;
begin
  select * into o from quadro_cartoes where id = new.origem_id;
  select * into d from quadro_cartoes where id = new.destino_id;
  if o.id is null or d.id is null then
    raise exception 'Um dos cartões não está mais no quadro (alguém tirou em outro aparelho).' using errcode = 'P0002';
  end if;
  if o.mesa_id <> new.mesa_id or d.mesa_id <> new.mesa_id then
    raise exception 'Ligação entre cartões de outra mesa.';
  end if;
  if o.personagem_id is distinct from new.personagem_id or d.personagem_id is distinct from new.personagem_id then
    raise exception 'Os dois cartões precisam estar no mesmo quadro.';
  end if;
  return new;
end $$;

-- reset também limpa o quadro pessoal
create or replace function public.resetar_fichas(
  p_mesa uuid, p_personagens uuid[],
  p_status boolean default true, p_condicoes boolean default true, p_anotacoes boolean default false,
  p_registro boolean default true, p_rolagens boolean default false, p_itens boolean default false,
  p_presets boolean default false, p_lore boolean default false, p_quadro boolean default false
) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not eh_mestre(p_mesa) then
    raise exception 'Só o mestre pode resetar as fichas.' using errcode = '42501';
  end if;
  select count(*) into n from personagens where mesa_id = p_mesa and id = any(p_personagens);
  if p_status then
    update personagens p set
      ancora_ativa = false, pv_reserva = 0, san_reserva = 0, pe_reserva = 0, pd_reserva = 0, pv_temp = 0,
      pv_atual = coalesce(f.pv_max, p.pv_atual), san_atual = coalesce(f.san_max, p.san_atual),
      pe_atual = coalesce(f.pe_max, p.pe_atual),
      pd_atual = case when p.pd_atual is null and f.pd_max is null then null else coalesce(f.pd_max, p.pd_atual) end
    from fichas f
    where p.mesa_id = p_mesa and p.id = any(p_personagens) and f.personagem_id = p.id and f.variante = '99';
  end if;
  if p_condicoes then
    update personagens set condicoes = '{}' where mesa_id = p_mesa and id = any(p_personagens) and condicoes <> '{}';
  end if;
  if p_anotacoes then
    update personagens_privado set anotacoes = '' where mesa_id = p_mesa and personagem_id = any(p_personagens);
  end if;
  if p_itens then
    delete from personagem_itens where mesa_id = p_mesa and personagem_id = any(p_personagens);
    update personagens_privado set inventario = '[]' where mesa_id = p_mesa and personagem_id = any(p_personagens);
  end if;
  if p_presets then
    delete from presets_dados where mesa_id = p_mesa and personagem_id = any(p_personagens);
  end if;
  if p_lore then
    delete from notas_pessoais where mesa_id = p_mesa and personagem_id = any(p_personagens);
  end if;
  if p_quadro then
    delete from quadro_cartoes where mesa_id = p_mesa and personagem_id = any(p_personagens);
    delete from quadro_cartoes c
     where c.mesa_id = p_mesa and c.tipo = 'nota' and c.personagem_id is null
       and c.criado_por in (select m.user_id from membros m where m.mesa_id = p_mesa and m.personagem_id = any(p_personagens));
  end if;
  if p_registro then
    delete from log_alteracoes where mesa_id = p_mesa and personagem_id = any(p_personagens);
  end if;
  if p_rolagens then
    delete from rolagens where mesa_id = p_mesa and personagem_id = any(p_personagens);
  end if;
  return n;
end $$;
