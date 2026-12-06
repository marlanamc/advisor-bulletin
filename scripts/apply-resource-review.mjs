#!/usr/bin/env node
// Apply an evidence-backed review plan. Defaults to dry run; compare every
// changed field with its recorded value inside one transaction before writing.
import fs from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import admin from 'firebase-admin';

const planArg = process.argv.find(a => a.startsWith('--plan='));
if (!planArg) throw new Error('Pass --plan=path/to/review.json');
const plan = JSON.parse(fs.readFileSync(planArg.slice(7), 'utf8'));
if (!Array.isArray(plan) || !plan.length) throw new Error('Empty review plan');
if (new Set(plan.map(p => p.id)).size !== plan.length) throw new Error('Duplicate IDs');
for (const p of plan) {
  if (!p.id || !p.title || !p.sources?.length || !Object.keys(p.patch || {}).length)
    throw new Error('Missing review evidence or patch');
  if (Object.keys(p.patch).some(k => !Object.hasOwn(p.before, k)))
    throw new Error(`Missing original value: ${p.title}`);
}
admin.initializeApp({
  credential: admin.credential.cert(JSON.parse(fs.readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS || 'service-account.json', 'utf8'))),
  projectId: 'ebhcs-bulletin-board',
});
const db = admin.firestore();
const confirm = process.argv.includes('--confirm');
await db.runTransaction(async tx => {
  const refs = plan.map(p => db.collection('bulletins').doc(p.id));
  const snapshots = await tx.getAll(...refs);
  for (let i = 0; i < plan.length; i++) {
    const p = plan[i], current = snapshots[i].data();
    if (!current || current.type !== 'resource' || current.titleEn !== p.title)
      throw new Error(`Resource identity changed: ${p.title}`);
    for (const [key, before] of Object.entries(p.before)) {
      if (!isDeepStrictEqual(current[key] ?? null, before))
        throw new Error(`Concurrent edit: ${p.title}.${key}; refresh the plan`);
    }
  }
  if (confirm) plan.forEach((p, i) => tx.update(refs[i], {
    ...p.patch, updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  }));
});
console.log(`${confirm ? 'Applied' : 'Validated dry run'}: ${plan.length} resource updates`);
if (confirm) {
  const snapshots = await db.getAll(...plan.map(p => db.collection('bulletins').doc(p.id)));
  plan.forEach((p, i) => {
    for (const [k, v] of Object.entries(p.patch))
      if (!isDeepStrictEqual(snapshots[i].get(k), v)) throw new Error(`Readback mismatch: ${p.title}.${k}`);
  });
  console.log('All changed fields verified by live readback.');
}
