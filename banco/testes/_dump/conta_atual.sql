CREATE OR REPLACE FUNCTION multiplica.conta_atual(p_aceita_troca boolean DEFAULT false)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  th text := sessao_cabecalho();
  v_conta uuid;
  v_usada timestamptz;
  v_trocar boolean;
begin
  if th is null then
    perform erro('sessao_invalida', 'Entre de novo com o seu e-mail e a sua senha.');
  end if;
  select s.conta_id, s.usada_em, c.trocar_senha into v_conta, v_usada, v_trocar
    from sessao s join conta c on c.id = s.conta_id
   where s.token_hash = th and s.encerrada_em is null and s.expira_em > now()
     and s.usada_em > now() - interval '12 hours' and c.ativo;
  if v_conta is null then
    perform erro('sessao_invalida', 'Entre de novo com o seu e-mail e a sua senha.');
  end if;
  if v_trocar and not coalesce(p_aceita_troca, false) then
    perform erro('trocar_senha', 'Troque a senha inicial antes de continuar.');
  end if;
  if v_usada < now() - interval '1 minute' then
    update sessao set usada_em = now() where token_hash = th;
  end if;
  return v_conta;
end $function$
;
