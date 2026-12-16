import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  extractRegisteredEndpoints,
  findEndpointViolations,
  isTaskDefinitionLine,
  normalizeEndpoint,
  normalizePath,
} from './verify-docs.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CORE_SPEC_PATH = path.join(
  ROOT,
  'docs/intent/done/INT-20261204-014556-core-contract-bridge-daemon/spec.md',
);

const EXPECTED_ENDPOINTS = [
  'GET /health',
  'GET /inspector.js',
  'POST /auth/bootstrap',
  'GET /pair',
  'POST /pair/code',
  'POST /changes',
  'GET /changes/pending',
  'POST /changes/claim',
  'POST /changes/applied',
  'POST /changes/release',
  'POST /changes/renew',
  'DELETE /changes/:id',
  'GET /changes',
  'GET /project-roots',
  'PUT /project-roots',
  'DELETE /project-roots',
  'POST /screenshots',
  'GET /screenshots/:id',
  'POST /previews',
  'GET /previews',
  'GET /previews/:id',
  'POST /previews/:id/decision',
  'POST /previews/clear',
  'GET /agents',
  'PUT /agents/config',
  'POST /runs',
  'GET /runs/:runId',
  'POST /runs/:runId/cancel',
];

describe('verify-docs 규칙 5 (endpoint-registry) METHOD /path', () => {
  it('normalizePath와 normalizeEndpoint는 쿼리스트링·끝 구두점·공백을 정규화한다', () => {
    assert.equal(normalizePath('/pair?code=<one-time>'), '/pair');
    assert.equal(normalizePath('/health.'), '/health');
    assert.equal(normalizePath('/changes,)'), '/changes');
    assert.equal(normalizePath('  /project-roots?origin=a  '), '/project-roots');

    assert.equal(normalizeEndpoint('GET', '/pair?code=abc'), 'GET /pair');
    assert.equal(normalizeEndpoint('POST', ' /changes. '), 'POST /changes');
    assert.equal(normalizeEndpoint('DELETE', '/changes/:id)'), 'DELETE /changes/:id');
  });

  it('extractRegisteredEndpoints는 실제 ① spec.md §6.4.4에서 28개 METHOD /path를 추출한다', () => {
    const lines = readFileSync(CORE_SPEC_PATH, 'utf8').split(/\r?\n/);
    const registered = extractRegisteredEndpoints(lines);

    assert.equal(registered.size, 28);
    for (const endpoint of EXPECTED_ENDPOINTS) {
      assert.equal(registered.has(endpoint), true, `${endpoint} 누락`);
    }
    assert.equal(registered.has('GET /pair'), true);
    assert.equal(registered.has('POST /screenshots'), true);
    assert.equal(registered.has('GET /screenshots/:id'), true);
    assert.equal(registered.has('WS /ws'), false);
  });

  it('extractRegisteredEndpoints는 섹션 부재·경계 종료·다중 공백·중복 선언을 처리한다', () => {
    const missing = extractRegisteredEndpoints(['# Spec', '| `GET /health` |']);
    assert.equal(missing.size, 0);

    const synthetic = extractRegisteredEndpoints([
      '### 6.4 HTTP',
      '| `DELETE /before` |',
      '#### 6.4.4 HTTP 엔드포인트',
      '| `GET   /health` | ok |',
      '| `GET /health` | dup |',
      '| `POST /screenshots` · `GET /screenshots/:id` | multi |',
      '| `WS /ws` | ws |',
      '#### 6.4.5 WS',
      '| `POST /after` | should stop |',
    ]);

    assert.deepEqual([...synthetic].sort(), [
      'GET /health',
      'GET /screenshots/:id',
      'POST /screenshots',
    ]);
  });

  it('findEndpointViolations는 동일 경로의 미등재 메서드를 1-based 줄 번호와 함께 검출한다', () => {
    const registered = new Set(EXPECTED_ENDPOINTS);
    const rel = 'docs/intent/done/INT-20261204-014557-example/spec.md';
    const invalidCases = [
      'DELETE /changes',
      'PUT /changes',
      'PATCH /project-roots',
      'GET /changes/claim',
      'POST /health',
      'POST /pair',
      'GET /changes/:id',
      'DELETE /screenshots/:id',
    ];
    const lines = ['# Sample', ...invalidCases.map((entry) => `- \`${entry}\` 호출`)];

    const violations = findEndpointViolations(lines, registered, rel);

    assert.deepEqual(
      violations,
      invalidCases.map((entry, idx) => ({
        rule: 'endpoint-registry',
        rel,
        line: idx + 2,
        detail: `'${entry}' 미등재(① §6.4.4)`,
      })),
    );
  });

  it('findEndpointViolations는 등재된 28개 조합·쿼리스트링·구두점·다중 엔드포인트·다중 공백·WS /ws를 통과시킨다', () => {
    const registered = new Set(EXPECTED_ENDPOINTS);
    const rel = 'docs/intent/done/INT-20261204-014558-example/spec.md';
    const lines = [
      ...EXPECTED_ENDPOINTS.map((entry) => `- ${entry}`),
      '- 쿼리스트링: GET /pair?code=abc, GET /changes?ids=1,2',
      '- 끝 구두점: GET /health. 그리고 (POST /changes),',
      '- 한 줄 다중: `POST /screenshots` · `GET /screenshots/:id`',
      '- 다중 공백: GET   /health',
      '- 비HTTP 제외: WS /ws',
    ];

    const violations = findEndpointViolations(lines, registered, rel);

    assert.deepEqual(violations, []);
  });
});

describe('verify-docs 규칙 3 (xref-exists) T-n 정의 라인', () => {
  it('isTaskDefinitionLine은 [ ]·[x]·[-] 표기만 T-n 정의로 인정한다', () => {
    for (const line of ['- [ ] T-01', '- [x] T-02', '- [-] T-07']) {
      assert.equal(isTaskDefinitionLine(line), true, line);
    }
    for (const line of ['- [-] D-01', '  [ ] T-03', '- [v] T-04']) {
      assert.equal(isTaskDefinitionLine(line), false, line);
    }
  });
});
