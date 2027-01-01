import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createFellowshipMesh } from './pan.mjs';
// Test doubles only; cross-repository integration runs against pinned real adapters separately.
const projectFellowshipMembership=({viewer,mesh})=>({relationship:'participates-in',subject:viewer,mesh,grantsAuthority:false});
const parseEnvelope=(raw,now)=>{const e=JSON.parse(raw);return e.expiresAtMs>now?{envelope:e}:{reason:'expired'};};
const createEnvelopeAdmission=()=> (raw,now,verify)=>{const p=parseEnvelope(raw,now);return {outcome:p.envelope&&verify(raw,p.envelope)?'eligible':'refused'};};
const dryadProjection=(r,g)=>r.filter(x=>g.includes(x.grant));

function fixture() {
  let now=1000, principal='owner-pan';
  const request={mesh:'family-mesh',owner:'owner-pan',recipient:'recipient-pan',artifact:'artifact-private',revision:'rev-one',grant:'grant-one',purpose:'family'};
  const asset={owner:request.owner,id:request.artifact,revision:request.revision,digest:'a'.repeat(64),state:'current'};
  const grant={id:request.grant,mesh:request.mesh,owner:request.owner,recipient:request.recipient,artifact:request.artifact,revision:request.revision,purpose:request.purpose,issuedAt:500,expiresAt:900000,status:'active',ownerConsented:true,action:'reference.read',digest:asset.digest};
  const members=new Map([request.owner,request.recipient,'other-pan'].map(p=>[p,{mesh:request.mesh,pan:p,active:true,consented:true,expiresAt:1000000}]));
  let calls=0;
  const diamond={principal:()=>principal,membership:(m,p)=>m===request.mesh?members.get(p):null,grant:id=>id===grant.id?{...grant}:null,artifact:(o,a,r)=>o===asset.owner&&a===asset.id&&r===asset.revision?{...asset}:null};
  const hermes={parse:parseEnvelope,admit:createEnvelopeAdmission()};
  const dryad={project:(r,g)=>{calls++;return dryadProjection(r,g)}};
  const genome={project:projectFellowshipMembership};
  const fam=createFellowshipMesh({diamond,hermes,dryad,genome,clock:()=>now});
  const login=p=>{principal=p};
  const tick=t=>{now=t};
  const share=()=>{login(request.owner);const s=fam.stage(request);assert.equal(s.outcome,'staged');login(request.recipient);assert.equal(fam.accept(s.offerRef).outcome,'accepted-reference');return s.offerRef;};
  return {fam,request,asset,grant,members,login,tick,share,diamond,hermes,dryad,genome,clock:()=>now,calls:()=>calls};
}
const refusal=(r)=>assert.deepEqual(r,{outcome:'refused'});
const list=(f,purpose='family')=>f.fam.project(f.request.mesh,purpose).references;
test('member has no implicit access',()=>{const f=fixture(); f.login('recipient-pan');assert.deepEqual(list(f),[]);});
test('owner staged, recipient accepts, adapter seams enforce reference filtering',()=>{const f=fixture();const s=f.fam.stage(f.request);f.login('recipient-pan');assert.deepEqual(list(f),[]);assert.equal(f.fam.accept(s.offerRef).outcome,'accepted-reference');const p=f.fam.project(f.request.mesh,'family');assert.deepEqual(p.references,[{offerRef:s.offerRef,standing:'consented-reference',grantsAuthority:false}]);assert.equal(p.genome.grantsAuthority,false);assert.ok(f.calls()>0);});
test('wrong actor cannot stage a forged owner request',()=>{const f=fixture();f.login('other-pan');refusal(f.fam.stage(f.request));});
test('owner cannot accept on recipient behalf',()=>{const f=fixture();const s=f.fam.stage(f.request);refusal(f.fam.accept(s.offerRef));});
test('unrelated mesh member cannot accept or see reference',()=>{const f=fixture();const s=f.fam.stage(f.request);f.login('other-pan');refusal(f.fam.accept(s.offerRef));assert.deepEqual(list(f),[]);});
test('no transitive access through another member',()=>{const f=fixture();f.share();f.login('other-pan');assert.deepEqual(list(f),[]);});
test('no wildcard or widened purpose',()=>{const f=fixture();for(const p of ['*','learning'])refusal(f.fam.stage({...f.request,purpose:p}));});
test('wrong mesh, recipient, artifact, revision and grant rejected',()=>{const f=fixture();for(const k of ['mesh','recipient','artifact','revision','grant'])refusal(f.fam.stage({...f.request,[k]:'different-ref'}));});
test('grant missing or not explicitly owner-consented',()=>{const f=fixture();f.grant.ownerConsented=false;refusal(f.fam.stage(f.request));f.grant.ownerConsented=true;f.grant.status='revoked';refusal(f.fam.stage(f.request));});
test('inactive membership blocks source or destination',()=>{const f=fixture();f.members.get('recipient-pan').active=false;refusal(f.fam.stage(f.request));f.members.get('recipient-pan').active=true;f.members.get('owner-pan').consented=false;refusal(f.fam.stage(f.request));});
test('expiry before accept prevents reference delivery',()=>{const f=fixture();f.grant.expiresAt=2000;const s=f.fam.stage(f.request);f.tick(2000);f.login('recipient-pan');refusal(f.fam.accept(s.offerRef));});
test('message TTL bounds unaccepted offers even with longer grants',()=>{const f=fixture();const s=f.fam.stage(f.request);f.login('recipient-pan');f.tick(301000);refusal(f.fam.accept(s.offerRef));});
test('revocation between stage and accept fails closed',()=>{const f=fixture();const s=f.fam.stage(f.request);f.grant.status='revoked';f.login('recipient-pan');refusal(f.fam.accept(s.offerRef));});
test('revocation after acceptance removes future projection',()=>{const f=fixture();const id=f.share();f.grant.status='revoked';assert.deepEqual(list(f),[]);refusal(f.fam.accept(id));});
test('membership withdrawal after acceptance removes access',()=>{const f=fixture();f.share();f.members.get('owner-pan').active=false;assert.deepEqual(list(f),[]);});
test('recipient exit denies even empty projection',()=>{const f=fixture();f.share();f.members.get('recipient-pan').active=false;refusal(f.fam.project(f.request.mesh,'family'));});
test('decline before and after acceptance prevents future projection',()=>{const f=fixture();const s=f.fam.stage(f.request);f.login('recipient-pan');assert.equal(f.fam.decline(s.offerRef).outcome,'declined');refusal(f.fam.accept(s.offerRef));const g=fixture();const id=g.share();g.fam.decline(id);assert.deepEqual(list(g),[]);});
test('new digest, supersession and grant mismatch disallow projection',()=>{const f=fixture();f.share();f.asset.digest='b'.repeat(64);assert.deepEqual(list(f),[]);f.asset.digest='a'.repeat(64);f.asset.state='superseded';assert.deepEqual(list(f),[]);});
test('exact digest required at stage',()=>{const f=fixture();f.grant.digest='b'.repeat(64);refusal(f.fam.stage(f.request));});
test('wrong purpose cannot see accepted offer',()=>{const f=fixture();f.share();assert.deepEqual(list(f,'project'),[]);});
test('duplicate acceptance is harmless, no duplicate offer per grant',()=>{const f=fixture();const id=f.share();assert.equal(f.fam.accept(id).outcome,'duplicate');assert.equal(list(f).length,1);f.login('owner-pan');refusal(f.fam.stage(f.request));});
test('no private or unexpected request fields',()=>{const f=fixture();for(const extra of [{body:'secret'},{credential:'secret'},{wildcard:true}])refusal(f.fam.stage({...f.request,...extra}));});
test('projection and receipts contain no asset digest or private asset id',()=>{const f=fixture();f.share();const result=JSON.stringify([f.fam.project(f.request.mesh,'family'),f.fam.localWitness()]);for(const v of [f.asset.digest,f.asset.id,f.grant.id])assert.ok(!result.includes(v));});
test('receipt chain verifies and returned history cannot be mutated',()=>{const f=fixture();f.share();list(f);const w=f.fam.localWitness();let p=null;for(const r of w){assert.equal(r.prior,p);const {digest,...body}=r;assert.equal(digest,createHash('sha256').update(JSON.stringify(body)).digest('hex'));p=digest;}w[0].outcome='tampered';assert.equal(f.fam.localWitness()[0].outcome,'staged');});
test('trusted clock rollback fails closed',()=>{const f=fixture();f.share();f.tick(1);refusal(f.fam.project(f.request.mesh,'family'));});
test('resolver unavailable fails closed without leaking errors',()=>{const f=fixture();f.diamond.grant=()=>{throw Error('secret')};refusal(f.fam.stage(f.request));});
test('untrusted projection output rejected',()=>{const f=fixture();f.share();f.dryad.project=(r)=>r.map(x=>({...x,body:'secret'}));refusal(f.fam.project(f.request.mesh,'family'));});
test('separate mesh membership is not inherited',()=>{const f=fixture();f.share();refusal(f.fam.project('project-mesh','family'));});
test('expired grant removes previously accepted reference',()=>{const f=fixture();f.share();f.tick(f.grant.expiresAt);assert.deepEqual(list(f),[]);});
test('non-reference action and future-issued grants refused',()=>{const f=fixture();f.grant.action='write';refusal(f.fam.stage(f.request));f.grant.action='reference.read';f.grant.issuedAt=1001;refusal(f.fam.stage(f.request));});
test('no claim of game or production authority in projection',()=>{const f=fixture();f.share();const r=f.fam.project(f.request.mesh,'family');assert.equal(r.membership.grantsAuthority,false);assert.equal(r.genome.grantsAuthority,false);assert.equal(Object.hasOwn(r,'assessments'),false);});

test('observed revocation cannot reanimate old consent',()=>{const f=fixture();f.share();f.grant.status='revoked';assert.deepEqual(list(f),[]);f.grant.status='active';assert.deepEqual(list(f),[]);});
test('observed recipient exit cannot reanimate old consent',()=>{const f=fixture();f.share();f.members.get('recipient-pan').active=false;refusal(f.fam.project(f.request.mesh,'family'));f.members.get('recipient-pan').active=true;assert.deepEqual(list(f),[]);});
test('genome projection cannot grant authority',()=>{const f=fixture();f.share();f.genome.project=()=>({grantsAuthority:true});refusal(f.fam.project(f.request.mesh,'family'));});

import {persistFellowshipWitness,verifyFellowshipWitness} from './pan.mjs';
import {mkdtemp,readFile,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('local Witness export survives readback, rejects overwrite and tampering',async()=>{
  const f=fixture(); f.share(); list(f);
  const records=f.fam.localWitness();
  const dir=await mkdtemp(join(tmpdir(),'fam-witness-'));
  try {
    const file=join(dir,'receipt.json');
    const receipt=await persistFellowshipWitness(file,records);
    assert.equal(receipt.count,records.length);
    assert.equal((await stat(file)).mode&0o777,0o600);
    assert.equal(verifyFellowshipWitness(JSON.parse(await readFile(file,'utf8'))),true);
    await assert.rejects(persistFellowshipWitness(file,records),{code:'EEXIST'});
    records[0].outcome='tampered';
    assert.equal(verifyFellowshipWitness(records),false);
    await assert.rejects(persistFellowshipWitness(join(dir,'tampered.json'),records));
  } finally {await rm(dir,{recursive:true,force:true});}
});
