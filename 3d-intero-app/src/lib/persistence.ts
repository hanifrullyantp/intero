// 3D Intero — Persistensi lokal: IndexedDB (Dexie) + file .intero. Proyek akun ada di cloud-projects.
import Dexie, { type Table } from 'dexie';
import type { HistoryEntry } from '../projectdoc/history';
import { commandLogSchema } from '../projectdoc/history';
import { projectDocSchema, type ProjectDoc } from '../projectdoc/schema';
import type { EstimatorWizardLaunch } from './estimator-launch';
import { parseEstimatorWizard } from './estimator-launch';
import { APP_VERSION, DEFAULT_LED, DEFAULT_MATERIALS, DEFAULT_SETTINGS, FORMAT_VERSION } from './constants';
import { toProjectData } from '../projectdoc/adapter';
import type { ProjectDoc } from '../projectdoc/schema';
import type { CatalogItem, CustomComponent, Item, PriceItem, ProjectData, ProjectSettings, Wall } from '../types';
import { downloadBlob, downloadDataUrl, pickFile, sanitizeFilename } from './utils';

export interface DraftRecord { id: string; data: ProjectData; savedAt: number }
export interface LocalProjectRecord { id: string; name: string; data: ProjectData; savedAt: number }
export interface ProjectDocDraft { id: string; doc: ProjectDoc; past: HistoryEntry[]; future: HistoryEntry[]; savedAt: number }

class InteroDB extends Dexie {
  projects!: Table<DraftRecord, string>;
  myComponents!: Table<CustomComponent, string>;
  priceList!: Table<PriceItem, string>;
  catalog!: Table<CatalogItem, string>;
  localProjects!: Table<LocalProjectRecord, string>;
  projectDocs!: Table<ProjectDocDraft, string>;
  constructor() {
    super('intero_db');
    this.version(1).stores({ projects: 'id, savedAt', myComponents: 'id, category, createdAt' });
    this.version(2).stores({ projects: 'id, savedAt', myComponents: 'id, category, createdAt', priceList: 'id, group' });
    this.version(3).stores({ projects: 'id, savedAt', myComponents: 'id, category, createdAt', priceList: 'id, group', catalog: 'id, cat, supplier' });
    this.version(4).stores({ projects: 'id, savedAt', myComponents: 'id, category, createdAt', priceList: 'id, group', catalog: 'id, cat, supplier', localProjects: 'id, savedAt, name' });
    this.version(5).stores({ projects: 'id, savedAt', myComponents: 'id, category, createdAt', priceList: 'id, group', catalog: 'id, cat, supplier', localProjects: 'id, savedAt, name', projectDocs: 'id, savedAt' });
  }
}
export const db = new InteroDB();

export async function saveDraft(data: ProjectData): Promise<void> {
  try { await db.projects.put({ id: 'draft', data, savedAt: Date.now() }); } catch (e) { console.warn('Autosave gagal', e); }
}
export async function loadDraft(): Promise<DraftRecord | undefined> {
  try { return await db.projects.get('draft'); } catch { return undefined; }
}
export async function clearDraft() { try { await db.projects.delete('draft'); } catch { /* ignore */ } }

export async function saveProjectDocDraft(bundle: { doc: ProjectDoc; past: HistoryEntry[]; future: HistoryEntry[] }): Promise<void> {
  try { await db.projectDocs.put({ id: 'draft', ...bundle, savedAt: Date.now() }); } catch (e) { console.warn('Autosave ProjectDoc gagal', e); }
}
export async function loadProjectDocDraft(): Promise<ProjectDocDraft | undefined> {
  try {
    const row = await db.projectDocs.get('draft');
    if (!row) return undefined;
    const doc = projectDocSchema.safeParse(row.doc);
    if (!doc.success) return undefined;
    const log = commandLogSchema.safeParse({ past: row.past, future: row.future });
    return { id: row.id, doc: doc.data, past: log.success ? log.data.past : [], future: log.success ? log.data.future : [], savedAt: row.savedAt };
  } catch { return undefined; }
}

export async function listLocalProjects(): Promise<LocalProjectRecord[]> {
  try { return (await db.localProjects.orderBy('savedAt').reverse().toArray()); } catch { return []; }
}
export async function saveLocalProject(id: string | null, data: ProjectData): Promise<string> {
  const rowId = id || crypto.randomUUID();
  await db.localProjects.put({ id: rowId, name: data.projectName || 'Proyek', data, savedAt: Date.now() });
  return rowId;
}
export async function deleteLocalProject(id: string) { try { await db.localProjects.delete(id); } catch { /* ignore */ } }

export async function listMyComponents(): Promise<CustomComponent[]> {
  try { return await db.myComponents.toArray(); } catch { return []; }
}
export async function putMyComponent(c: CustomComponent) { try { await db.myComponents.put(c); } catch { /* ignore */ } }
export async function deleteMyComponent(id: string) { try { await db.myComponents.delete(id); } catch { /* ignore */ } }

// ─── File .intero ───
export function saveInteroFile(data: ProjectData, name?: string) {
  const json = JSON.stringify(data, null, 2);
  downloadBlob(`${sanitizeFilename(name ?? data.projectName)}.intero`, new Blob([json], { type: 'application/json' }));
}

export function normalizeProjectData(raw: unknown): ProjectData | null {
  if (!raw) return null;
  let input = raw;
  if (typeof input === 'string') {
    try { input = JSON.parse(input); } catch { return null; }
  }
  if (!input || typeof input !== 'object') return null;

  // Envelope unwrap if nested (e.g. { project: ... } or { payload: ... })
  const anyInput = input as Record<string, unknown>;
  if (anyInput.project && typeof anyInput.project === 'object') {
    input = anyInput.project;
  } else if (anyInput.payload && typeof anyInput.payload === 'object' && !Array.isArray(anyInput.payload)) {
    const payloadObj = anyInput.payload as Record<string, unknown>;
    input = payloadObj.project && typeof payloadObj.project === 'object' ? payloadObj.project : payloadObj;
  }

  // Detect ProjectDoc format
  const docCand = input as Record<string, unknown>;
  if (docCand.schemaVersion && docCand.meta && typeof docCand.meta === 'object' && docCand.room && Array.isArray(docCand.items)) {
    try {
      return toProjectData(docCand as unknown as ProjectDoc);
    } catch {
      // If full parse fails, continue to fallback extraction
    }
  }

  const rec = input as Record<string, unknown>;
  const rawCabinets = Array.isArray(rec.cabinets)
    ? rec.cabinets
    : Array.isArray(rec.items)
      ? rec.items
      : [];

  const rawWalls = Array.isArray(rec.walls)
    ? rec.walls
    : Array.isArray((rec.room as Record<string, unknown> | undefined)?.walls)
      ? (rec.room as Record<string, unknown>).walls as unknown[]
      : [];

  // Project name
  const metaObj = (rec.meta && typeof rec.meta === 'object') ? (rec.meta as Record<string, unknown>) : null;
  const projectName = String(rec.projectName || rec.name || metaObj?.nama || rec.title || 'Proyek').trim() || 'Proyek';

  // Merge settings
  const rawSettings = (rec.settings && typeof rec.settings === 'object') ? (rec.settings as Record<string, unknown>) : {};
  const settings: ProjectSettings = {
    ...DEFAULT_SETTINGS,
    ...rawSettings,
    countertop: { ...DEFAULT_SETTINGS.countertop, ...((rawSettings.countertop as object) || {}) },
    appearance: { ...DEFAULT_SETTINGS.appearance, ...((rawSettings.appearance as object) || {}) },
    production: { ...DEFAULT_SETTINGS.production, ...((rawSettings.production as object) || {}) },
  };

  const isCm = settings.unit === 'cm';

  const walls: Wall[] = rawWalls.map((w, idx) => {
    const wallObj = (w && typeof w === 'object') ? (w as Record<string, unknown>) : {};
    const startObj = (wallObj.start && typeof wallObj.start === 'object') ? (wallObj.start as Record<string, unknown>) : {};
    const endObj = (wallObj.end && typeof wallObj.end === 'object') ? (wallObj.end as Record<string, unknown>) : {};
    const mult = isCm ? 10 : 1;
    const startX = Number(startObj.x ?? wallObj.x1 ?? 0) * mult;
    const startZ = Number(startObj.z ?? wallObj.y1 ?? wallObj.z1 ?? 0) * mult;
    const endX = Number(endObj.x ?? wallObj.x2 ?? 0) * mult;
    const endZ = Number(endObj.z ?? wallObj.y2 ?? wallObj.z2 ?? 0) * mult;

    return {
      id: String(wallObj.id || `wall_${idx + 1}`),
      name: String(wallObj.name || wallObj.label || `Dinding ${idx + 1}`),
      start: { x: Number.isFinite(startX) ? startX : 0, z: Number.isFinite(startZ) ? startZ : 0 },
      end: { x: Number.isFinite(endX) ? endX : 0, z: Number.isFinite(endZ) ? endZ : 0 },
    };
  });

  const cabinets: Item[] = rawCabinets.map((c, idx) => {
    const itemObj = (c && typeof c === 'object') ? (c as Record<string, unknown>) : {};
    const dimsObj = (itemObj.dims && typeof itemObj.dims === 'object') ? (itemObj.dims as Record<string, unknown>) : {};
    const posObj = (itemObj.position && typeof itemObj.position === 'object') ? (itemObj.position as Record<string, unknown>) : {};
    const posCmObj = (itemObj.positionCm && typeof itemObj.positionCm === 'object') ? (itemObj.positionCm as Record<string, unknown>) : {};

    // Unit detection for dims: if width <= 250 and height <= 300, it was stored in cm
    let w = Number(dimsObj.w ?? itemObj.width ?? 600);
    let h = Number(dimsObj.h ?? itemObj.height ?? 850);
    let d = Number(dimsObj.d ?? itemObj.depth ?? 600);
    const looksLikeCm = isCm || (w > 0 && w <= 250 && h <= 300);
    if (looksLikeCm) {
      w *= 10;
      h *= 10;
      d *= 10;
    }
    w = Number.isFinite(w) && w > 0 ? w : 600;
    h = Number.isFinite(h) && h > 0 ? h : 850;
    d = Number.isFinite(d) && d > 0 ? d : 600;

    // Position
    let posX = Number(posObj.x ?? (posCmObj.x !== undefined ? Number(posCmObj.x) * 10 : undefined) ?? (itemObj.x !== undefined ? Number(itemObj.x) * (isCm ? 10 : 1) : 0));
    let posY = Number(posObj.y ?? (posCmObj.y !== undefined ? Number(posCmObj.y) * 10 : undefined) ?? (itemObj.elevation !== undefined ? Number(itemObj.elevation) * (isCm ? 10 : 1) : (itemObj.y !== undefined && itemObj.z !== undefined ? Number(itemObj.y) * (isCm ? 10 : 1) : 0)));
    let posZ = Number(posObj.z ?? (posCmObj.z !== undefined ? Number(posCmObj.z) * 10 : undefined) ?? (itemObj.z !== undefined ? Number(itemObj.z) * (isCm ? 10 : 1) : (itemObj.y !== undefined ? Number(itemObj.y) * (isCm ? 10 : 1) : 0)));

    posX = Number.isFinite(posX) ? posX : 0;
    posY = Number.isFinite(posY) ? posY : 0;
    posZ = Number.isFinite(posZ) ? posZ : 0;

    const rot = Number(itemObj.rotationY ?? itemObj.rotation ?? 0);

    return {
      id: String(itemObj.id || `cab_${idx + 1}`),
      name: String(itemObj.name || itemObj.label || 'Kabinet'),
      type: (itemObj.type || itemObj.subtype || itemObj.kind || 'base') as Item['type'],
      wallId: itemObj.wallId !== undefined ? (itemObj.wallId ? String(itemObj.wallId) : null) : null,
      orderIndex: Number.isFinite(Number(itemObj.orderIndex)) ? Number(itemObj.orderIndex) : idx,
      position: { x: posX, y: posY, z: posZ },
      rotationY: Number.isFinite(rot) ? rot : 0,
      dims: { w, h, d },
      materials: { ...DEFAULT_MATERIALS, ...((itemObj.materials as object) || {}) },
      config: (itemObj.config && typeof itemObj.config === 'object') ? (itemObj.config as Item['config']) : {},
      led: { ...DEFAULT_LED, ...((itemObj.led as object) || {}) },
      visible: itemObj.visible !== false,
      locked: Boolean(itemObj.locked),
      colorLabel: itemObj.colorLabel ? String(itemObj.colorLabel) : null,
      createdAt: String(itemObj.createdAt || new Date().toISOString()),
    };
  });

  return {
    formatVersion: String(rec.formatVersion || FORMAT_VERSION),
    appVersion: String(rec.appVersion || APP_VERSION),
    projectName,
    createdAt: String(rec.createdAt || metaObj?.createdAt || new Date().toISOString()),
    modifiedAt: String(rec.modifiedAt || rec.updatedAt || metaObj?.updatedAt || new Date().toISOString()),
    settings,
    walls,
    cabinets,
    dimensions: rec.dimensions ?? [],
    customComponents: Array.isArray(rec.customComponents) ? (rec.customComponents as ProjectData['customComponents']) : [],
  };
}

export function validateProjectData(raw: unknown): raw is ProjectData {
  if (!raw || typeof raw !== 'object') return false;
  const normalized = normalizeProjectData(raw);
  return Boolean(normalized && Array.isArray(normalized.cabinets) && Array.isArray(normalized.walls) && typeof normalized.projectName === 'string');
}

export async function openInteroFile(): Promise<ProjectData | null> {
  const opened = await openInteroDocument();
  if (!opened) return null;
  if (opened.kind === 'wizard') throw new Error('File ini berisi wizard estimasi. Buka lewat menu File di editor.');
  return opened.project;
}

export type OpenedInteroDocument =
  | { kind: 'project'; project: ProjectData }
  | { kind: 'wizard'; launch: EstimatorWizardLaunch };

export async function openInteroDocument(): Promise<OpenedInteroDocument | null> {
  const f = await pickFile('.intero,.json');
  if (!f || typeof f.data !== 'string') return null;
  try {
    const parsed = JSON.parse(f.data) as unknown;
    if (parsed && typeof parsed === 'object' && (parsed as { kind?: string }).kind === 'wizard') {
      return { kind: 'wizard', launch: parseEstimatorWizard(parsed) };
    }
    const normalized = normalizeProjectData(parsed);
    if (!normalized) throw new Error('Struktur file tidak valid');
    return { kind: 'project', project: normalized };
  } catch (e) {
    throw new Error(`File .intero tidak valid: ${(e as Error).message}`);
  }
}

// ─── Export ───
export function exportImage(dataUrl: string, projectName: string, ext: 'png' | 'jpg') {
  downloadDataUrl(`${sanitizeFilename(projectName)}.${ext}`, dataUrl);
}
export function exportObj(objText: string, projectName: string, suffix = '') {
  downloadBlob(`${sanitizeFilename(projectName)}${suffix}.obj`, new Blob([objText], { type: 'text/plain' }));
}
export function exportSketchUpFallback(objText: string, projectName: string) {
  const note = `# 3D Intero — Export untuk SketchUp\n# Format .skp bersifat proprietary dan tidak dapat ditulis langsung dari browser.\n# Impor file ini di SketchUp: File > Import > pilih tipe OBJ (SketchUp Pro 2018+).\n# Unit: meter. Sumbu Y = atas (aktifkan "Swap YZ" saat impor).\n`;
  downloadBlob(`${sanitizeFilename(projectName)}_sketchup.obj`, new Blob([note + objText], { type: 'text/plain' }));
}

// ─── Daftar harga produksi (lintas proyek, editable) ───
export async function loadPrices(): Promise<PriceItem[] | null> {
  try { const list = await db.priceList.toArray(); return list.length ? list : null; } catch { return null; }
}
export async function savePrices(list: PriceItem[]): Promise<void> {
  try { await db.transaction('rw', db.priceList, async () => { await db.priceList.clear(); await db.priceList.bulkPut(list); }); } catch (e) { console.warn('Simpan daftar harga gagal', e); }
}
export async function clearPrices(): Promise<void> { try { await db.priceList.clear(); } catch { /* ignore */ } }
