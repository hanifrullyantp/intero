import { z } from 'zod';

export const HOUSE_SCENE_VERSION = 1 as const;

export const ROOM_FUNCTIONS = [
  'kamar_utama',
  'kamar_tidur',
  'kamar_mandi',
  'dapur',
  'ruang_tamu',
  'ruang_makan',
  'ruang_keluarga',
  'teras',
  'carport',
  'cuci',
  'gudang',
  'tangga',
  'koridor',
  'kerja',
] as const;

export type RoomFunction = (typeof ROOM_FUNCTIONS)[number];

export const pt2dSchema = z.object({
  x: z.number().finite(),
  z: z.number().finite(),
});
export type Pt2D = z.infer<typeof pt2dSchema>;

export const FLOOR_MATERIALS = [
  'keramik',
  'granit',
  'parket_kayu',
  'beton_ekspos',
  'batu_alam',
] as const;
export type ArchFloorMaterial = (typeof FLOOR_MATERIALS)[number];

export const WALL_MATERIALS = [
  'plester_cat',
  'bata_ekspos',
  'batu_alam',
  'beton_ekspos',
  'kayu_wpc',
] as const;
export type ArchWallMaterial = (typeof WALL_MATERIALS)[number];

export const OPENING_KINDS = [
  'pintu',
  'pintu_ganda',
  'pintu_geser',
  'jendela',
  'jendela_panjang',
  'kaca_mati',
  'bouvenlight',
] as const;
export type ArchOpeningKind = (typeof OPENING_KINDS)[number];

export const ARCH_FURNITURE_KINDS = [
  'sofa_3',
  'meja_tamu',
  'meja_makan_4',
  'meja_makan_6',
  'kasur_queen',
  'kasur_single',
  'lemari_pakaian',
  'meja_kerja',
  'kloset',
  'wastafel_km',
  'shower_screen',
  'kitchen_set_i',
  'kitchen_set_l',
  'kulkas_2p',
  'mobil_mpv',
  'pohon_tropis',
  'tanaman_pot',
] as const;
export type ArchFurnitureKind = (typeof ARCH_FURNITURE_KINDS)[number];

export const archLevelSchema = z.object({
  index: z.number().int().min(0).max(5),
  name: z.string().min(1),
  elevationM: z.number().min(0),
  heightM: z.number().min(2.2).max(6),
  slabThicknessM: z.number().min(0.08).max(0.4).default(0.14),
  footprint: z.array(pt2dSchema).min(3),
});
export type ArchLevel = z.infer<typeof archLevelSchema>;

export const archRoomSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  fungsi: z.enum(ROOM_FUNCTIONS),
  level: z.number().int().min(0).max(5),
  polygon: z.array(pt2dSchema).min(3),
  wet: z.boolean(),
  zone: z.enum(['depan', 'tengah', 'belakang']).optional(),
  floorMaterial: z.enum(FLOOR_MATERIALS).default('keramik'),
  wallColor: z.string().default('#F5F2EB'),
  locked: z.boolean().optional(),
});
export type ArchRoom = z.infer<typeof archRoomSchema>;

export const archWallSchema = z.object({
  id: z.string().min(1),
  level: z.number().int().min(0).max(5),
  start: pt2dSchema,
  end: pt2dSchema,
  thicknessM: z.number().min(0.06).max(0.5).default(0.15),
  heightM: z.number().min(0.8).max(6),
  interior: z.boolean(),
  color: z.string().default('#F4F1EA'),
  material: z.enum(WALL_MATERIALS).default('plester_cat'),
  custom: z.boolean().optional(),
});
export type ArchWall = z.infer<typeof archWallSchema>;

export const archOpeningSchema = z.object({
  id: z.string().min(1),
  level: z.number().int().min(0).max(5),
  wallId: z.string().min(1),
  kind: z.enum(OPENING_KINDS),
  t: z.number().min(0.02).max(0.98),
  widthM: z.number().min(0.35).max(4.5),
  heightM: z.number().min(0.35).max(3.5),
  sillM: z.number().min(0).max(2.6),
  swing: z.enum(['left', 'right', 'sliding', 'fixed']).default('left'),
  frameColor: z.string().default('#3A2E26'),
  roomIds: z.array(z.string()).optional(),
});
export type ArchOpening = z.infer<typeof archOpeningSchema>;

export const archStairSchema = z.object({
  id: z.string().min(1),
  fromLevel: z.number().int().min(0).max(4),
  toLevel: z.number().int().min(1).max(5),
  shape: z.enum(['lurus', 'L', 'U']).default('lurus'),
  xM: z.number().finite(),
  zM: z.number().finite(),
  widthM: z.number().min(0.8).max(2.2).default(1.0),
  lengthM: z.number().min(2.0).max(6.0).default(3.2),
  rotationDeg: z.number().finite().default(0),
});
export type ArchStair = z.infer<typeof archStairSchema>;

export const archColumnSchema = z.object({
  id: z.string().min(1),
  level: z.number().int().min(0).max(5),
  xM: z.number().finite(),
  zM: z.number().finite(),
  widthM: z.number().min(0.12).max(0.8).default(0.25),
  depthM: z.number().min(0.12).max(0.8).default(0.25),
  heightM: z.number().min(1.5).max(6).default(3.2),
  style: z.enum(['struktural', 'dekoratif']).default('struktural'),
});
export type ArchColumn = z.infer<typeof archColumnSchema>;

export const archRoofSchema = z.object({
  type: z.enum(['pelana', 'perisai', 'limasan', 'datar']).default('pelana'),
  pitchDeg: z.number().min(0).max(55).default(28),
  overhangM: z.number().min(0).max(2).default(0.6),
  material: z.enum(['genteng_beton', 'genteng_keramik', 'metal_pasir', 'dak_beton']).default('genteng_beton'),
  color: z.string().default('#5A463C'),
});
export type ArchRoof = z.infer<typeof archRoofSchema>;

export const archFacadeSchema = z.object({
  style: z.enum(['minimalis', 'tropis', 'skandinavia', 'klasik_modern', 'industrial']).default('minimalis'),
  cantilever: z.number().min(0).max(2).default(0),
  splitLevel: z.boolean().default(false),
  roofType: z.enum(['pelana', 'perisai', 'limasan', 'datar']).default('pelana'),
  roofPitch: z.number().min(0).max(55).default(28),
  overhang: z.number().min(0).max(2).default(0.6),
  canopy: z.boolean().default(true),
  windows: z.enum(['standar', 'panjang', 'kaca_mati']).default('standar'),
  louvre: z.boolean().default(false),
  columns: z.number().int().min(0).max(8).default(2),
  secondarySkin: z.boolean().default(false),
  balcony: z.boolean().default(false),
  carport: z.enum(['tidak', 'terbuka', 'tertutup']).default('terbuka'),
  fence: z.boolean().default(false),
  accentWall: z.boolean().default(true),
  planter: z.boolean().default(true),
  frontStairs: z.boolean().default(true),
  palette: z.string().default('putih-kayu'),
});
export type ArchFacade = z.infer<typeof archFacadeSchema>;

export const archFurnitureSchema = z.object({
  id: z.string().min(1),
  level: z.number().int().min(0).max(5),
  roomId: z.string().nullable(),
  kind: z.enum(ARCH_FURNITURE_KINDS),
  label: z.string().min(1),
  xM: z.number().finite(),
  yM: z.number().finite().default(0),
  zM: z.number().finite(),
  wM: z.number().positive(),
  hM: z.number().positive(),
  dM: z.number().positive(),
  rotationDeg: z.number().finite().default(0),
  color: z.string().default('#C9A97A'),
});
export type ArchFurniture = z.infer<typeof archFurnitureSchema>;

export const rabSnapshotSchema = z.object({
  totalRp: z.number().nonnegative(),
  rapRp: z.number().nonnegative(),
  directRp: z.number().nonnegative(),
  perM2Rp: z.number().nonnegative(),
  marginRp: z.number(),
  baselineTotalRp: z.number().nonnegative().optional(),
  packages: z.record(z.string(), z.number()),
  keyVolumes: z.object({
    wallM2: z.number().nonnegative(),
    floorM2: z.number().nonnegative(),
    roofM2: z.number().nonnegative(),
    doors: z.number().int().nonnegative(),
    windows: z.number().int().nonnegative(),
  }),
  warnings: z.array(z.string()),
  computedAt: z.string(),
});
export type RabSnapshot = z.infer<typeof rabSnapshotSchema>;

export const houseSceneV1Schema = z.object({
  app: z.literal('froyek-3d'),
  kind: z.literal('house_scene'),
  version: z.literal(HOUSE_SCENE_VERSION),
  meta: z.object({
    projectId: z.string().min(1),
    rabProjectId: z.string().optional(),
    plannerProjectId: z.string().optional(),
    estimationId: z.string().optional(),
    projectName: z.string().min(1),
    clientName: z.string().optional(),
    location: z.string().default('Yogyakarta'),
    createdAt: z.string(),
    updatedAt: z.string(),
    revision: z.number().int().min(1).default(1),
    budgetTargetRp: z.number().nonnegative().optional(),
  }),
  site: z.object({
    landWidthM: z.number().min(3).max(80).default(8),
    landDepthM: z.number().min(4).max(100).default(15),
    roadDirection: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).default(0),
    setbackFrontM: z.number().min(0).max(20).default(3),
    kdbLimit: z.number().min(0.1).max(1).default(0.6),
  }),
  levels: z.array(archLevelSchema).min(1),
  rooms: z.array(archRoomSchema),
  archWalls: z.array(archWallSchema),
  openings: z.array(archOpeningSchema),
  stairs: z.array(archStairSchema),
  columns: z.array(archColumnSchema),
  roof: archRoofSchema,
  facade: archFacadeSchema,
  furniture: z.array(archFurnitureSchema),
  spec: z.object({
    finishing: z.enum(['standar', 'menengah', 'premium']).default('menengah'),
    foundation: z.enum(['batu_kali', 'footplat', 'cerucuk']).default('batu_kali'),
    soil: z.enum(['baik', 'sedang', 'buruk']).default('sedang'),
    specGroups: z.record(z.string(), z.string()).optional(),
  }),
  rabSnapshot: rabSnapshotSchema.optional(),
  interiorData: z.unknown().optional(),
});
export type HouseSceneV1 = z.infer<typeof houseSceneV1Schema>;

export const froyekBridgeMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('FROYEK_3D_READY'),
    sessionNonce: z.string().optional(),
    supportsArchitecture: z.literal(true),
  }),
  z.object({
    type: z.literal('FROYEK_3D_INIT'),
    sessionNonce: z.string().min(1),
    readOnly: z.boolean().default(false),
    scene: houseSceneV1Schema,
  }),
  z.object({
    type: z.literal('FROYEK_3D_SCENE_PATCH'),
    sessionNonce: z.string().min(1),
    revision: z.number().int().min(1),
    scene: houseSceneV1Schema,
  }),
  z.object({
    type: z.literal('FROYEK_3D_RAB_SNAPSHOT'),
    sessionNonce: z.string().min(1),
    revision: z.number().int().min(1),
    rabSnapshot: rabSnapshotSchema,
  }),
  z.object({
    type: z.literal('FROYEK_3D_SAVE'),
    sessionNonce: z.string().min(1),
    target: z.enum(['rab_project', 'estimator_quotation', 'both']),
    scene: houseSceneV1Schema,
  }),
]);
export type FroyekBridgeMessage = z.infer<typeof froyekBridgeMessageSchema>;

export function parseHouseSceneV1(input: unknown): HouseSceneV1 | null {
  const parsed = houseSceneV1Schema.safeParse(input);
  return parsed.success ? parsed.data : null;
}

