import { createHash, randomUUID } from 'node:crypto';

export const FAM = 'FellowshipAreaMesh/v1';
const ref = (x) => typeof x === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(x);
const digest = (x) => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const integer = (x) => Number.isSafeInteger(x) && x >= 0;
const exact = (o, keys) => o !== null && typeof o === 'object' && !Array.isArray(o) &&
  Object.keys(o).length === keys.length && keys.every((key) => Object.hasOwn(o, key));
const hash = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const purposes = new Set(['family', 'learning', 'project', 'community', 'agent-cooperation']);
const limit = 256;
const maxTTL = 300_000;

// This is a local reference rehearsal. The adapter is trusted, not a caller assertion.
// Every operation resolves fresh standing; never expose this API to a network.
export function createFellowshipMesh({ diamond, hermes, dryad, genome, clock }) {
  for (const fn of [diamond?.principal, diamond?.membership, diamond?.grant,
    diamond?.artifact, hermes?.parse, hermes?.admit, dryad?.project, genome?.project, clock]) {
    if (typeof fn !== 'function') throw new TypeError('required trusted adapter');
  }
  const offers = new Map();
  const receipts = [];
  const run = randomUUID();
  let lastTime = 0;
  let prior = null;

  function observe(operation, outcome, at, offerRef = null, actorRef = null, outputRefs = []) {
    const body = { schema: 'fam-local-witness/v1', run, sequence: receipts.length + 1,
      operation, outcome, at, offerRef, actorRef, outputRefs, prior, standing: 'unsigned-local-observation',
      grantsAuthority: false };
    const record = { ...body, digest: hash(body) };
    prior = record.digest;
    receipts.push(record);
    return record;
  }

  function currentTime() {
    const t = clock();
    if (!integer(t) || t < lastTime) throw new Error('invalid trusted clock');
    lastTime = t;
    return t;
  }
  function actor() {
    const x = diamond.principal();
    return ref(x) ? x : null;
  }
  function active(mesh, pan, now) {
    const m = diamond.membership(mesh, pan);
    return exact(m, ['mesh', 'pan', 'active', 'consented', 'expiresAt']) &&
      m.mesh === mesh && m.pan === pan && m.active === true && m.consented === true &&
      integer(m.expiresAt) && m.expiresAt > now;
  }

  function resolve(r, now) {
    const g = diamond.grant(r.grant);
    // All request fields are compared with an independently resolved grant; no scope expansion.
    if (!exact(g, ['id','mesh','owner','recipient','artifact','revision','purpose','expiresAt','issuedAt','status','ownerConsented','action','digest']) ||
      ![g.id,g.mesh,g.owner,g.recipient,g.artifact,g.revision].every(ref) ||
      g.id !== r.grant || g.mesh !== r.mesh || g.owner !== r.owner ||
      g.recipient !== r.recipient || g.artifact !== r.artifact || g.revision !== r.revision ||
      g.purpose !== r.purpose || !purposes.has(g.purpose) || g.owner === g.recipient ||
      g.status !== 'active' || g.ownerConsented !== true || g.action !== 'reference.read' ||
      !integer(g.issuedAt) || g.issuedAt > now || !integer(g.expiresAt) || g.expiresAt <= now ||
      g.expiresAt <= g.issuedAt || !active(g.mesh,g.owner,now) || !active(g.mesh,g.recipient,now)) return null;
    const a = diamond.artifact(g.owner,g.artifact,g.revision);
    if (!exact(a,['owner','id','revision','digest','state']) || a.owner !== g.owner ||
      a.id !== g.artifact || a.revision !== g.revision || a.state !== 'current' || !digest(a.digest) || a.digest !== g.digest) return null;
    return { g, a };
  }

  function deny(operation, now) {
    observe(operation,'refused',now);
    return { outcome: 'refused' };
  }
  const safe = (operation, fn) => {
    // Don't allow unbounded local receipt accumulation. Fail closed rather than evict evidence.
    if (receipts.length >= 4096) return { outcome: 'capacity' };
    let now;
    try { now = currentTime(); return fn(now); }
    catch { return deny(operation, now ?? lastTime); }
  };

  function stage(r) {
    return safe('offer', (now) => {
      if (!exact(r,['mesh','owner','recipient','artifact','revision','grant','purpose']) ||
        ![r.mesh,r.owner,r.recipient,r.artifact,r.revision,r.grant].every(ref) ||
        !purposes.has(r.purpose) || actor() !== r.owner || offers.size >= limit) return deny('offer',now);
      const resolved = resolve(r,now);
      if (!resolved) return deny('offer',now);
      // One offer per grant: a new consent requires a new grant, not a repeated invitation.
      if ([...offers.values()].some(o=>o.request.grant === r.grant)) return deny('offer',now);
      const id = 'offer-'+randomUUID();
      const envelope = JSON.stringify({contract:'atlas-message-envelope/v1',id,
        actorRef:r.owner,recipientRef:r.recipient,purpose:'message',priority:'normal',
        issuedAtMs:now,expiresAtMs:Math.min(now+maxTTL,resolved.g.expiresAt),contentRef:id});
      if (!hermes.parse(envelope,now).envelope) return deny('offer',now);
      offers.set(id,{id,request:{...r},envelope,accepted:false,declined:false,invalidated:false,
        digest:resolved.a.digest,issuedAt:resolved.g.issuedAt,grantExpiresAt:resolved.g.expiresAt});
      observe('offer','staged',now,id,r.owner);
      // The staged envelope has only scoped identities and an opaque content reference.
      return {outcome:'staged',offerRef:id};
    });
  }

  function stillValid(o,now) {
    if (o.invalidated) return false;
    const resolved = resolve(o.request,now);
    const valid = Boolean(resolved && resolved.a.digest === o.digest &&
      resolved.g.issuedAt === o.issuedAt && resolved.g.expiresAt === o.grantExpiresAt);
    if (!valid) o.invalidated = true;
    return valid;
  }

  function accept(id) {
    return safe('accept',(now)=>{
      const o = ref(id) ? offers.get(id) : null;
      if (!o || actor() !== o.request.recipient || o.declined || !stillValid(o,now)) return deny('accept',now);
      if (o.accepted) {
        observe('accept','duplicate',now,id,o.request.recipient);
        return {outcome:'duplicate'};
      }
      const result=hermes.admit(o.envelope,now,(raw,parsed)=>raw===o.envelope &&
        parsed.id===id && parsed.recipientRef===actor() && Boolean(stillValid(o,now)));
      if (result.outcome!=='eligible') return deny('accept',now);
      o.accepted=true;
      observe('accept','accepted-reference',now,id,o.request.recipient);
      return {outcome:'accepted-reference',offerRef:id};
    });
  }
  function decline(id) {
    return safe('decline',(now)=>{
      const o = ref(id) ? offers.get(id) : null;
      if (!o || actor() !== o.request.recipient) return deny('decline',now);
      o.declined=true;
      observe('decline','declined',now,id,o.request.recipient);
      return {outcome:'declined'};
    });
  }

  function project(mesh,purpose) {
    return safe('project',(now)=>{
      const viewer=actor();
      if (!ref(mesh) || !purposes.has(purpose) || !viewer) return deny('project',now);
      if (!active(mesh,viewer,now)) {
        for (const o of offers.values()) if (o.request.mesh===mesh && o.request.recipient===viewer) o.invalidated=true;
        return deny('project',now);
      }
      const eligible=[...offers.values()].filter(o=>o.accepted && !o.declined &&
        o.request.mesh===mesh && o.request.recipient===viewer && o.request.purpose===purpose && stillValid(o,now));
      // Only after independent consent is resolved; Dryad input uses local scoped aliases.
      const records=eligible.map(o=>({id:o.id,source:o.id,revision:o.request.revision,
        digest:o.digest,grant:o.request.grant,state:'current'}));
      const projected=dryad.project(records,eligible.map(o=>o.request.grant));
      if (!Array.isArray(projected) || projected.length!==records.length ||
        projected.some((r,i)=>JSON.stringify(r)!==JSON.stringify(records[i]))) return deny('project',now);
      const relationship=genome.project({viewer,mesh});
      const expected={relationship:'participates-in',subject:viewer,mesh,grantsAuthority:false};
      if (JSON.stringify(relationship)!==JSON.stringify(expected)) return deny('project',now);
      observe('project','projected',now,null,viewer,projected.map(r=>r.id));
      // Do not return the vault identifier, source digest, grant ID, or other memberships.
      return {outcome:'projected',schema:FAM,mesh,viewer,purpose,
        membership:{relationship:'member-of',grantsAuthority:false},
        references:projected.map(r=>({offerRef:r.id,standing:'consented-reference',grantsAuthority:false})),
        genome:relationship};
    });
  }

  // Privileged local test-side receipt export; no user/network endpoint.
  return Object.freeze({stage,accept,decline,project,localWitness:()=>structuredClone(receipts)});
}
