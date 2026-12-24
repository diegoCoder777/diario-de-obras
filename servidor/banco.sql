-- Diário de obras: tabelas e regras. As regras de perfil ficam aqui, no banco, e não na tela.
create table usuarios(
  id uuid primary key default gen_random_uuid(),
  login text unique check(login ~ '^[a-z0-9._@-]{3,80}$'),
  nome text not null check(length(nome) between 2 and 120),
  cargo text not null default '' check(length(cargo) <= 120),
  papel text not null check(papel in ('gestor','engenheiro','encarregado','cliente')),
  senha text, ativo boolean not null default true,
  convite text unique, convite_ate timestamptz, criado_em timestamptz not null default now());
create table sessoes(token text primary key, usuario_id uuid not null references usuarios on delete cascade,
  criada_em timestamptz not null default now(), expira_em timestamptz not null default now() + interval '30 days');
create index on sessoes(usuario_id);
create table tentativas(chave text not null, em timestamptz not null default now());
create index on tentativas(chave, em);
create table empresa(id int primary key default 1 check(id = 1), dados jsonb not null default '{}', alterado_em timestamptz not null default clock_timestamp());
insert into empresa default values;
create table obras(id text primary key check(id ~ '^[a-z0-9]{1,40}$'), dados jsonb not null, versao int not null default 1,
  apagada boolean not null default false, alterado_em timestamptz not null default clock_timestamp());
create table acessos(usuario_id uuid references usuarios on delete cascade, obra_id text references obras on delete cascade, primary key(usuario_id, obra_id));
create table rdos(id text primary key, obra_id text not null references obras, data date not null, numero int not null,
  status text not null default 'rascunho' check(status in ('rascunho','enviado','aprovado')),
  dados jsonb not null, autor text not null default '', hist jsonb not null default '[]', assina jsonb, versao int not null default 1,
  apagado boolean not null default false, criado_em timestamptz not null default now(), alterado_em timestamptz not null default clock_timestamp(),
  unique(obra_id, data), unique(obra_id, numero));
create index on rdos(alterado_em);
create table rdo_versoes(rdo_id text not null references rdos, versao int not null, dados jsonb not null, assina jsonb, em timestamptz not null default now(), primary key(rdo_id, versao));
create table fotos(id text primary key check(id ~ '^[a-z0-9]{6,40}$'), rdo_id text not null references rdos, tamanho int not null, por uuid references usuarios, em timestamptz not null default now());
create index on fotos(rdo_id);

create function erro(c text) returns void language plpgsql as $$ begin raise exception '%', c using errcode = 'P0001'; end $$;

-- Quem é o dono da sessão. Sessão vencida ou usuário desativado não passa.
create function eu(t text) returns usuarios language plpgsql as $$
declare u usuarios; begin
  select x.* into u from sessoes s join usuarios x on x.id = s.usuario_id where s.token = t and s.expira_em > now() and x.ativo;
  if u.id is null then perform erro('sessao'); end if;
  update sessoes set expira_em = now() + interval '30 days' where token = t and expira_em < now() + interval '25 days';
  return u; end $$;

create function ve(u usuarios, o text) returns boolean language sql stable as $$
  select exists(select 1 from obras where id = o and not apagada) and (u.papel = 'gestor' or exists(select 1 from acessos where usuario_id = u.id and obra_id = o)) $$;

create function publico(u usuarios) returns jsonb language sql stable as $$
  select jsonb_build_object('id', u.id, 'login', u.login, 'nome', u.nome, 'cargo', u.cargo, 'papel', u.papel) $$;

create function rdo_json(r rdos, papel text) returns jsonb language sql stable as $$
  select case when r.apagado or (papel = 'cliente' and r.status <> 'aprovado') then jsonb_build_object('id', r.id, 'apagado', true)
  else r.dados || jsonb_build_object('id', r.id, 'obraId', r.obra_id, 'data', r.data, 'numero', r.numero, 'status', r.status, 'autor', r.autor,
    'hist', case when papel = 'cliente' then '[]' else r.hist end, 'assina', r.assina, 'versao', r.versao) end $$;

create function obra_json(o obras) returns jsonb language sql stable as $$
  select case when o.apagada then jsonb_build_object('id', o.id, 'apagado', true) else o.dados || jsonb_build_object('id', o.id, 'versao', o.versao) end $$;

-- Tudo que mudou desde a última consulta. Se o perfil ou as obras da pessoa mudaram, manda o conjunto completo.
create function sincronizar(t text, desde timestamptz, chave text) returns jsonb language plpgsql as $$
declare u usuarios := eu(t); k text; tudo boolean; d timestamptz; begin
  select md5(u.papel || coalesce(string_agg(obra_id, ',' order by obra_id), '')) into k from acessos where usuario_id = u.id;
  tudo := desde is null or chave is distinct from k; d := desde - interval '20 seconds';
  return jsonb_build_object('agora', clock_timestamp(), 'chave', k, 'completo', tudo, 'usuario', publico(u),
    'empresa', (select dados from empresa where tudo or alterado_em > d),
    'obras', (select coalesce(jsonb_agg(obra_json(o)), '[]') from obras o where (tudo and not apagada or not tudo and alterado_em > d) and (u.papel = 'gestor' or exists(select 1 from acessos a where a.usuario_id = u.id and a.obra_id = o.id))),
    'rdos', (select coalesce(jsonb_agg(rdo_json(r, u.papel)), '[]') from rdos r where (tudo and not r.apagado and (u.papel <> 'cliente' or r.status = 'aprovado') or not tudo and r.alterado_em > d) and ve(u, r.obra_id)));
end $$;

create function salvar_rdo(t text, obra text, dia date, d jsonb, base int) returns jsonb language plpgsql as $$
declare u usuarios := eu(t); r rdos; k text; lim jsonb; begin
  if u.papel = 'cliente' or not ve(u, obra) then perform erro('permissao'); end if;
  if dia > (now() at time zone 'America/Sao_Paulo')::date + 1 or dia < coalesce(nullif((select dados->>'inicio' from obras where id = obra), '')::date, dia) then perform erro('data'); end if;
  select jsonb_object_agg(key, value) into lim from jsonb_each(d) where key in ('clima','chuva','ini','fim','efetivo','equip','ativ','ocor','mat','fotos','obs');
  foreach k in array array['efetivo','equip','ativ','ocor','mat','fotos'] loop
    if jsonb_typeof(lim->k) is distinct from 'array' or jsonb_array_length(lim->k) > 60 then perform erro('formato'); end if; end loop;
  if length(lim::text) > 120000 then perform erro('grande'); end if;
  perform 1 from obras where id = obra for update; -- numeração sem repetição, mesmo com duas pessoas ao mesmo tempo
  select * into r from rdos where obra_id = obra and data = dia for update;
  if r.id is null then
    if base <> 0 then perform erro('conflito'); end if;
    insert into rdos(id, obra_id, data, numero, dados, autor) values (obra || '-' || to_char(dia, 'YYYYMMDD'), obra, dia, (select coalesce(max(numero), 0) + 1 from rdos where obra_id = obra), lim, u.nome) returning * into r;
  elsif r.apagado and base = 0 then
    update rdos set apagado = false, status = 'rascunho', dados = lim, autor = u.nome, assina = null, versao = r.versao + 1, alterado_em = clock_timestamp() where id = r.id returning * into r;
  else
    if r.status <> 'rascunho' then perform erro('travado'); end if;
    if r.versao <> base then perform erro('conflito'); end if;
    update rdos set dados = lim, autor = u.nome, versao = r.versao + 1, alterado_em = clock_timestamp() where id = r.id returning * into r;
  end if;
  return rdo_json(r, u.papel); end $$;

create function mudar_rdo(t text, alvo text, acao text, motivo text, img text, base int) returns jsonb language plpgsql as $$
declare u usuarios := eu(t); r rdos; de text; para text; rot text; ass jsonb; begin
  select * into r from rdos where id = alvo and not apagado for update;
  if r.id is null or not ve(u, r.obra_id) or u.papel = 'cliente' or (acao <> 'enviar' and u.papel not in ('gestor','engenheiro')) then perform erro('permissao'); end if;
  select a, b, c into de, para, rot from (values ('enviar','rascunho','enviado','Enviado para aprovação'), ('aprovar','enviado','aprovado','Aprovado'), ('devolver','enviado','rascunho','Devolvido'), ('reabrir','aprovado','rascunho','Reaberto')) x(n, a, b, c) where n = acao;
  if para is null then perform erro('formato'); end if;
  if r.status <> de or r.versao <> base then perform erro('conflito'); end if;
  if acao in ('devolver','reabrir') and length(trim(coalesce(motivo, ''))) < 3 then perform erro('motivo'); end if;
  if acao = 'enviar' then
    if not exists(select 1 from jsonb_each_text(r.dados->'clima') where value <> '') or not exists(select 1 from jsonb_array_elements((r.dados->'ativ') || (r.dados->'ocor')) e where trim(e->>'desc') <> '') then perform erro('incompleto'); end if;
    if exists(select 1 from jsonb_array_elements(r.dados->'fotos') e where not exists(select 1 from fotos f where f.id = e->>'id' and f.rdo_id = r.id)) then perform erro('fotos'); end if;
  end if;
  if acao = 'aprovar' then
    if coalesce(img, '') <> '' and (img !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' or length(img) > 90000) then perform erro('formato'); end if;
    ass := jsonb_build_object('nome', u.nome, 'cargo', u.cargo, 'img', coalesce(img, ''), 'em', now());
    insert into rdo_versoes(rdo_id, versao, dados, assina) values (r.id, r.versao + 1, r.dados || jsonb_build_object('autor', r.autor, 'numero', r.numero), ass);
  end if;
  update rdos set status = para, assina = ass, versao = r.versao + 1, alterado_em = clock_timestamp(),
    autor = case when acao = 'enviar' then u.nome || case when u.cargo <> '' then ', ' || u.cargo else '' end else r.autor end,
    hist = r.hist || jsonb_build_object('acao', rot, 'quem', u.nome, 'em', now(), 'obs', left(coalesce(motivo, ''), 1000)) where id = r.id returning * into r;
  return rdo_json(r, u.papel); end $$;

create function apagar_rdo(t text, alvo text) returns jsonb language plpgsql as $$
declare u usuarios := eu(t); r rdos; begin
  select * into r from rdos where id = alvo and not apagado for update;
  if r.id is null or not ve(u, r.obra_id) or u.papel = 'cliente' or (r.hist <> '[]' and u.papel <> 'gestor') then perform erro('permissao'); end if;
  if r.status <> 'rascunho' then perform erro('travado'); end if;
  update rdos set apagado = true, versao = r.versao + 1, alterado_em = clock_timestamp() where id = alvo;
  return '{"ok":true}'; end $$;

create function salvar_obra(t text, alvo text, d jsonb, base int) returns jsonb language plpgsql as $$
declare u usuarios := eu(t); o obras; lim jsonb; begin
  if u.papel not in ('gestor','engenheiro') then perform erro('permissao'); end if;
  select jsonb_object_agg(key, value) into lim from jsonb_each(d) where key in ('nome','endereco','contratante','contrato','rt','crea','art','inicio','fim','dias','status','folgas','etapas','criado','exemplo');
  if length(trim(coalesce(lim->>'nome', ''))) < 2 or length(lim::text) > 60000 or jsonb_typeof(lim->'etapas') is distinct from 'array' then perform erro('formato'); end if;
  select * into o from obras where id = alvo for update;
  if o.id is null then
    if u.papel <> 'gestor' then perform erro('permissao'); end if;
    insert into obras(id, dados) values (alvo, lim) returning * into o;
  else
    if not ve(u, alvo) then perform erro('permissao'); end if;
    if o.versao <> base then perform erro('conflito'); end if;
    update obras set dados = lim, versao = o.versao + 1, alterado_em = clock_timestamp() where id = alvo returning * into o;
  end if;
  return obra_json(o); end $$;

create function apagar_obra(t text, alvo text) returns jsonb language plpgsql as $$
begin if (eu(t)).papel <> 'gestor' then perform erro('permissao'); end if;
  update obras set apagada = true, versao = versao + 1, alterado_em = clock_timestamp() where id = alvo; return '{"ok":true}'; end $$;

create function salvar_empresa(t text, d jsonb) returns jsonb language plpgsql as $$
begin if (eu(t)).papel <> 'gestor' then perform erro('permissao'); end if;
  if length(d::text) > 200000 or coalesce(d->>'logo', '') !~ '^(data:image/(jpeg|png);base64,[A-Za-z0-9+/=]+)?$' then perform erro('formato'); end if;
  update empresa set dados = jsonb_build_object('nome', left(coalesce(d->>'nome', ''), 120), 'cnpj', left(coalesce(d->>'cnpj', ''), 30), 'logo', coalesce(d->>'logo', '')), alterado_em = clock_timestamp();
  return (select dados from empresa); end $$;

create function equipe(t text) returns jsonb language plpgsql as $$
begin if (eu(t)).papel <> 'gestor' then perform erro('permissao'); end if;
  return (select coalesce(jsonb_agg(publico(u) || jsonb_build_object('ativo', u.ativo, 'entrou', u.senha is not null, 'convite', u.convite is not null and u.convite_ate > now(), 'obras', (select coalesce(jsonb_agg(obra_id), '[]') from acessos where usuario_id = u.id)) order by u.ativo desc, u.nome), '[]') from usuarios u); end $$;

-- Cria ou altera pessoa. Com "conv", gera um convite novo (primeiro acesso ou senha esquecida) e encerra as sessões dela.
create function salvar_pessoa(t text, alvo uuid, d jsonb, conv text) returns jsonb language plpgsql as $$
declare g usuarios := eu(t); u usuarios; begin
  if g.papel <> 'gestor' then perform erro('permissao'); end if;
  lock table usuarios in share row exclusive mode;
  if alvo is null then insert into usuarios(nome, papel) values (trim(d->>'nome'), d->>'papel') returning * into u;
  else select * into u from usuarios where id = alvo; if u.id is null then perform erro('formato'); end if; end if;
  update usuarios set nome = trim(d->>'nome'), cargo = trim(coalesce(d->>'cargo', '')), papel = d->>'papel', ativo = coalesce((d->>'ativo')::boolean, true),
    convite = coalesce(conv, convite), convite_ate = case when conv is null then convite_ate else now() + interval '7 days' end where id = u.id returning * into u;
  if not exists(select 1 from usuarios where papel = 'gestor' and ativo and senha is not null) then perform erro('ultimogestor'); end if;
  if conv is not null or not u.ativo then delete from sessoes where usuario_id = u.id; end if;
  delete from acessos where usuario_id = u.id;
  insert into acessos select u.id, o.id from obras o where o.id in (select jsonb_array_elements_text(coalesce(d->'obras', '[]')));
  return publico(u); end $$;

create function ver_convite(c text) returns jsonb language plpgsql as $$
declare u usuarios; begin select * into u from usuarios where convite = c and convite_ate > now() and ativo; if u.id is null then perform erro('convite'); end if; return publico(u); end $$;

create function aceitar_convite(c text, l text, n text, s text, tk text) returns jsonb language plpgsql as $$
declare u usuarios; begin
  select * into u from usuarios where convite = c and convite_ate > now() and ativo for update; if u.id is null then perform erro('convite'); end if;
  if u.login is null and exists(select 1 from usuarios where login = l) then perform erro('login'); end if;
  update usuarios set login = coalesce(u.login, l), nome = coalesce(nullif(trim(n), ''), nome), senha = s, convite = null, convite_ate = null where id = u.id returning * into u;
  delete from sessoes where usuario_id = u.id; insert into sessoes(token, usuario_id) values (tk, u.id); return publico(u); end $$;

-- Confere se a foto pode ser enviada (gravar = false) e depois registra (gravar = true).
create function foto_enviar(t text, f text, alvo text, tam int, gravar boolean) returns jsonb language plpgsql as $$
declare u usuarios := eu(t); r rdos; begin
  select * into r from rdos where id = alvo and not apagado;
  if r.id is null or u.papel = 'cliente' or not ve(u, r.obra_id) or exists(select 1 from fotos where id = f and rdo_id <> alvo) then perform erro('permissao'); end if;
  if r.status <> 'rascunho' then perform erro('travado'); end if;
  if not r.dados->'fotos' @> jsonb_build_array(jsonb_build_object('id', f)) then perform erro('formato'); end if;
  if gravar then insert into fotos(id, rdo_id, tamanho, por) values (f, alvo, tam, u.id) on conflict (id) do nothing; end if;
  return jsonb_build_object('ja', exists(select 1 from fotos where id = f)); end $$;

create function foto_ver(t text, f text) returns jsonb language plpgsql as $$
declare u usuarios := eu(t); begin
  if not exists(select 1 from fotos x join rdos r on r.id = x.rdo_id where x.id = f and not r.apagado and ve(u, r.obra_id) and (u.papel <> 'cliente' or r.status = 'aprovado')) then perform erro('permissao'); end if;
  return '{"ok":true}'; end $$;

-- Fotos tiradas do rascunho e que nunca fizeram parte de uma versão aprovada: podem sair do armazenamento.
create function sobras(alvo text) returns jsonb language sql as $$
  with x as (delete from fotos f using rdos r where r.id = alvo and f.rdo_id = r.id
    and not r.dados->'fotos' @> jsonb_build_array(jsonb_build_object('id', f.id))
    and not exists(select 1 from rdo_versoes v where v.rdo_id = alvo and v.dados->'fotos' @> jsonb_build_array(jsonb_build_object('id', f.id))) returning f.id)
  select coalesce(jsonb_agg(id), '[]') from x $$;
