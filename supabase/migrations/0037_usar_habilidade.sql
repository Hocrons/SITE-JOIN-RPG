-- 0037: usar uma habilidade pelo site.
-- Desconta o custo (PE, PD, PV ou SAN) e registra o uso no histórico de rolagens da mesa,
-- para o mestre ver quem usou o quê. Tudo numa transação: sem saldo, nada acontece.

create or replace function public.usar_habilidade(
  p_mesa uuid, p_personagem uuid, p_nome text, p_custo int default 0,
  p_recurso text default 'pe', p_detalhe text default null, p_secreta boolean default false)
returns rolagens
language plpgsql security definer set search_path = public as $$
declare
  campo text;
  saldo int;
  quem  text;
  rot   text;
  r     rolagens;
begin
  if not eh_membro(p_mesa) then
    raise exception 'Você não está nesta mesa.' using errcode = '42501';
  end if;
  if p_personagem is null or not (eh_mestre(p_mesa) or eh_dono(p_personagem)) then
    raise exception 'Você só pode usar habilidades do seu personagem.' using errcode = '42501';
  end if;
  if not exists (select 1 from personagens where id = p_personagem and mesa_id = p_mesa) then
    raise exception 'Personagem de outra mesa.';
  end if;
  if coalesce(p_custo, 0) < 0 or p_custo > 100 then
    raise exception 'Custo inválido.';
  end if;
  if length(coalesce(p_nome, '')) = 0 or length(p_nome) > 120 then
    raise exception 'Nome da habilidade inválido.';
  end if;

  campo := case lower(coalesce(p_recurso, 'pe'))
             when 'pe' then 'pe_atual' when 'pd' then 'pd_atual'
             when 'pv' then 'pv_atual' when 'san' then 'san_atual' end;
  if campo is null then raise exception 'Recurso inválido.'; end if;
  rot := upper(coalesce(p_recurso, 'pe'));

  if coalesce(p_custo, 0) > 0 then
    execute format('select coalesce(%I, 0) from personagens where id = $1 for update', campo)
      into saldo using p_personagem;
    if saldo < p_custo then
      raise exception 'Você tem % %, e % custa %.', saldo, rot, p_nome, p_custo;
    end if;
    execute format('update personagens set %1$I = %1$I - $1 where id = $2', campo)
      using p_custo, p_personagem;
  end if;

  select nome into quem from personagens where id = p_personagem;

  insert into rolagens (mesa_id, user_id, autor, personagem_id, titulo, expressao, detalhes, total, critico, secreta)
  values (p_mesa, auth.uid(), coalesce(quem, '?'), p_personagem, left(p_nome, 120), 'uso',
          jsonb_build_object('uso', true, 'custo', coalesce(p_custo, 0), 'recurso', rot,
                             'detalhe', left(p_detalhe, 300), 'termos', '[]'::jsonb),
          0, false, coalesce(p_secreta, false))
  returning * into r;
  return r;
end $$;
revoke all on function public.usar_habilidade(uuid, uuid, text, int, text, text, boolean) from public, anon;
grant execute on function public.usar_habilidade(uuid, uuid, text, int, text, text, boolean) to authenticated;
