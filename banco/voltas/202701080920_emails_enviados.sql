-- Volta da migração 88: plataforma_emails com 1 e-mail opcional, as últimas 100 linhas do registro e sem o endereço.
drop function multiplica.plataforma_emails(jsonb, integer);
drop function multiplica.email_mascarado(text);
create or replace function multiplica.plataforma_emails(p_email text default null)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  u uuid := exigir_plataforma();
begin
  perform email_conferir();
  return jsonb_build_object(
    'ligado', email_ligado(),
    'pedidos_24h', (select count(*) from email_envio where situacao = 'pedido' and quando > now() - interval '1 day'),
    'limite_24h', (select total_dia from email_parametro),
    'linhas', coalesce((select jsonb_agg(jsonb_build_object('quando', x.quando, 'envio', x.envio, 'tipo', x.tipo, 'situacao', x.situacao,
                                                            'http_codigo', x.http_codigo, 'resend_id', x.resend_id, 'motivo', x.motivo) order by x.id desc)
                          from (select * from email_envio where p_email is null or para_hash = email_hash(p_email) order by id desc limit 100) x), '[]'));
end $$;
revoke execute on function multiplica.plataforma_emails(text) from public;
grant execute on function multiplica.plataforma_emails(text) to anon, authenticated;

notify pgrst, 'reload schema';
