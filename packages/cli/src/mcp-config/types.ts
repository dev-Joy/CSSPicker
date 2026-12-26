export type JsonValue =
  | null
  | boolean
  | number
  | string
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

export type EditResult =
  | { readonly ok: true; readonly changed: boolean; readonly source: string }
  | { readonly ok: false; readonly error: string };

export type TomlMcpServer = {
  readonly command: string;
  readonly args: readonly string[];
};
