-- 0039: modo Cinema da ficha.
-- tema_ficha: tema escolhido pelo jogador (id de src/lib/temasFicha.ts; nulo = tema padrão).
-- retrato_caminho: retrato grande (PNG com fundo transparente) mostrado no centro do modo Cinema.
--   Fica em midia/personagens/<mesa>/<personagem>/, que o dono já pode enviar e a mesa já pode ler.
-- As duas são nulas por padrão, então backups antigos continuam restaurando.

alter table public.personagens add column if not exists tema_ficha text;
alter table public.personagens add column if not exists retrato_caminho text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'personagens_tema_ficha_formato') then
    alter table public.personagens add constraint personagens_tema_ficha_formato
      check (tema_ficha is null or tema_ficha ~ '^[a-z0-9-]{1,40}$');
  end if;
end $$;
