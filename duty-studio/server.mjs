async function handle(req,env){
const url=new URL(req.url),headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'"}
if(req.method==='GET')return new Response(page,{headers:{...headers,'Content-Type':'text/html;charset=utf-8'}})
const out=(v,c=200,h={})=>Response.json(v,{status:c,headers:{...headers,...h}})
if(req.method!=='POST'||req.headers.get('Origin')!==url.origin||req.headers.get('Content-Type')!=='application/json')return out({error:'요청을 확인하세요'},403)
const db=(sql,...p)=>env.DB.prepare(sql).bind(...p),one=(...a)=>db(...a).first(),run=(...a)=>db(...a).run(),now=Date.now(),uuid=()=>crypto.randomUUID().replaceAll('-',''),fail=msg=>out({error:msg},400)
const hash=async(p,s)=>{
let enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(p),'PBKDF2',false,['deriveBits'])
return s+':'+btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(s),iterations:100000},key,256))))}
try{
if(+(req.headers.get('Content-Length')||0)>2100000)return fail('요청 용량 초과')
const b=await req.json(),{op,id,token}=b,ip=req.headers.get('CF-Connecting-IP')||'local'
if(op==='login'||op==='survey'){
let t=await one('SELECT * FROM tries WHERE ip=?',ip)
if(t&&t.until>now&&t.count>=30)return fail('잠시 후 다시 시도하세요.')
const bad=async()=>{await run('INSERT INTO tries VALUES(?,1,?) ON CONFLICT(ip) DO UPDATE SET count=CASE WHEN until<? THEN 1 ELSE count+1 END,until=CASE WHEN until<? THEN excluded.until ELSE until END',ip,now+300000,now,now);return fail('코드 또는 비밀번호를 확인하세요.')}
let s=await one('SELECT * FROM schools WHERE id=? AND active=1',id)
if(!s)return bad()
if(op==='survey'){
let d=JSON.parse(s.data||'{}'),p=d.people?.find(x=>x.token===token&&token&&(!d.auth||pCheck(x,b)))
function pCheck(x,b){return x.pin&&x.pin===b.pin}
if(!p)return bad()
let old=JSON.parse((await one('SELECT body FROM answers WHERE token=? AND school=?',token,id))?.body||'{}')
const {year,nw,ng,nb,na,grades,start,end,extra,edit,required,avoidG,keep}=d
let result=d.publication?.[p.id]
let jobs=d.jobs.filter(j=>!j.skip&&(!j.role||j.role===p.role)&&(!j.candidates?.length||j.candidates.includes(p.id)))
if(b.reply&&result){old.confirm=true;old.request=String(b.reply.request||'').slice(0,600)}
else if(b.answer){
if((start&&now<Date.parse(start+'+09:00'))||(end&&now>Date.parse(end+'+09:00'))||(!edit&&old.done&&old.form===d.form))return fail('응답 기간 또는 수정 권한을 확인하세요.')
let a=b.answer;if(a.none){a.w=[];a.g=[];a.dept=[]}
for(let [k,n,choices] of [['w',nw,jobs.map(j=>j.id)],['g',ng,grades],['dept',nb,jobs.map(j=>j.dept).filter(Boolean)],['avoid',na,jobs.map(j=>j.id)],['ag',avoidG?1:0,grades]]){
let l=(a[k]||[]).slice(0,n).filter(Boolean)
if(l.some(x=>!choices.includes(x))||new Set(l).size!==l.length)return fail('중복 또는 유효하지 않은 항목입니다.')
if(a.done&&!a.none&&['w','g','dept'].includes(k)&&l.length<Math.min(n,new Set(choices).size,required?n:1))return fail('필수 순위를 입력하세요.')
old[k]=[...l,...Array(Math.max(0,n-l.length)).fill(''),...(old[k]||[]).slice(n)]
}
if(old.w.slice(0,nw).some(x=>x&&old.avoid.slice(0,na).includes(x)))return fail('희망과 기피가 겹칩니다.')
Object.assign(old,{note:String(a.note||'').slice(0,800),keep:a.keep,none:a.none,done:!!a.done,form:d.form})
}
if(b.answer||b.reply||!old.seen){old.seen=true;await run('INSERT INTO answers VALUES(?,?,?) ON CONFLICT(token) DO UPDATE SET body=excluded.body',token,id,JSON.stringify(old))}
return out({name:p.name,school:s.name,career:p.career,local:p.local,prev:p.prev,year,nw,ng,nb,na,grades,start,end,extra,edit,required,avoidG,keep,old,result,jobs:jobs.map(j=>({id:j.id,name:j.name,dept:j.dept,lead:j.lead,detail:j.detail,points:d.showPoints?j.points:null}))})
}
if(typeof b.password!=='string'||b.password.length>128)return bad()
if(s.invite&&s.invite===b.password){
if(typeof b.next!=='string'||b.next.length<10||b.next.length>128)return fail('최초 접속 시 새 비밀번호 10자 이상을 입력하세요.')
let res=await run('UPDATE schools SET invite=NULL,pass=? WHERE id=? AND invite=?',await hash(b.next,uuid()),id,b.password)
if(!res.meta.changes)return bad()
}else if(!s.pass||s.pass!==await hash(String(b.password),s.pass.split(':')[0]))return bad()
let sid=uuid()
await run('DELETE FROM sessions WHERE until<?',now)
await run('INSERT INTO sessions VALUES(?,?,?,?)',sid,id,s.version,now+28800000)
return out({id},200,{'Set-Cookie':'__Host-duty='+sid+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=28800'})
}
if(op==='view'){
let s=await one('SELECT data,name FROM schools WHERE id=? AND active=1',id),d=JSON.parse(s?.data||'{}')
if(!token||token!==d.view)return fail('열람이 종료되었습니다.')
return out({school:s.name,rows:d.screen||[]})
}
let sid=req.headers.get('Cookie')?.match(/__Host-duty=([a-f0-9]+)/)?.[1]||''
let s=await one('SELECT s.* FROM schools s JOIN sessions t ON s.id=t.id AND s.version=t.version WHERE t.token=? AND t.until>? AND s.active=1',sid,now)
if(!s)return out({error:'다시 로그인하세요.'},401)
if(op==='logout'){await run('DELETE FROM sessions WHERE token=?',sid);return out({})}
if(s.id==='root'){
let code=id,invite=uuid().slice(0,16).toUpperCase()
if(op==='create'&&b.name?.trim()){code='SCH-'+uuid().slice(0,8).toUpperCase();await run('INSERT INTO schools(id,name,invite) VALUES(?,?,?)',code,b.name.trim(),invite)}
if(id&&id!=='root'){
if(op==='reset')await run('UPDATE schools SET pass=NULL,invite=?,version=version+1 WHERE id=?',invite,id)
if(op==='toggle')await run('UPDATE schools SET active=1-active,version=version+1 WHERE id=?',id)
}
return out({list:(await db("SELECT id,name,active,invite IS NOT NULL AS pending FROM schools WHERE id!='root' ORDER BY rowid DESC").all()).results,issued:['reset','create'].includes(op)?{code,invite}:null})
}
if(op==='save'){
let data=JSON.stringify(b.data)
if(new TextEncoder().encode(data).length>1850000)return fail('저장 용량 초과. 백업 후 이전 안을 정리하세요.')
let r=await run('UPDATE schools SET data=?,rev=rev+1 WHERE id=? AND rev=? AND version=?',data,s.id,b.rev,s.version)
if(r.meta.changes&&b.restoreAnswers&&typeof b.restoreAnswers==='object'){
 const allowed=new Set(b.data.people.map(x=>x.token))
 const batch=Object.entries(b.restoreAnswers).filter(([token])=>allowed.has(token)).map(([token,body])=>db('INSERT INTO answers VALUES(?,?,?) ON CONFLICT(token) DO UPDATE SET body=excluded.body WHERE school=excluded.school',token,s.id,JSON.stringify(body)))
 if(batch.length)await env.DB.batch(batch)
}
return r.meta.changes?out({rev:s.rev+1}):fail('다른 곳에서 변경했습니다. 백업 후 새로고침하세요.')
}
return out({name:s.name,id:s.id,data:JSON.parse(s.data||'null'),rev:s.rev,answers:Object.fromEntries((await db('SELECT token,body FROM answers WHERE school=?',s.id).all()).results.map(x=>[x.token,JSON.parse(x.body)]))})
}catch(e){return fail('요청을 처리하지 못했습니다. 입력값과 연결을 확인하세요.')}
}
export default {fetch:handle}

