#!/usr/bin/env node
// Official source and full bilingual card are recorded in the review plan.
// Dry run by default. Create card and official logo atomically; never overwrite.
import fs from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import admin from 'firebase-admin';
import {translateResourceChipEs} from '../src/resource-chip-labels.js';
const plan=JSON.parse(fs.readFileSync('data/reviews/boston-311-2026-11.json','utf8'));
for(const chip of plan.card.services) if(translateResourceChipEs(chip)===chip) throw Error('Missing Spanish chip: '+chip);
const svg=fs.readFileSync(plan.logoPath,'utf8');
if(!svg.startsWith('<svg') || /<script|<foreignObject|href=/i.test(svg)) throw Error('Unexpected SVG content');
const dataUrl='data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64');
admin.initializeApp({credential:admin.credential.cert(JSON.parse(fs.readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS||'service-account.json','utf8'))),projectId:'ebhcs-bulletin-board'});
const db=admin.firestore(),confirm=process.argv.includes('--confirm');
const ref=db.collection('bulletins').doc(plan.id),logo=db.collection('resourceLogos').doc(plan.id);
let card;
await db.runTransaction(async tx=>{
 const resources=await tx.get(db.collection('bulletins').where('type','==','resource'));
 const [existing,existingLogo]=await tx.getAll(ref,logo);
 if(existing.exists || existingLogo.exists || resources.docs.some(d=>/311/.test(d.get('titleEn')||'') || d.get('url')===plan.card.url)) throw Error('Boston 311 or its target ID already exists; inspect before proceeding');
 const order=Math.max(0,...resources.docs.filter(d=>d.get('resourceCategory')==='general').map(d=>Number(d.get('resourceOrder'))||0))+1;
 card={...plan.card,resourceOrder:order};
 if(confirm){const now=admin.firestore.FieldValue.serverTimestamp();tx.create(ref,{...card,createdAt:now,datePosted:now,updatedAt:now});tx.create(logo,{dataUrl,sourceUrl:plan.sources[1],updatedAt:now});}
});
if(confirm){const [saved,savedLogo]=await db.getAll(ref,logo);for(const [k,v] of Object.entries(card))if(!isDeepStrictEqual(saved.get(k),v))throw Error('Readback mismatch: '+k);if(savedLogo.get('dataUrl')!==dataUrl)throw Error('Logo mismatch');}
console.log(confirm?'Published Boston 311 and official logo; every field and logo verified by live readback.':'Dry run passed: no duplicate, bilingual labels valid, official SVG valid.');
