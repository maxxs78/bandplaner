export const SERVER_BACKUP_FORMAT: string;
export const SERVER_BACKUP_FORMAT_VERSION: number;
export const DATA_DIRS: [string, string][];

export type ServerBackupManifest = {
  format: string;
  formatVersion: number;
  createdAt: string;
  migrations: string[];
  fileCount: number;
  appVersion?: string;
  createdBy?: string;
  reason?: string;
};

export function resolveDatabasePath(root: string, databaseUrl?: string): string;
export function snapshotDatabase(dbPath: string, targetPath: string): void;
export function readAppliedMigrations(dbPath: string): string[];
export function createServerBackupZip(options: {
  root: string;
  dbPath: string;
  outPath: string;
  tmpDir: string;
  meta?: Record<string, unknown>;
}): Promise<{ size: number; fileCount: number; manifest: ServerBackupManifest }>;
export function validateServerBackupZip(zipPath: string): Promise<ServerBackupManifest>;
export function extractServerBackupZip(zipPath: string, targetDir: string): Promise<void>;
export function replaceServerData(options: { root: string; dbPath: string; extractedDir: string }): Promise<void>;
