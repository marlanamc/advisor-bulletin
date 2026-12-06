const { test, expect } = require('@playwright/test');
// Production CSP deliberately excludes local emulators.
test.use({ bypassCSP: true });

test('manual draft save, reload, validation and same-ID publication', async ({ page, request }) => {
  const email = 'drafttester@ebhcs.org';
  const password = 'draft-testing-only';
  const authBase = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
  let account = await (await request.post(`${authBase}/accounts:signUp?key=test`, { data: { email, password, returnSecureToken: true } })).json();
  if (!account.localId) account = await (await request.post(`${authBase}/accounts:signInWithPassword?key=test`, { data: { email, password, returnSecureToken: true } })).json();
  await request.post(`${authBase}/accounts:update?key=test`, { headers: { Authorization: 'Bearer owner' }, data: { localId: account.localId, emailVerified: true } });
  await request.patch('http://127.0.0.1:8080/v1/projects/ebhcs-bulletin-board/databases/(default)/documents/advisors/drafttester', {
    headers: { Authorization: 'Bearer owner' }, data: { fields: { displayName: { stringValue: 'Draft Tester' }, email: { stringValue: email } } },
  });
  await page.goto('/admin.html');
  await page.evaluate(async ({ email, password }) => {
    const { auth } = await import('/src/firebase.js');
    const { signInWithEmailAndPassword } = await import('/node_modules/.vite/deps/firebase_auth.js');
    await signInWithEmailAndPassword(auth, email, password);
  }, { email, password });
  await expect(page.locator('#apNavCreate')).toBeVisible();
  await page.locator('#apNavCreate').click();
  await page.locator('#cxTitle').fill('');
  await page.locator('#saveDraftBtn').click();
  await page.waitForFunction(() => window.adminPanel.draftId && !window.adminPanel.isSubmitting);
  const id = await page.evaluate(() => window.adminPanel.draftId);
  await page.locator('#cxTitle').fill('Unfinished private post');
  // Input does not save: the saved list remains untitled until the explicit click.
  expect(await page.evaluate(id => window.adminPanel.drafts.find(d => d.id === id).title, id)).toBe('');
  await page.locator('#saveDraftBtn').click();
  await page.waitForFunction(() => !window.adminPanel.isSubmitting);
  expect(await page.evaluate(() => window.adminPanel.draftId)).toBe(id);
  // Imported drafts can contain a separate source PDF beside their flyer images.
  // A missing PDF input used to abort restoration after populating the form,
  // leaving draftId unset and publishing a duplicate document.
  const seeded = await request.patch(`http://127.0.0.1:8080/v1/projects/ebhcs-bulletin-board/databases/(default)/documents/bulletins/${id}?updateMask.fieldPaths=draftData.files`, {
    headers: { Authorization: 'Bearer owner' }, data: { fields: { draftData: { mapValue: { fields: {
      files: { arrayValue: { values: [{ mapValue: { fields: {
        name: { stringValue: 'pdf' }, filename: { stringValue: 'source.pdf' },
        type: { stringValue: 'application/pdf' },
        data: { stringValue: 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\n%%EOF').toString('base64') },
      } } }] } },
    } } } } },
  });
  expect(seeded.ok()).toBe(true);
  await page.reload();
  await page.locator('#apNavDrafts').click();
  await expect(page.locator('#myDraftsList')).toContainText('Unfinished private post');
  await page.locator(`[data-draft-id="${id}"][data-action="edit"]`).click();
  await expect(page.locator('#cxTitle')).toHaveValue('Unfinished private post');
  await expect.poll(() => page.evaluate(() => window.adminPanel.draftId)).toBe(id);
  expect(await page.locator('input[type=file][name=pdf]').evaluate(el => el.files[0]?.name)).toBe('source.pdf');
  await page.locator('#cxSubmitBtn').click();
  await page.waitForFunction(() => !window.adminPanel.isSubmitting);
  expect(await page.evaluate(() => window.adminPanel.draftId)).toBe(id);
  await page.evaluate(() => {
    const category = document.querySelector('[data-cat="announcement"]');
    if (category) category.click();
  });
  await page.locator('#cxDescEditor').fill('A saved announcement.');
  await page.locator('#cxSubmitBtn').click();
  await page.waitForFunction(id => window.adminPanel.bulletins.some(b => b.id === id && b.isActive), id);
  expect(await page.evaluate(id => window.adminPanel.drafts.some(d => d.id === id), id)).toBe(false);
  expect(await page.evaluate(id => window.adminPanel.bulletins.find(b => b.id === id).draftData, id)).toBeUndefined();
  await page.waitForFunction(() => !window.adminPanel.isSubmitting);
  await page.evaluate(id => window.adminPanel.editBulletin(id), id);
  await page.locator('#apNavCreate').click();
  await expect(page.locator('#saveDraftBtn')).toBeHidden();
  await page.evaluate(() => window.adminPanel.resetForm({ stayOnCreate: true }));
  await page.locator('#apNavCreate').click();
  await expect(page.locator('#saveDraftBtn')).toBeVisible();
  await page.locator('#saveDraftBtn').click();
  await page.waitForFunction(() => window.adminPanel.draftId && !window.adminPanel.isSubmitting);
  const otherId = await page.evaluate(() => window.adminPanel.draftId);
  expect(otherId).not.toBe(id);
  await page.locator('#apNavDrafts').click();
  // A future/unsupported attachment must not leave a publishable partial form.
  await request.patch(`http://127.0.0.1:8080/v1/projects/ebhcs-bulletin-board/databases/(default)/documents/bulletins/${otherId}?updateMask.fieldPaths=draftData.files`, {
    headers: { Authorization: 'Bearer owner' }, data: { fields: { draftData: { mapValue: { fields: {
      files: { arrayValue: { values: [{ mapValue: { fields: {
        name: { stringValue: 'unsupportedAttachment' }, filename: { stringValue: 'source.pdf' },
        type: { stringValue: 'application/pdf' }, data: { stringValue: 'data:application/pdf;base64,JVBERg==' },
      } } }] } },
    } } } } },
  });
  await page.locator(`[data-draft-id="${otherId}"][data-action="edit"]`).click();
  await page.waitForFunction(() => !window.adminPanel.isSubmitting);
  expect(await page.evaluate(() => window.adminPanel.draftId)).toBeNull();
  await expect(page.locator('#cxTitle')).toHaveValue('');
  expect(await page.evaluate(id => window.adminPanel.drafts.some(d => d.id === id), otherId)).toBe(true);
  await page.locator('#apNavDrafts').click();
  page.once('dialog', dialog => dialog.accept());
  await page.locator(`[data-draft-id="${otherId}"][data-action="delete"]`).click();
  await expect(page.locator(`[data-draft-id="${otherId}"]`)).toHaveCount(0);
  expect(await page.evaluate(id => window.adminPanel.bulletins.some(b => b.id === id && b.isActive), id)).toBe(true);
});
