export {};

declare global {
  interface Window {
    electronAPI?: {
      ping: () => Promise<string>;
      loadDbBytes: () => Promise<Uint8Array | null>;
      saveDbBytes: (bytes: Uint8Array) => Promise<boolean>;
      getDbPath: () => Promise<string>;
      setTenantId: (tenantId: string | null) => Promise<string>;
    };
  }
}
