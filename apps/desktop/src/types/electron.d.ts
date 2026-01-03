export {};

declare global {
  interface Window {
    electronAPI?: {
      ping: () => Promise<string>;
      loadDbBytes: () => Promise<Uint8Array | null>;
      saveDbBytes: (bytes: Uint8Array) => Promise<boolean>;
      getDbPath: () => Promise<string>;
      getDbInfo: () => Promise<{ path: string; size: number }>;
      exportDbBytes: (bytes: Uint8Array) => Promise<string | null>;
      importDbBytes: () => Promise<Uint8Array | null>;
      setTenantId: (tenantId: string | null) => Promise<string>;
    };
  }
}
