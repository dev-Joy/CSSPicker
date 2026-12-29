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

// 클래스마다 있는 JSON Schema 생성 연결: `inst._zod.processJSONSchema = (ctx, json, params) => processors.xProcessor(inst, ctx, json, params);`
// 읽는 곳은 위에서 스텁으로 바꾸는 JSON_SCHEMA_FILES뿐이다(다른 곳에서 쓰면 빌드가 실패한다).
const JSON_SCHEMA_HOOK =
  /^ {4}inst\._zod\.processJSONSchema = \(ctx, json, params\) => processors\.\w+\(inst, ctx, json, params\);\n/gm;
const JSON_SCHEMA_HOOK_NAME = 'processJSONSchema';

const SHARED_SCHEMA_DIR = '/packages/shared/src/schemas/';
// 새 스키마 객체를 돌려주기만 하는 zod 호출. 전역 레지스트리에 기록하는 meta·describe·register는 넣지 않는다.
const PURE_SCHEMA_CALLS = new Set(
  (
    'array boolean datetime default discriminatedUnion enum extend int json literal max min nonnegative ' +
    'nullable number object omit optional partialRecord pick pipe positive record refine regex strict ' +
    'string superRefine transform trim tuple union unknown uuid'
  ).split(' '),
);

/** 식이 `z` 또는 다른 `*Schema`에서 시작하는 PURE_SCHEMA_CALLS 호출로만 이뤄졌는지. 나중에 실행되는 함수 본문은 보지 않는다. */
const isPureSchemaExpression = (node) => {
  if (Array.isArray(node)) {
    return node.every(isPureSchemaExpression);
  }
  if (typeof node?.type !== 'string') {
    return true;
  }
  if (node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression') {
    return true;
  }
  if (
    /^(New|Assignment|Update|Await|Yield|Import|TaggedTemplate|Class)Expression$/.test(node.type) ||
    (node.type === 'UnaryExpression' && node.operator === 'delete')
  ) {
    return false;
  }
  if (node.type === 'CallExpression') {
    const { callee } = node;
    if (callee.type !== 'MemberExpression' || callee.computed) {
      return false;
    }
    let root = callee.object;
    while (root.type === 'CallExpression' || root.type === 'MemberExpression') {
      root = root.type === 'CallExpression' ? root.callee : root.object;
    }
    if (
      !PURE_SCHEMA_CALLS.has(callee.property.name) ||
      root.type !== 'Identifier' ||
      !(root.name === 'z' || root.name.endsWith('Schema'))
    ) {
      return false;
    }
  }
  return Object.values(node).every(isPureSchemaExpression);
};

/**
 * 최상위 스키마 선언의 초기값을 순수 IIFE로 감싼다. 지울지는 번들러가 참조를 따져 정하므로, 참조가 하나라도 있으면 남는다.
 * 순수하다고 확인하지 못한 선언은 감싸지 않고 skipped로 알린다(번들에 그대로 남는다).
 */
export const markPureSchemas = (code, program) => {
  const marked = [];
  const skipped = [];
  let output = code;
  const declarations = program.body
    .map((node) => (node.type === 'ExportNamedDeclaration' ? node.declaration : node))
    .filter((node) => node?.type === 'VariableDeclaration' && node.kind === 'const')
    .flatMap((node) => node.declarations)
    .filter(({ init }) => init?.type === 'CallExpression');
  for (const { id, init } of declarations.toReversed()) {
    if (!isPureSchemaExpression(init)) {
      skipped.push(id.name);
      continue;
    }
    marked.push(id.name);
    output = `${output.slice(0, init.start)}/* @__PURE__ */ (() => ${output.slice(init.start, init.end)})()${output.slice(init.end)}`;
  }
  return { code: output, marked, skipped };
};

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
  let pureSchemaCount = 0;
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
        const withoutHooks = stripped.replace(JSON_SCHEMA_HOOK, '');
        if (withoutHooks === stripped || withoutHooks.includes(JSON_SCHEMA_HOOK_NAME)) {
          this.error(`zod ${JSON_SCHEMA_HOOK_NAME} assignments do not match the expected form`);
        }
        removedFormats.push(...found.filter((name) => !KEPT_STRING_FORMATS.includes(name)));
        return { code: withoutHooks, map: null };
      }
      if (code.includes(JSON_SCHEMA_HOOK_NAME)) {
        this.error(`${id} uses ${JSON_SCHEMA_HOOK_NAME}, which is removed from the embed bundle`);
      }
      if (!normalizedId.includes('/node_modules/')) {
        sources.push({ id, code });
      }
      if (normalizedId.includes(SHARED_SCHEMA_DIR)) {
        const result = markPureSchemas(code, this.parse(code, { lang: 'ts' }));
        pureSchemaCount += result.marked.length;
        return { code: result.code, map: null };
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
      if (pureSchemaCount === 0) {
        this.error(`no shared schema found under ${SHARED_SCHEMA_DIR}`);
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
