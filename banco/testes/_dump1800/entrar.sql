CREATE OR REPLACE FUNCTION multiplica.entrar(p_email text, p_senha text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  e text := lower(btrim(coalesce(p_email, '')));
  co conta;
  certo boolean;
  tok text;
  recusa jsonb := falha('entrada_recusada',
    'E-mail ou senha não conferem. Depois de 5 tentativas erradas, a entrada fica bloqueada por 15 minutos.');
begin
  if not limite('entrar', 30) then
    return falha_muitas();
  end if;
  select * into co from conta where email = e for update;
  if co.id is null then
    perform extensions.crypt(coalesce(p_senha, ''), '$2a$10$MultiplicaEntrarFixo12');
    perform auditar_conta(null, 'entrar_falha', null, jsonb_build_object('motivo', 'sem_conta'));
    return recusa;
  end if;
  certo := co.senha_hash = extensions.crypt(coalesce(p_senha, ''), co.senha_hash);
  if not co.ativo then
    perform auditar_conta(co.id, 'entrar_falha', co.id, jsonb_build_object('motivo', 'conta_inativa'));
    return recusa;
  end if;
  if co.bloqueada_ate > now() then
    perform auditar_conta(co.id, 'entrar_falha', co.id, jsonb_build_object('motivo', 'bloqueada'));
    return recusa;
  end if;
  if not certo then
    if co.falhas + 1 >= 5 then
      update conta set falhas = 0, bloqueada_ate = now() + interval '15 minutes' where id = co.id;
      perform auditar_conta(co.id, 'conta_bloqueio', co.id, jsonb_build_object('ate', now() + interval '15 minutes'));
    else
      update conta set falhas = co.falhas + 1 where id = co.id;
      perform auditar_conta(co.id, 'entrar_falha', co.id, jsonb_build_object('motivo', 'senha', 'falhas', co.falhas + 1));
    end if;
    return recusa;
  end if;

  tok := encode(extensions.gen_random_bytes(32), 'hex');
  insert into sessao (token_hash, conta_id, expira_em, origem_hash)
  values (encode(extensions.digest(tok, 'sha256'), 'hex'), co.id, now() + interval '7 days', origem_hash());
  update conta set falhas = 0, bloqueada_ate = null, ultimo_acesso = now() where id = co.id;
  perform auditar_conta(co.id, 'entrar', co.id);
  return jsonb_build_object('ok', true, 'token', tok, 'expira_em', now() + interval '7 days',
                            'trocar_senha', co.trocar_senha, 'nome', nome_mostrar(co.nome, co.nome_exibicao),
                            'plataforma', exists (select 1 from plataforma_admin where conta_id = co.id));
end $function$
;
