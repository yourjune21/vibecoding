import { DatabaseSync } from 'node:sqlite'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import worker from './worker.mjs'
const db=new DatabaseSync(':memory:');db.exec(fs.readFileSync('schema.sql','utf8'))
const make=(sql,params=[])=>({bind(...p){return make(sql,p)},first(){return Promise.resolve(db.prepare(sql).get(...params))},all(){return Promise.resolve({results:db.prepare(sql).all(...params)})},run(){return Promise.resolve({meta:db.prepare(sql).run(...params)})}})
const env={DB:{prepare:make,batch:async a=>Promise.all(a.map(x=>x.run()))}}
async function call(op,body={},cookie=''){let r=await worker.fetch(new Request('https://example.test/api',{method:'POST',headers:{Origin:'https://example.test','Content-Type':'application/json',Cookie:cookie},body:JSON.stringify({op,...body})}),env);return {body:await r.json(),cookie:r.headers.get('Set-Cookie')?.split(';')[0],status:r.status}}
let rootCode=db.prepare("select invite from schools where id='root'").get().invite
let root=await call('login',{id:'root',password:rootCode,next:'sample password 123'});assert.equal(root.status,200)
let a=await call('create',{name:'테스트 A'},root.cookie),b=await call('create',{name:'테스트 B'},root.cookie)
let aa=await call('login',{id:a.body.issued.code,password:a.body.issued.invite,next:'school A password'}),bb=await call('login',{id:b.body.issued.code,password:b.body.issued.invite,next:'school B password'});assert.equal(aa.status,200);assert.equal(bb.status,200)
let data={year:2027,nw:1,ng:1,nb:0,na:1,grades:['1학년'],edit:true,form:1,people:[{id:'person1',name:'테스트 교사',role:'교사',token:'test-token',pin:'123456'}],jobs:[{id:'job1',name:'방송',dept:'교무',role:'교사'}],auth:true}
let saved=await call('save',{data,rev:0},aa.cookie);assert.equal(saved.body.rev,1)
assert.equal((await call('load',{},bb.cookie)).body.data,null)
assert.equal((await call('save',{data,rev:0},aa.cookie)).status,400)
assert.equal((await call('survey',{id:b.body.issued.code,token:'test-token',pin:'123456'})).status,400)
assert.equal((await call('survey',{id:a.body.issued.code,token:'test-token',pin:'wrong'})).status,400)
let s=await call('survey',{id:a.body.issued.code,token:'test-token',pin:'123456',answer:{w:['job1'],g:['1학년'],dept:[],avoid:[],ag:[],done:true}});assert.equal(s.status,200);assert.equal(s.body.old.done,true)
assert.equal((await call('load',{},aa.cookie)).body.answers['test-token'].done,true)
assert.equal((await call('load',{},bb.cookie)).body.answers['test-token'],undefined)
console.log('PASS: root setup, school creation, authentication, school isolation, optimistic lock, personal survey PIN, answer save')
