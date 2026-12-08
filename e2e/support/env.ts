/** 자식 프로세스 env 로 넘길 수 있도록 `process.env` 에서 문자열 값만 추린다. */
export const stringEnv = (): Record<string, string> =>
  Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    ),
  );
