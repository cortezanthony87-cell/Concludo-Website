import {PGlite} from '@electric-sql/pglite'
import fs from 'node:fs'
let db=new PGlite()
let p='00000000-0000-0000-0000-000000000001',u='00000000-0000-0000-0000-000000000002'
await db.exec(`create schema auth;create schema cw;create role anon;create role authenticated; create function auth.uid() returns uuid language sql as $$select '${u}'::uuid$$;
create table public.profiles(id uuid,is_suspended boolean);insert into public.profiles values('${u}',false);
create table cw.selected_project(id uuid,team uuid,plan jsonb); create table cw.company(id uuid,owner uuid);create table cw.unit(id uuid,org uuid);
create table cw.plan(id uuid,closed timestamp,outcome text);create table cw.blueprint(project uuid);insert into cw.blueprint values('${p}');
create table cw.phase(project uuid,id uuid,title text,position int,tag text); insert into cw.phase values('${p}','${p}','Plan',1,'');
create table cw.planned(project uuid,id uuid,phase uuid,title text,state text,kind text,starts date,"completedAt" date,instructions text,finish text,checklist jsonb,repeat text,updated timestamp);insert into cw.planned(project,id,phase,title,state) values('${p}','${u}','${p}','Task','not_started');
create table cw.plan_link(item uuid,predecessor uuid);
create function cw.planned_now(q cw.planned) returns table(title text,state text,due date,assignee uuid) language sql as $$select q.title,q.state,current_date,null::uuid$$;
create function cw.project_access(uuid,uuid) returns text language sql as $$select 'Edit'::text$$;
${['cw.release_ok(uuid)','cw.on_switch()','public.auth_email_is_confirmed(uuid)','public.can_use_feature(uuid,text)','cw.selected_read(uuid,cw.selected_project)'].map(x=>'create function '+x+' returns boolean language sql as $$select true$$;').join('')}
insert into cw.selected_project values('${p}',null,'{"lead":"${u}","phases":[{"title":"Test"}],"items":[{"state":"completed","phase":0}]}');`)
await db.exec(fs.readFileSync('review.sql','utf8'))
let call=async(data={})=>(await db.query('select public.cw_phase_review_v1($1::jsonb) r',[JSON.stringify({id:p,...data})])).rows[0].r
let sign=async(scope,ref,opt={})=>call({...opt,scope,ref,expected:(await call(opt)).ready[scope+':'+ref]})
async function reject(fn){let denied=false;try{await fn()}catch(e){denied=true}if(!denied)throw Error('not denied')}
await reject(()=>sign('phase',p))
await db.exec("update cw.planned set state='completed'")
await reject(()=>sign('project','all'))
await sign('task',u);await sign('phase',p);await sign('phase',p);await sign('project','all')
if(Object.keys((await call()).approvals).length!==3)throw Error('sign-off missing')
const old=(await call()).ready['task:'+u]
await db.exec("update cw.planned set title='Changed'")
if(Object.keys((await call()).approvals).length)throw Error('stale')
await reject(()=>call({scope:'task',ref:u,expected:old}))
await sign('phase','0',{restricted:true});await sign('project','all',{restricted:true})
await db.exec("create or replace function cw.project_access(uuid,uuid) returns text language sql as $$select 'Team'::text$$")
await reject(()=>sign('phase',p))
await db.exec("create or replace function cw.project_access(uuid,uuid) returns text language sql as $$select null::text$$")
await reject(()=>call())
console.log('SQL pass')
await db.close()
