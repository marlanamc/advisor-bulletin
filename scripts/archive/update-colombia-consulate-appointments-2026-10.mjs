#!/usr/bin/env node
/**
 * Corrects the Colombian consulate card after a student flagged it.
 *
 * The consulate switched to a new appointment system on 2026-09-11, so the
 * August copy ("take a walk-in number between 8am and 12pm", 7:30am opening)
 * is now wrong. Verified 2026-10-16 against:
 *   https://boston.consulado.gov.co/ayuda/agendamiento-de-citas
 *   https://boston.consulado.gov.co/ayuda/horarios-de-atencion
 *   - appointments open at 9am for the next business day only (Fri -> Mon)
 *   - free; each person books their own (facial verification)
 *   - most services need an appointment; exceptions (civil registry copies,
 *     consular card / voter registration, document pickup 9am-2pm) don't
 *   - walk-in numbers for those exceptions 9am-1pm or until full
 *
 * agendamientoboston.cancilleria.gov.co 403s to scripts — it's the link the
 * consulate's own page uses, so that's expected.
 *
 * Usage:
 *   node scripts/archive/update-colombia-consulate-appointments-2026-10.mjs           # dry run
 *   node scripts/archive/update-colombia-consulate-appointments-2026-10.mjs --confirm # write
 */

import { readFileSync, existsSync } from 'node:fs';

const PROJECT_ID = 'ebhcs-bulletin-board';
const COLLECTION = 'bulletins';
const TITLE = 'Consulate General of Colombia — Boston';

const PATCH = {
  description: 'Get help with Colombian documents like passports, national IDs (cédula), and other consular services. Most services require an appointment, including passports and cédulas. Appointments are free, and you must book your own because the system checks your face. Appointments open at 9am for the next business day only — on Friday, you book for Monday. You will not see dates farther ahead. Document pickup and a few other services do not need an appointment.',
  summaryEs: 'Ayuda con documentos colombianos como pasaportes, cédulas y otros trámites consulares. La mayoría de los trámites necesitan cita, incluidos pasaportes y cédulas. Las citas son gratis, y usted debe reservar la suya porque el sistema verifica su rostro. Las citas se abren a las 9am solo para el siguiente día hábil — el viernes, reserva para el lunes. No verá fechas más adelante. La entrega de documentos y algunos otros trámites no necesitan cita.',
  hours: 'Monday-Friday; appointments open online at 9am for the next business day only; walk-in numbers for services without an appointment 9am-1pm (or until full); document pickup 9am-2pm',
  hoursEs: 'Lunes-viernes; las citas se abren en línea a las 9am solo para el siguiente día hábil; turnos sin cita para trámites que no la necesitan de 9am-1pm (o hasta llenarse); entrega de documentos de 9am-2pm',
  actionLinks: [
    {
      labelEn: 'Book an appointment',
      labelEs: 'Reservar una cita',
      url: 'https://agendamientoboston.cancilleria.gov.co/',
      pdfUrl: '',
    },
    {
      labelEn: 'See which services need an appointment',
      labelEs: 'Ver qué trámites necesitan cita',
      url: 'https://boston.consulado.gov.co/ayuda/agendamiento-de-citas',
      pdfUrl: '',
    },
    {
      labelEn: 'Read the official booking instructions (Spanish)',
      labelEs: 'Leer las instrucciones oficiales para reservar',
      url: 'https://boston.consulado.gov.co/sites/default/files/Nuevo%20agendamiento%20de%20citas%20(1)%20(1).pdf',
      pdfUrl: '',
    },
  ],
  lastVerified: '2026-10',
};

function parseArgs(argv) {
  const args = { confirm: false, credentials: null };
  for (const arg of argv) {
    if (arg === '--confirm') args.confirm = true;
    else if (arg.startsWith('--credentials=')) args.credentials = arg.slice('--credentials='.length);
  }
  return args;
}

async function initAdmin(credentialsPath) {
  const admin = await import('firebase-admin');
  const path = credentialsPath || process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (!path || !existsSync(path)) {
    throw new Error('Set GOOGLE_APPLICATION_CREDENTIALS or pass --credentials=...');
  }
  if (!admin.default.apps.length) {
    const serviceAccount = JSON.parse(readFileSync(path, 'utf8'));
    admin.default.initializeApp({
      credential: admin.default.credential.cert(serviceAccount),
      projectId: PROJECT_ID,
    });
  }
  return admin.default;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const admin = await initAdmin(args.credentials);
  const db = admin.firestore();
  const FieldValue = admin.firestore.FieldValue;

  const snap = await db.collection(COLLECTION)
    .where('type', '==', 'resource')
    .where('titleEn', '==', TITLE)
    .get();
  if (snap.empty) throw new Error(`"${TITLE}" not found — was the title edited in the Advisor Portal?`);
  if (snap.size > 1) throw new Error(`"${TITLE}" matched ${snap.size} docs — resolve duplicates first.`);
  const docSnap = snap.docs[0];
  const current = docSnap.data();

  if (!args.confirm) {
    console.log(`[dry-run] ${TITLE} (${docSnap.id})`);
    for (const [key, value] of Object.entries(PATCH)) {
      console.log(`\n  ${key}:\n    was: ${JSON.stringify(current[key])}\n    now: ${JSON.stringify(value)}`);
    }
    console.log('\nRe-run with --confirm to write.');
    return;
  }

  await docSnap.ref.update({ ...PATCH, updatedAt: FieldValue.serverTimestamp() });
  console.log(`✓ Updated ${TITLE} (${docSnap.id})`);
}

main().catch((error) => {
  console.error('Failed:', error.message || error);
  process.exit(1);
});
