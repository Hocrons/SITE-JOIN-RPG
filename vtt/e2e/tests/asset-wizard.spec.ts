import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { clickWorld, draft, enterEditor, openAs, resetScene, thumbHasContent, openTab } from './helpers';

test.beforeEach(async ({ page }) => resetScene(page));

const GLB = readFileSync(new URL('../../assets/reference/gaveteiro-antigo/model.glb', import.meta.url));

test('import wizard: GLB only → parts guessed, edited, test-opened, validated, stored and placed (VTT-043)', async ({ browser }) => {
  const gm = await openAs(browser, 'gm-1');
  await enterEditor(gm);
  await openTab(gm, 'Biblioteca');
  await gm.getByRole('button', { name: 'Assistente de importação (só o GLB)' }).click();
  const dlg = gm.getByRole('dialog', { name: 'Importar modelo 3D' });
  await dlg.getByLabel('Modelo (.glb)').setInputFiles({ name: 'Gaveteiro Teste.glb', mimeType: 'model/gltf-binary', buffer: GLB });

  await expect(dlg.getByLabel('Id (a-z, 0-9, hífen)')).toHaveValue('gaveteiro-teste');
  await expect(dlg.getByText('Tamanho: 0.9 × 1.2 ×')).toBeVisible();
  await expect(dlg.getByLabel('Door é uma peça')).toBeChecked();
  await expect(dlg.getByLabel('Drawer é uma peça')).toBeChecked();
  await expect(dlg.getByLabel('Body é uma peça')).not.toBeChecked();
  await expect(dlg.getByLabel('Movimento de Drawer')).toHaveValue('slide');
  await dlg.getByLabel('Distância de Drawer (m)').fill('0.25');
  await dlg.getByRole('button', { name: 'Testar abertura' }).click();
  await gm.waitForTimeout(600);
  await dlg.screenshot({ path: '.tmp/shots/wizard-open.png' });

  // Missing author: the server refuses with a field error.
  await dlg.getByRole('button', { name: 'Validar' }).click();
  await expect(dlg.getByRole('alert')).toContainText('license.author');
  await dlg.getByLabel('Autor').fill('Mestre de teste');
  await dlg.getByRole('button', { name: 'Validar' }).click();
  await expect(dlg.getByText('Validado, sem avisos.')).toBeVisible();
  await dlg.getByRole('button', { name: 'Enviar para a biblioteca' }).click();
  await expect(dlg).toBeHidden();

  const row = gm.locator('section.assets .prefab-list li', { hasText: 'Gaveteiro Teste' });
  expect(await thumbHasContent(row.locator('img.thumb'))).toBe(true); // captured from the wizard preview
  await row.getByRole('button', { name: 'Criar prefab' }).click();
  expect(await thumbHasContent(gm.locator('section.prefabs .prefab-list li', { hasText: 'Gaveteiro Teste' }).locator('img.thumb'))).toBe(true);
  await row.getByRole('button', { name: 'Colocar' }).click();
  const ids0 = new Set(Object.keys((await draft(gm)).entities));
  await clickWorld(gm, [-3.8, 0, 2.6]);
  const added = Object.values((await draft(gm)).entities).filter((e: any) => !ids0.has(e.id)) as any[];
  const root = added.find((e) => e.parentId === null);
  expect(root.visual).toMatchObject({ kind: 'asset', assetId: 'gaveteiro-teste', exclude: ['Door', 'Drawer'] });
  expect(added.find((e) => e.name === 'Gaveta').components.openable).toMatchObject({ motion: 'slide', openAmount: 0.25 });
  await expect(gm.locator('.log li.err')).toHaveCount(0);
});
