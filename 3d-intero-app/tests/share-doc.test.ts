import { describe, expect, it } from 'vitest';
import { handleShareCreate, handleShareRead, handleShareUpdate, type ProjectRepo, type ShareRepo, type ShareRow } from '../src/lib/share-doc';

function world() {
  const rows = new Map<string, ShareRow>();
  const cloud = new Map<string, unknown>();
  let n = 0;
  const repo: ShareRepo = {
    async get(id) { return rows.get(id) ?? null; },
    async put(id, row) { rows.set(id, row); },
  };
  const projects: ProjectRepo = {
    async read(ownerId, id) { return cloud.get(`${ownerId}:${id}`) ?? null; },
    async save(ownerId, id, _name, project) { cloud.set(`${ownerId}:${id}`, project); },
  };
  const newId = () => { n += 1; return `id${String(n).padStart(10, '0')}`; };
  return { repo, projects, cloud, newId };
}

const project = (name: string) => ({ projectName: name, cabinets: [{ id: 'cab_base_0001' }], walls: [] });

describe('dokumen berbagi', () => {
  it('tautan lihat dan edit membaca simpanan yang sama', async () => {
    const box = world();
    const view = await handleShareCreate({ repo: box.repo, projects: box.projects, project: project('Dapur'), mode: 'view', docId: null, cloudId: null, ownerId: null, newId: box.newId });
    const edit = await handleShareCreate({ repo: box.repo, projects: box.projects, project: project('Dapur'), mode: 'edit', docId: String(view.body.docId), cloudId: null, ownerId: null, newId: box.newId });
    expect(edit.body.id).not.toBe(view.body.id);
    const saved = await handleShareUpdate({ repo: box.repo, projects: box.projects, id: String(edit.body.id), project: project('Dapur baru') });
    expect(saved.status).toBe(200);
    const seen = await handleShareRead(box.repo, box.projects, String(view.body.id));
    expect(seen.body.payload).toMatchObject({ mode: 'view', project: project('Dapur baru') });
    expect(JSON.stringify(seen.body)).not.toContain('owner');
  });

  it('mode lihat menolak simpan, dan cloud menimpa salinan tautan', async () => {
    const box = world();
    box.cloud.set('user_1:cloud_1', project('Awal'));
    const view = await handleShareCreate({
      repo: box.repo, projects: box.projects, project: project('Awal'), mode: 'view', docId: null, cloudId: 'cloud_1', ownerId: 'user_1', newId: box.newId,
    });
    const denied = await handleShareUpdate({ repo: box.repo, projects: box.projects, id: String(view.body.id), project: project('Diam-diam') });
    expect(denied.status).toBe(403);
    box.cloud.set('user_1:cloud_1', project('Dari akun'));
    const seen = await handleShareRead(box.repo, box.projects, String(view.body.id));
    expect(seen.body.payload).toMatchObject({ project: project('Dari akun'), cloudId: 'cloud_1' });
    const stranger = await handleShareCreate({
      repo: box.repo, projects: box.projects, project: project('Curian'), mode: 'edit', docId: String(view.body.docId), cloudId: 'cloud_2', ownerId: 'user_2', newId: box.newId,
    });
    expect(stranger.status).toBe(403);
  });
});
