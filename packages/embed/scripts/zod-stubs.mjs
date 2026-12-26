import { pathToFileURL } from 'node:url';

// inspector 번들 전용 zod 축소 플러그인. 데몬·MCP 번들은 원본 zod를 그대로 쓴다.
// 축소 때문에 검증이 조용히 약해지지 않도록, 전제가 어긋나면 모두 빌드 오류로 끝낸다.

// zod의 JSON Schema 생성 코드는 embed에서 쓰지 않는다. 호출되면 원인을 알리는 오류를 던지는 스텁으로 바꾼다.
const JSON_SCHEMA_FILES = ['core/to-json-schema.js', 'core/json-schema-processors.js'];
const STRING_FORMAT_FILE = 'classic/schemas.js';
// 영어 오류 문구. 화면 문구는 embed가 따로 정하고, 스키마가 직접 지정한 문구는 이 파일과 무관하게 유지된다.
const LOCALE_FILE = 'locales/en.js';
const TARGET_FILES = [...JSON_SCHEMA_FILES, STRING_FORMAT_FILE, LOCALE_FILE];

/** embed가 번들하는 스키마가 쓰는 z.string() 형식. 새 형식을 쓰면 여기에 추가한다(빠뜨리면 빌드가 실패한다). */
export const KEPT_STRING_FORMATS = ['uuid', 'datetime'];

// ZodString의 형식 메서드: `email(params) { return this.check(core._email(ZodEmail, params)); },`
const FORMAT_METHOD =
  /^ {4}(\w+)\(params\) \{\s*return this\.check\(core\._\w+\(Zod\w+, params\)\);\s*\},\n/gm;

const stubJsonSchema = async (id) => {
  // export 목록은 실제 모듈에서 읽어 zod 업그레이드 때 어긋나지 않게 한다.
  const exports = Object.entries(await import(pathToFileURL(id).href));
  const lines = exports.map(([name, value]) =>
    typeof value === 'function' ? `export { stub as ${name} };` : `export const ${name} = {};`,
  );
  return [
    "const stub = () => { throw new Error('[csspicker] zod JSON Schema is stubbed in the embed bundle'); };",
    ...lines,
  ].join('\n');
};

export const stubZod = () => {
  const matched = [];
  const removedFormats = [];
  const sources = [];
  return {
    name: 'csspicker:stub-zod',
    enforce: 'pre',
    async load(id) {
      const file = id.replaceAll('\\', '/').split('/zod/v4/')[1];
      if (JSON_SCHEMA_FILES.includes(file)) {
        matched.push(file);
        return stubJsonSchema(id);
      }
      if (file === LOCALE_FILE) {
        matched.push(file);
        return 'export default () => ({});';
      }
      return null;
    },
    transform(code, id) {
      const normalizedId = id.replaceAll('\\', '/');
      if (normalizedId.endsWith(`/zod/v4/${STRING_FORMAT_FILE}`)) {
        matched.push(STRING_FORMAT_FILE);
        const found = [];
        const stripped = code.replaceAll(/\r\n/g, '\n').replace(FORMAT_METHOD, (method, name) => {
          found.push(name);
          return KEPT_STRING_FORMATS.includes(name) ? method : '';
        });
        const missing = KEPT_STRING_FORMATS.filter((name) => !found.includes(name));
        if (missing.length > 0) {
          this.error(`zod string formats not found: ${missing.join(', ')}`);
        }
        removedFormats.push(...found.filter((name) => !KEPT_STRING_FORMATS.includes(name)));
        return { code: stripped, map: null };
      }
      if (!normalizedId.includes('/node_modules/')) {
        sources.push({ id, code });
      }
      return null;
    },
    buildEnd(error) {
      if (error) {
        return;
      }
      if (matched.toSorted().join() !== TARGET_FILES.toSorted().join()) {
        this.error(`zod stub targets must each match once: [${matched.join(', ')}]`);
      }
      const removedCall = new RegExp(`\\.\\s*(${removedFormats.join('|')})\\s*\\(`);
      for (const { id, code } of sources) {
        const name = removedCall.exec(code)?.[1];
        if (name) {
          this.error(
            `${id} uses .${name}(): add '${name}' to KEPT_STRING_FORMATS in zod-stubs.mjs`,
          );
        }
      }
    },
  };
};
