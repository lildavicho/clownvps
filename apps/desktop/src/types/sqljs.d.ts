declare module "sql.js" {
  export type SqlJsStatement = {
    bind: (params?: Array<string | number | null>) => void;
    step: () => boolean;
    getAsObject: () => Record<string, unknown>;
    free: () => void;
  };

  export type Database = {
    run: (sql: string, params?: Array<string | number | null>) => void;
    exec: (sql: string) => void;
    prepare: (sql: string) => SqlJsStatement;
    export: () => Uint8Array;
    close: () => void;
  };

  export type SqlJsInitConfig = {
    locateFile?: (file: string) => string;
  };

  export type SqlJsStatic = {
    Database: new (data?: Uint8Array) => Database;
  };

  const initSqlJs: (config?: SqlJsInitConfig) => Promise<SqlJsStatic>;
  export default initSqlJs;
}
