-- Volta da 75. Saem o envio, o registro de e-mails e a tarefa que confere a resposta. A chave fica no Vault.
do $$
begin
  -- 2 perguntas: sem o pg_cron, a 2ª nem pode ser lida
  if to_regclass('cron.job') is not null then
    if exists (select 1 from cron.job where jobname = 'multiplica_email_conferir') then
      perform cron.unschedule('multiplica_email_conferir');
    end if;
  end if;
end $$;

drop function multiplica.plataforma_emails(text);
drop function multiplica.email_conferir();
drop function multiplica.email_enviar(text, text, text);
drop function multiplica.email_modelo(text, text, text);
drop function multiplica.email_travar(text);
drop function multiplica.email_ligado();
drop table multiplica.email_envio;
drop table multiplica.email_parametro;
drop function multiplica.email_envio_recusa();

notify pgrst, 'reload schema';
