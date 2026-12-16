export type CliEnv = Readonly<Record<string, string | undefined>>;

export type CliStream = {
  write(chunk: string | Uint8Array): unknown;
};

export type DevServerHandle = {
  readonly port: number;
  readonly url: string;
  readonly closed: Promise<void>;
  close(): Promise<void>;
};
