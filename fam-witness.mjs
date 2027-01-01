import {createHash} from 'node:crypto';
import {open, readFile} from 'node:fs/promises';

const hash = body => createHash('sha256').update(JSON.stringify(body)).digest('hex');
// This is a local unsigned observation export, not a canonical Witness store or replay journal.
// Caller must choose a private directory; existing files are never overwritten.
export function verifyFellowshipWitness(records) {
  if (!Array.isArray(records) || !records.length || records.length > 4096) return false;
  let prior=null, run=records[0]?.run;
  for (const [i,r] of records.entries()) {
    if (!r || typeof r !== 'object') return false;
    const {digest,...body}=r;
    if (body.schema !== 'fam-local-witness/v1' || body.run !== run ||
        typeof run !== 'string' || body.sequence !== i+1 || body.prior !== prior ||
        body.grantsAuthority !== false || body.standing !== 'unsigned-local-observation' ||
        digest !== hash(body)) return false;
    prior=digest;
  }
  return true;
}
export async function persistFellowshipWitness(file, records) {
  if (!verifyFellowshipWitness(records)) throw new Error('Invalid local Witness chain');
  const bytes=JSON.stringify(records,null,2)+'\n';
  const fd=await open(file,'wx',0o600);
  try { await fd.writeFile(bytes,'utf8'); await fd.sync(); }
  finally { await fd.close(); }
  const actual=await readFile(file,'utf8');
  if (actual!==bytes || !verifyFellowshipWitness(JSON.parse(actual))) throw new Error('Witness readback failed');
  return {standing:'unsigned-local-observation',count:records.length,sha256:createHash('sha256').update(actual).digest('hex')};
}
