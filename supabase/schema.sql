-- Run in the Supabase SQL Editor: once at the start, and again whenever this file changes.
-- Safe to re-run; does not delete rooms.
begin;
create schema if not exists soundera_private;
revoke all on schema soundera_private from public, anon, authenticated;
create table if not exists soundera_private.rooms (
  code text primary key check (code ~ '^[0-9]{6}$'),
  state jsonb not null,
  touched_at timestamptz not null default now()
);
alter table soundera_private.rooms enable row level security;
revoke all on soundera_private.rooms from public, anon, authenticated;

create or replace function soundera_private.score(g integer, y integer)
returns integer language sql immutable set search_path=pg_catalog as $$
select case when g is null then 0 when abs(g-y)=0 then 100 when abs(g-y)<=1 then 80 when abs(g-y)<=3 then 60 when abs(g-y)<=5 then 40 when abs(g-y)<=10 then 20 else 0 end
$$;

-- Artists match regardless of case, accents, spaces, punctuation and a leading "The".
create or replace function soundera_private.norm_artist(s text)
returns text language sql immutable set search_path=pg_catalog as $$
select coalesce(nullif(regexp_replace(plain,'[\s!-/:-@\[-`{-~‘’“”„–—]','','g'),''),trim(plain)) from (
  select regexp_replace(lower(translate(regexp_replace(normalize(s,NFD),'[\u0300-\u036f]','','g'),'đøłßĐØŁ','dolsdol')),'^\s*the\s+(?=\S)','') plain
) x
$$;

-- What one answer earned. Speed adds up to 50 %: all of it in the first 5 seconds, nothing after a minute.
create or replace function soundera_private.score_parts(p jsonb, track jsonb)
returns jsonb language plpgsql immutable set search_path=pg_catalog as $$
declare
  y integer:=soundera_private.score((p->>'guess')::integer,(track->>'year')::integer);
  -- Naming one artist of a duet is enough.
  a integer:=case when exists(select 1 from unnest(array[track->>'artist']||regexp_split_to_array(track->>'artist',' (&|feat\.|ft\.) ')) x
    where soundera_private.norm_artist(x)=soundera_private.norm_artist(p->>'artist')) then 100 else 0 end;
  sec integer:=coalesce((p->>'seconds')::integer,0); pct integer;
begin
  pct:=case when sec<=5 then 50 when sec>=60 then 0 else 50*(60-sec)/55 end;
  return jsonb_build_object('year',y,'artist',a,'speed',(y+a)*pct/100);
end $$;

-- Ends the round: scores all players and shows the song.
create or replace function soundera_private.reveal(r jsonb)
returns jsonb language plpgsql set search_path=pg_catalog as $$
declare
  cur integer:=(r->>'round')::integer; track jsonb:=r->'deck'->cur; updated jsonb:='[]'; p jsonb; parts jsonb; earned integer;
begin
  for p in select value from jsonb_array_elements(r->'players') loop
    parts:=soundera_private.score_parts(p,track);
    earned:=(parts->>'year')::integer+(parts->>'artist')::integer+(parts->>'speed')::integer;
    p:=p||jsonb_build_object('score',(p->>'score')::integer+earned,
      'results',(p->'results')||jsonb_build_array(jsonb_build_object('round',cur,'guess',p->'guess','artist',p->'artist','points',earned,'parts',parts)));
    updated:=updated||jsonb_build_array(p);
  end loop;
  return r||jsonb_build_object('players',updated,'phase','reveal',
    'timeline',(r->'timeline')||jsonb_build_array(track||jsonb_build_object('round',cur)));
end $$;

create or replace function soundera_private.room_view(r jsonb, tok text)
returns jsonb language plpgsql set search_path=pg_catalog as $$
declare
  p jsonb; players jsonb:='[]'; t jsonb; i integer:=0; me integer:=-1;
  host boolean:=r->>'host'=tok; show_answer boolean:=r->>'phase' in ('reveal','finished');
begin
  for p in select value from jsonb_array_elements(r->'players') loop
    if p->>'id'=tok then me:=i; end if;
    players:=players||jsonb_build_array(jsonb_build_object(
      'name',p->>'name','score',(p->>'score')::integer,'submitted',p->>'guess' is not null,
      'isHost',p->>'id'=r->>'host',
      'guess',case when show_answer or p->>'id'=tok then p->'guess' else 'null'::jsonb end,
      'artist',case when show_answer or p->>'id'=tok then p->'artist' else null end,
      'earned',case when show_answer then coalesce((p->'results'->(-1)->>'points')::integer,0) else null end,
      'parts',case when show_answer then p->'results'->(-1)->'parts' else null end
    ));
    i:=i+1;
  end loop;
  if me<0 then raise exception 'Niste član sobe.'; end if;
  t:=r->'deck'->((r->>'round')::integer);
  if r->>'phase'='lobby' then t:=null;
  elsif not show_answer then
    -- Only the host's device learns the song during the round, because it plays the music.
    if host then t:=jsonb_build_object('title',t->>'title','artist',t->>'artist'); else t:=null; end if;
  end if;
  return jsonb_build_object('rules',2,'code',r->>'code','mode',r->>'mode','rounds',(r->>'rounds')::integer,
    'round',(r->>'round')::integer,'phase',r->>'phase','isHost',host,'me',me,'track',t,
    'timeline',r->'timeline','players',players);
end $$;

create or replace function public.era_create(p_token text,p_name text,p_mode text,p_rounds integer,p_deck jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,soundera_private as $$
declare
  code_new text; r jsonb; deck jsonb; item jsonb; inserted integer;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{48}$' then raise exception 'Neispravan ključ igrača.'; end if;
  if p_name is null or length(trim(p_name)) not between 1 and 24 then raise exception 'Unesite ime do 24 znaka.'; end if;
  if p_mode is null or p_mode not in ('clue','dj') or p_rounds is null or p_rounds not between 3 and 20 then raise exception 'Neispravne postavke.'; end if;
  if p_deck is null or jsonb_typeof(p_deck)<>'array' then raise exception 'Neispravna lista.'; end if;
  if jsonb_array_length(p_deck)<p_rounds or jsonb_array_length(p_deck)>200 or length(p_deck::text)>150000 then raise exception 'Neispravna veličina liste.'; end if;
  for item in select value from jsonb_array_elements(p_deck) loop
    if jsonb_typeof(item)<>'object' or coalesce(length(trim(item->>'title')),0) not between 1 and 120 or
       coalesce(length(trim(item->>'artist')),0) not between 1 and 120 or
       coalesce(item->>'year','') !~ '^[0-9]{4}$' then raise exception 'Neispravna pjesma.'; end if;
    if (item->>'year')::integer not between 1900 and 2100 then raise exception 'Neispravna godina.'; end if;
  end loop;
  select jsonb_agg(x) into deck from (
    select jsonb_build_object('title',value->>'title','artist',value->>'artist','year',(value->>'year')::integer) x
    from jsonb_array_elements(p_deck) order by random() limit p_rounds
  ) shuffled;
  delete from soundera_private.rooms where touched_at < now()-interval '24 hours';
  loop
    code_new:= (100000+floor(random()*900000)::integer)::text;
    r:=jsonb_build_object('code',code_new,'host',p_token,'mode',p_mode,'rounds',p_rounds,'deck',deck,
      'phase','lobby','round',0,'started',null,'timeline','[]'::jsonb,'players',jsonb_build_array(
        jsonb_build_object('id',p_token,'name',trim(p_name),'score',0,'guess',null,'artist',null,'seconds',null,'results','[]'::jsonb)));
    insert into soundera_private.rooms(code,state) values(code_new,r) on conflict do nothing;
    get diagnostics inserted=row_count;
    exit when inserted=1;
  end loop;
  return soundera_private.room_view(r,p_token);
end $$;

create or replace function public.era_state(p_code text,p_token text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,soundera_private as $$
declare r jsonb;
begin
  select state into r from soundera_private.rooms where code=p_code;
  if not found then raise exception 'Soba ne postoji.'; end if;
  return soundera_private.room_view(r,p_token);
end $$;

create or replace function public.era_action(p_code text,p_token text,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,soundera_private as $$
declare
  r jsonb; p jsonb; updated jsonb; n text; a text; g integer; now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000);
  i integer:=0; me integer:=-1; cur integer; host boolean; phase text;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{48}$' then raise exception 'Neispravan ključ igrača.'; end if;
  -- A row lock serializes all changes, preventing lost guesses from simultaneous requests.
  select state into r from soundera_private.rooms where code=p_code for update;
  if not found then raise exception 'Soba ne postoji.'; end if;
  for p in select value from jsonb_array_elements(r->'players') loop
    if p->>'id'=p_token then me:=i; exit; end if;
    i:=i+1;
  end loop;
  cur:=(r->>'round')::integer; phase:=r->>'phase'; host:=r->>'host'=p_token;
  if p_action='join' then
    if me>=0 then return soundera_private.room_view(r,p_token); end if;
    if phase<>'lobby' then raise exception 'Igra je već započela.'; end if;
    if jsonb_array_length(r->'players')>=12 then raise exception 'Soba je puna.'; end if;
    n:=trim(p_payload->>'name');
    if n is null or length(n) not between 1 and 24 then raise exception 'Neispravno ime.'; end if;
    r:=jsonb_set(r,'{players}',(r->'players')||jsonb_build_array(jsonb_build_object('id',p_token,'name',n,'score',0,'guess',null,'artist',null,'seconds',null,'results','[]'::jsonb)));
  else
    if me<0 then raise exception 'Niste član sobe.'; end if;
    if p_action='guess' then
      p:=r->'players'->me;
      if phase<>'guess' or p->>'guess' is not null or (r->>'mode'='dj' and host) or
         p_payload->>'round' is distinct from cur::text then raise exception 'Pogađanje nije dostupno.'; end if;
      if coalesce(p_payload->>'year','') !~ '^[0-9]{4}$' then raise exception 'Unesite ispravnu godinu.'; end if;
      g:=(p_payload->>'year')::integer;
      if g not between 1900 and 2100 then raise exception 'Unesite ispravnu godinu.'; end if;
      if jsonb_typeof(coalesce(p_payload->'artist','null')) not in ('string','null') or length(p_payload->>'artist')>120 then raise exception 'Neispravan izvođač.'; end if;
      a:=nullif(trim(p_payload->>'artist'),'');
      r:=jsonb_set(r,array['players',me::text],p||jsonb_build_object('guess',g,'artist',a,
        'seconds',case when r->>'started' is null then 0 else greatest(0,(now_ms-(r->>'started')::bigint)/1000) end));
      -- The last answer shows the results to everyone.
      if not exists(select 1 from jsonb_array_elements(r->'players') q
        where q.value->>'guess' is null and not (r->>'mode'='dj' and q.value->>'id'=r->>'host')) then r:=soundera_private.reveal(r); end if;
    elsif not host then raise exception 'Samo voditelj može izvršiti ovu akciju.';
    elsif p_action='start' and phase='lobby' then
      if r->>'mode'='dj' and jsonb_array_length(r->'players')<2 then raise exception 'Pričekajte barem jednog igrača.'; end if;
      r:=jsonb_set(r,'{phase}','"guess"');
    elsif p_action='play' then
      -- The clock for the speed bonus starts when the host first plays the song of this round.
      if phase='guess' and p_payload->>'round'=cur::text and r->>'started' is null then r:=r||jsonb_build_object('started',now_ms); end if;
    elsif p_action='reveal' and phase='guess' then r:=soundera_private.reveal(r);
    elsif p_action='reveal' and phase='reveal' then null; -- The last answer came first.
    elsif p_action='next' and phase='reveal' then
      if cur+1>=(r->>'rounds')::integer then r:=jsonb_set(r,'{phase}','"finished"');
      else
        updated:='[]';
        for p in select value from jsonb_array_elements(r->'players') loop
          updated:=updated||jsonb_build_array(p||jsonb_build_object('guess',null,'artist',null,'seconds',null));
        end loop;
        r:=r||jsonb_build_object('players',updated,'phase','guess','round',cur+1,'started',null);
      end if;
    else raise exception 'Akcija nije dostupna.';
    end if;
  end if;
  update soundera_private.rooms set state=r,touched_at=now() where code=p_code;
  return soundera_private.room_view(r,p_token);
end $$;

revoke all on function soundera_private.score(integer,integer) from public, anon, authenticated;
revoke all on function soundera_private.norm_artist(text) from public, anon, authenticated;
revoke all on function soundera_private.score_parts(jsonb,jsonb) from public, anon, authenticated;
revoke all on function soundera_private.reveal(jsonb) from public, anon, authenticated;
revoke all on function soundera_private.room_view(jsonb,text) from public, anon, authenticated;
revoke all on function public.era_create(text,text,text,integer,jsonb) from public;
revoke all on function public.era_action(text,text,text,jsonb) from public;
revoke all on function public.era_state(text,text) from public;
grant execute on function public.era_create(text,text,text,integer,jsonb) to anon,authenticated;
grant execute on function public.era_action(text,text,text,jsonb) to anon,authenticated;
grant execute on function public.era_state(text,text) to anon,authenticated;
commit;
