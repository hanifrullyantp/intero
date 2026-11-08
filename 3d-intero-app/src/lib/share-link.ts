// Tautan berbagi pendek: proyek disimpan di server, URL hanya berisi id.
// Hash `#s=view.<payload>` tetap dibaca agar tautan lama yang utuh masih bisa dibuka.
import { decompressFromEncodedURIComponent } from 'lz-string';
import type { EstimatorWizardLaunch } from './estimator-launch';
import { parseEstimatorWizard } from './estimator-launch';
import type { ProjectData } from '../types';
import { getActiveProject, getSession, setActiveProject } from './account';
import { saveCloudProject } from './cloud-projects';
import { validateProjectData } from './persistence';

const SHARE_PATH = /^\/s\/([A-Za-z0-9_-]{8,32})\/?$/;

export function shareIdFromPath(pathname: string): string | null {
  const m = pathname.match(SHARE_PATH);
  return m ? m[1] : null;
}

export function shareUrlForId(id: string): string {
  const origin = location.origin.replace(/\/$/, '');
  return `${origin}/s/${id}`;
}

export interface OpenShare { id: string; docId: string; cloudId: string | null; mode: 'view' | 'edit' }

let openShare: OpenShare | null = null;

export function setOpenShare(next: OpenShare | null) { openShare = next; }
export function getOpenShare(): OpenShare | null { return openShare; }

/** Hapus id tautan dari address bar setelah penerima menutup mode berbagi. */
export function forgetShareUrl() {
  openShare = null;
  history.replaceState(null, '', '/');
}

function slimProject(data: ProjectData): ProjectData {
  const copy = structuredClone(data);
  if (copy.settings?.production) copy.settings.production.logo = null;
  copy.customComponents = (copy.customComponents ?? []).map((c) => {
    const { thumbnail: _thumb, ...rest } = c;
    return rest;
  });
  return copy;
}

export async function createProjectShare(data: ProjectData, mode: 'view' | 'edit', docId: string | null = null): Promise<{ url: string; docId: string; cloudId: string | null }> {
  const project = slimProject(data);
  let cloudId = getActiveProject().cloudId;
  const session = getSession();
  if (session) {
    try {
      const saved = await saveCloudProject({ id: cloudId, name: project.projectName, project });
      cloudId = saved.id;
      setActiveProject({ cloudId });
    } catch { cloudId = null; }
  }
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (session) headers.set('Authorization', `Bearer ${session.token}`);
  let res: Response;
  try {
    res = await fetch('/api/instant3d/shares', {
      method: 'POST',
      headers,
      body: JSON.stringify({ project, name: project.projectName, app: '3d-intero', mode, docId, cloudId }),
    });
  } catch {
    throw new Error('Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.');
  }
  const body = (await res.json().catch(() => ({}))) as { id?: string; docId?: string; cloudId?: string | null; error?: string };
  if (!res.ok || !body.id) throw new Error(body.error || 'Gagal membuat tautan');
  return { url: shareUrlForId(body.id), docId: body.docId || body.id, cloudId: body.cloudId || null };
}

export async function updateProjectShare(id: string, data: ProjectData): Promise<void> {
  const project = slimProject(data);
  let res: Response;
  try {
    res = await fetch(`/api/instant3d/shares/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project }),
    });
  } catch {
    throw new Error('Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.');
  }
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(body.error === 'Not found' ? 'Tautan tidak ditemukan' : (body.error || 'Gagal menyimpan tautan'));
}

export async function fetchProjectShare(id: string): Promise<{ mode: 'view' | 'edit'; project: ProjectData; docId: string; cloudId: string | null }> {
  let res: Response;
  try {
    res = await fetch(`/api/instant3d/shares/${encodeURIComponent(id)}`);
  } catch {
    throw new Error('Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.');
  }
  const body = (await res.json().catch(() => ({}))) as { payload?: unknown; error?: string };
  if (!res.ok) throw new Error(body.error === 'Not found' ? 'Tautan tidak ditemukan' : (body.error || 'Tautan tidak dapat dibuka'));
  const envelope = body.payload as { project?: unknown; mode?: string } | undefined;
  const raw = envelope && typeof envelope === 'object' && 'project' in envelope ? envelope.project : envelope;
  if (!validateProjectData(raw)) throw new Error('Data proyek pada tautan tidak valid');
  const record = envelope && typeof envelope === 'object' ? envelope as { mode?: string; docId?: string; cloudId?: string | null } : {};
  const mode = record.mode === 'edit' ? 'edit' : 'view';
  const docId = typeof record.docId === 'string' && record.docId ? record.docId : id;
  const cloudId = typeof record.cloudId === 'string' && record.cloudId ? record.cloudId : null;
  return { mode, project: raw, docId, cloudId };
}

function payloadFromLegacyHash(hash: string): { mode: 'view' | 'edit'; data: unknown } | null {
  const raw = (hash.startsWith('#') ? hash.slice(1) : hash).trim();
  const m = raw.match(/^s=(view|edit)\.(.+)$/);
  if (!m) return null;
  const mode = m[1] as 'view' | 'edit';
  let json: string | null = decompressFromEncodedURIComponent(m[2]) || null;
  if (!json) {
    try { json = decompressFromEncodedURIComponent(decodeURIComponent(m[2])) || null; } catch { json = null; }
  }
  if (!json) throw new Error('Tautan berbagi terpotong atau rusak. Buat tautan baru — tautan sekarang pendek dan tidak lagi menaruh data di URL.');
  try { return { mode, data: JSON.parse(json) }; } catch { throw new Error('Tautan berbagi tidak valid'); }
}

/** Wizard estimasi Monefyi di hash `#s=edit.<lz>`. Null bila hash ini proyek biasa. */
export function wizardFromLegacyHash(hash: string): EstimatorWizardLaunch | null {
  const payload = payloadFromLegacyHash(hash);
  if (!payload) return null;
  const data = payload.data;
  if (!data || typeof data !== 'object' || (data as { kind?: string }).kind !== 'wizard') return null;
  return parseEstimatorWizard(data);
}

/** Tautan lama `#s=view.<lz>` / `#s=edit.<lz>`. Mengembalikan null jika hash bukan tautan berbagi. */
export function projectFromLegacyHash(hash: string): { mode: 'view' | 'edit'; project: ProjectData } | null {
  const payload = payloadFromLegacyHash(hash);
  if (!payload) return null;
  if (!validateProjectData(payload.data)) throw new Error('Data proyek pada tautan tidak valid');
  return { mode: payload.mode, project: payload.data };
}
