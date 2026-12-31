-- Migração 88 (onda B22). A leitura de "E-mails enviados" na tela Plataforma. Só leitura, só a administração da plataforma.
-- plataforma_emails passa a aceitar filtro (tipo, situacao e email) e página, 50 por vez, com 1 linha por e-mail: o pedido e o
-- resultado juntos. Antes devolvia as últimas 100 linhas do registro, sem filtro nem página.
-- O registro segue sem e-mail. O endereço sai mascarado (m***@example.com), da conta que tem o mesmo resumo; sem conta, nulo.
-- Nunca devolve corpo, código, senha nem chave.

create function multiplica.email_mascarado(p_email text)
returns text language sql immutable
set search_path = pg_catalog
as $$ select left(p_email, 1) || '***@' || split_part(p_email, '@', 2) $$;

drop function multiplica.plataforma_emails(text);
create function multiplica.plataforma_emails(p_filtro jsonb default '{}', p_pagina integer default 1)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  u uuid := exigir_plataforma();
  f jsonb := coalesce(p_filtro, '{}');
  v_tipo text := nullif(f ->> 'tipo', '');
  v_situacao text := nullif(f ->> 'situacao', '');
  v_hash text := case when nullif(btrim(f ->> 'email'), '') is not null then email_hash(f ->> 'email') end;
  por_pagina constant integer := 50;
  v_pagina integer := greatest(1, coalesce(p_pagina, 1));
  r jsonb;
begin
  if jsonb_typeof(f) <> 'object' or exists (select 1 from jsonb_object_keys(f) k where k not in ('tipo', 'situacao', 'email')) then
    perform erro('filtro_invalido', 'Este filtro não existe nos e-mails enviados.');
  end if;
  perform email_conferir();
  with todos as (
    select e.id, e.envio, e.tipo, e.para_hash, e.quando, coalesce(x.situacao, e.situacao) as situacao, coalesce(x.motivo, e.motivo) as motivo
      from email_envio e
      left join email_envio x on x.envio = e.envio and x.situacao <> 'pedido' and e.situacao = 'pedido'
     where e.situacao = 'pedido' or not exists (select 1 from email_envio p where p.envio = e.envio and p.situacao = 'pedido')),
  achados as (
    select * from todos t where (v_tipo is null or t.tipo = v_tipo) and (v_situacao is null or t.situacao = v_situacao) and (v_hash is null or t.para_hash = v_hash)),
  desta as (select * from achados order by id desc limit por_pagina offset (v_pagina - 1)::bigint * por_pagina)
  select jsonb_build_object(
      'ligado', email_ligado(),
      'pedidos_24h', (select count(*) from email_envio where situacao = 'pedido' and quando > now() - interval '1 day'),
      'limite_24h', (select total_dia from email_parametro),
      'total', (select count(*) from achados), 'total_sem_filtro', (select count(*) from todos),
      'pagina', v_pagina, 'por_pagina', por_pagina, 'paginas', greatest(1, ceil((select count(*) from achados) / por_pagina::numeric))::integer,
      'linhas', coalesce((select jsonb_agg(jsonb_build_object('id', d.envio, 'quando', d.quando, 'tipo', d.tipo, 'situacao', d.situacao, 'motivo', d.motivo,
                                                              'para', email_mascarado(c.email)) order by d.id desc)
                            from desta d left join conta c on email_hash(c.email) = d.para_hash), '[]'))
    into r;
  return r;
end $$;

revoke execute on function multiplica.email_mascarado(text), multiplica.plataforma_emails(jsonb, integer) from public, anon, authenticated;
grant execute on function multiplica.plataforma_emails(jsonb, integer) to anon, authenticated;

notify pgrst, 'reload schema';
