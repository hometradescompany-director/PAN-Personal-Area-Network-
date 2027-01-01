# FAM — Fellowship Area Mesh, v0.1
Founder-approved name, 2027-01-01 (Australia/Brisbane).
Standing: executable local synthetic commissioning; not a production security boundary.
Family is a household expression of Fellowship, not a separate trust mechanism.

## Architecture gate
**Owns:** no new registry or vault. FAM is a relationship projection over canonical PAN identity, membership, consent, source references and current agreements. The local rehearsal holds only reference offers and acceptance state in memory. Production state must extend existing relationship/consent records, not duplicate them.
**Knows:** owner and receiving PAN, mesh-specific opaque reference, exact source revision, grant, intended purpose, current membership and authenticated principal from the trusted boundary.
**Emits:** local unsigned Witness observations for offer, acceptance, denial and projection; no canonical spine writes. Later production events must preserve canonical event ownership and must not reveal private material.
**Relationships:** PAN remains source custody; Atlas Genome views approved relationships, Diamond resolves current authority, Hermes carries bounded offers, Dryad projects only eligible reference records. Media Forge remains canonical for fictional game inheritance. No progression, identity rank, new permissions or global membership inferred.

## Semantics
- Membership is mutual opt-in and conveys no object permission. Owner authorizes a recipient, mesh, purpose, precisely selected source version and bounded expiry. Recipient must separately accept the named offer. Membership and grant must be active at offer, accept and projection (and again immediately before any future payload use). No wildcard, role inheritance, transitive access, bulk discovery or default publication.
- Different personal PANs may participate in a FAM; a tenant/federation relationship must be explicitly resolved by the trusted broker. Reference IDs are scoped opaque aliases, not paths, email addresses, provider IDs or secrets. No roster enumeration. A viewer gets only their own membership and their accepted, currently authorized references.
- Revocation, departure, source supersession or expiry removes future visibility. Observed invalidation is sticky in the local process; a regrant must carry a fresh ID. The authoritative broker must never reactivate revoked IDs or reuse them across membership epochs. Prior disclosed material cannot be recalled; no offline content export in this slice.
- FAM is not the original private palace, a family tree, or the shared Second World. A Genome membership edge is descriptive and never grants authority or changes any game axis. A person or agent can belong to several independent FAMs.
- Diamond must supply trusted time, authenticated actor, independently verified memberships, explicit owner consent, exact destination, current grant and approved revision. Existing Diamond consequence-tier approvals are not an object-sharing token. Current production bindings not recovered; the local adapter is a deliberately synthetic resolver, not a substitute for authentication or a real credential broker.
- Hermes stages a reference-only envelope using the existing Atlas envelope admission implementation; no network transport, provider commands, credential transfer or payload. Recipients accept separately. Dryad reuses the merged reference-only filter after per-item current authorization; the filter alone does not grant access. Outer projections omit source digest and private IDs. Saliency and private protocols out of scope.
- The replay and receipt chain is bounded, process-local and unsigned. Restart/replay durability, authenticated provenance, atomic revalidation at retrieval, persisted canonical Witness, tenancy enforcement, RLS if storage is needed, and independently reviewed real provider adapters are production gates. A grant ID must never be reused or reactivated after revocation. Local test clock is synthetic; production time is trusted, not caller-supplied.

## Repository placement
PAN: new `fam.mjs` companion contract exported through the existing `pan.mjs` interface; old vault and federation behaviors unchanged.
Atlas-Synthetic-Genome: descriptive FAM relationship projection contract and `fam-projection.mjs`; no copied private data, no second game-state register.
Atlas: integration decision, uses exact pinned Message Envelope v1 and Dryad projection in the local harness.
Diamond and Hermes: adapter seams only until verified runtime bindings exist. Skills Foundry remains canonical for authored Hermes skills; no installed skill edits.
Review actual heads and owner boundaries before applying; no deployment, remote writes, or Lovable credits.

Local receipt export: `persistFellowshipWitness` verifies the chain, writes a new private file and fsyncs it, then verifies readback. It is an explicit export, not durable runtime replay or the Atlas WitnessStore. Production Diamond and Hermes remain disabled until a trusted identity-to-PAN mapping, durable consent epochs and authenticated exact-byte admission can be independently commissioned.
