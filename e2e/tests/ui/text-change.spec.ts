import assert from 'node:assert/strict';
import {
  isTextChangePendingChange,
  TOKEN_HEADER,
  type McpListPendingResult,
  type PendingResponse,
} from '@csspicker/shared';
import { expect, test } from '../../fixtures/stack';
import { waitForInspectorReady } from '../../support/inspector';
import {
  domClickButton,
  openSidePanel,
  panelText,
  pickFromSidePanel,
  sendPending,
  setTextValue,
} from '../../support/ui';

// INT-20261225-011038 Step 8 — 글자 내용 변경 요청 E2E.

const INPUT = 'textarea[aria-label="스타일 변경 요청"]';
const STATUS = '[data-style-request-preview-status="true"]';

test('따옴표 글자 미리보기·취소·확정·전송·MCP 수신 및 구버전 호환(acceptKinds 미지정) (AC-1·AC-13·AC-17·AC-18)', async ({
  stack,
}) => {
  const page = await openSidePanel(stack);
  const target = page.getByTestId('text-simple-btn');
  await pickFromSidePanel(stack, page, target);

  await setTextValue(page, INPUT, '"로그인"을 "시작하기"로 바꿔줘');
  await expect(target).toHaveText('시작하기');
  await expect(page.locator(STATUS)).toContainText('글자 미리보기 적용됨');
  await expect(page.locator(STATUS)).toContainText(
    '소스 글자인지 번역 파일인지 화면만으로는 알 수 없습니다',
  );

  // 취소 시 원래 글자 복원
  await domClickButton(page, '미리보기 취소');
  await expect(target).toHaveText('로그인');

  // 다시 적용 후 확정 → 큐에 `글자: "로그인" → "시작하기"` 표시 및 토글 없음
  await domClickButton(page, '미리보기 적용');
  await expect(target).toHaveText('시작하기');
  await domClickButton(page, '확정');
  const queue = page.locator('[aria-label="변경 대기열"]');
  await expect(queue).toContainText('글자: "로그인" → "시작하기"');

  // 전송 → 화면은 원래 글자로 돌아가고 데몬/MCP로 전달
  await sendPending(page);
  await expect.poll(() => panelText(page)).toContain('1건을 전송했습니다.');
  await expect(target).toHaveText('로그인');

  // 구버전 소비자(acceptKinds 없음) 조회 시 text_change 제외 + unsupported-change-kind 경고 (AC-18)
  const legacyRes = await fetch(`http://127.0.0.1:${stack.daemon.port}/changes/pending`, {
    headers: { [TOKEN_HEADER]: stack.daemon.token },
  });
  expect(legacyRes.status).toBe(200);
  const legacyBody = (await legacyRes.json()) as PendingResponse;
  expect(legacyBody.changes).toHaveLength(0);
  expect(legacyBody.warnings?.some((w) => w.code === 'unsupported-change-kind')).toBe(true);

  // 새 MCP 서버는 text_change 를 정상 수신한다
  const listed = await stack.mcp.callTool<McpListPendingResult>('list_pending_changes', {
    workspaceRoot: stack.workspaceRoot,
    claim: false,
  });
  expect(listed.changes).toHaveLength(1);
  const item = listed.changes[0];
  assert.ok(item !== undefined && isTextChangePendingChange(item));
  expect(item.textChange).toEqual({
    before: '로그인',
    after: '시작하기',
    origin: 'unknown',
  });

  // 재연결 재동기화 후에도 전송한 글자 항목이 패널 목록에 남는다 (AC-32)
  const resyncRes = await fetch(
    `http://127.0.0.1:${stack.daemon.port}/changes/pending?includeClaimed=true&acceptKinds=text_change`,
    { headers: { [TOKEN_HEADER]: stack.daemon.token } },
  );
  expect(resyncRes.status).toBe(200);
  const resyncBody = (await resyncRes.json()) as PendingResponse;
  expect(resyncBody.changes.some((change) => change.id === item.id)).toBe(true);
  await expect(queue).toContainText('글자: "로그인" → "시작하기"');

  expect(stack.consoleErrors).toEqual([]);
});

test('아이콘 버튼 SVG 노드 동일성 보존·입력란 거부·목록 데이터 출처·외부 재렌더 해제 (AC-8·AC-9·AC-14·AC-15)', async ({
  stack,
}) => {
  const page = await openSidePanel(stack);

  // 1. 아이콘 버튼: SVG 객체 동일성 유지 (AC-8)
  const iconBtn = page.getByTestId('text-icon-btn');
  await iconBtn.evaluate((el) => {
    const svg = el.querySelector('svg');
    (window as unknown as Record<string, unknown>)['__cpSvgRef'] = svg;
  });
  await pickFromSidePanel(stack, page, iconBtn);
  await setTextValue(page, INPUT, '"새 아이콘 버튼"으로 바꿔줘');
  await expect(iconBtn).toContainText('새 아이콘 버튼');
  const sameSvg = await iconBtn.evaluate(
    (el) => el.querySelector('svg') === (window as unknown as Record<string, unknown>)['__cpSvgRef'],
  );
  expect(sameSvg).toBe(true);
  await domClickButton(page, '미리보기 취소');

  // 2. 입력란(input) 거부 (AC-9)
  const inputEl = page.getByTestId('text-input');
  await pickFromSidePanel(stack, page, inputEl);
  await setTextValue(page, INPUT, '"바꾸기"로 바꿔줘');
  await expect(page.locator(STATUS)).toContainText('입력란의 글자는 바꿀 수 없습니다');
  await expect(inputEl).toHaveValue('입력값');

  // 3. 앱 외부 재렌더 시 미리보기 해제 (AC-14)
  const rerenderTarget = page.getByTestId('text-rerender-target');
  await pickFromSidePanel(stack, page, rerenderTarget);
  await setTextValue(page, INPUT, '"임시 미리보기"로 바꿔줘');
  await expect(rerenderTarget).toHaveText('임시 미리보기');
  await expect(page.locator(STATUS)).toContainText('글자 미리보기 적용됨');
  await page.getByTestId('text-rerender-trigger').click();
  await expect(rerenderTarget).toHaveText('갱신됨 1');
  await expect(page.locator(STATUS)).toContainText('화면이 다시 그려져 미리보기가 풀렸습니다');
  await expect(page.locator(STATUS)).not.toContainText('글자 미리보기 적용됨');
  await expect(page.locator('[data-style-request-preview-action="confirm"]')).toBeDisabled();

  // 3-b. React 가 미리보기와 같은 글자("같은 값")로 다시 쓸 때도 해제되며 재덮어쓰지 않는다 (AC-14 · FR-16)
  const sameValueTarget = page.getByTestId('text-same-value-target');
  await pickFromSidePanel(stack, page, sameValueTarget);
  await setTextValue(page, INPUT, '"같은 값"으로 바꿔줘');
  await expect(sameValueTarget).toHaveText('같은 값');
  await expect(page.locator(STATUS)).toContainText('글자 미리보기 적용됨');
  await page.getByTestId('text-same-value-trigger').click();
  await expect(sameValueTarget).toHaveText('같은 값');
  await expect(page.locator(STATUS)).toContainText('화면이 다시 그려져 미리보기가 풀렸습니다');
  await expect(page.locator(STATUS)).not.toContainText('글자 미리보기 적용됨');
  await expect(page.locator('[data-style-request-preview-action="confirm"]')).toBeDisabled();

  // 3-c. React 가 같은 글자("같은 글자 대상")로 요소를 다시 그릴 때(key 리마운트)도 해제된다 (AC-14 · FR-16)
  const sameRemountTarget = page.getByTestId('text-same-remount-target');
  await pickFromSidePanel(stack, page, sameRemountTarget);
  await setTextValue(page, INPUT, '"임시 문구"로 바꿔줘');
  await expect(sameRemountTarget).toHaveText('임시 문구');
  await expect(page.locator(STATUS)).toContainText('글자 미리보기 적용됨');
  await page.getByTestId('text-same-remount-trigger').click();
  await expect(sameRemountTarget).toHaveText('같은 글자 대상');
  await expect(page.locator(STATUS)).toContainText('화면이 다시 그려져 미리보기가 풀렸습니다');
  await expect(page.locator(STATUS)).not.toContainText('글자 미리보기 적용됨');
  await expect(page.locator('[data-style-request-preview-action="confirm"]')).toBeDisabled();

  // 4. React key 목록 항목 → list-data 출처 표시 및 전송 (AC-15)
  const listItem = page.getByTestId('text-list-item-1');
  await pickFromSidePanel(stack, page, listItem);
  await setTextValue(page, INPUT, '"수정된 첫째"로 바꿔줘');
  await expect(listItem).toHaveText('수정된 첫째');
  await expect(page.locator(STATUS)).toContainText('목록 데이터일 수 있습니다');
  await domClickButton(page, '확정');
  await sendPending(page);
  await expect.poll(() => panelText(page)).toContain('1건을 전송했습니다.');
  const listed = await stack.mcp.callTool<McpListPendingResult>('list_pending_changes', {
    workspaceRoot: stack.workspaceRoot,
    claim: false,
  });
  const textChangeItem = listed.changes.find(isTextChangePendingChange);
  assert.ok(textChangeItem !== undefined);
  expect(textChangeItem.textChange).toEqual({
    before: '첫째 항목',
    after: '수정된 첫째',
    origin: 'list-data',
  });

  expect(stack.consoleErrors).toEqual([]);
});

test('Chrome AI 모킹 시 따옴표 글자를 AI에 보내지 않고, 대비 경고는 색 변경 시에만 1회 나온다 (AC-33·AC-44)', async ({
  stack,
}) => {
  const page = await stack.context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });
  await page.addInitScript(() => {
    const prompts: string[] = [];
    (globalThis as Record<string, unknown>)['__cpAiPrompts'] = prompts;
    const createSession = () => ({
      prompt: async (input: string) => {
        prompts.push(input);
        return JSON.stringify({
          patches: [{ target: 'self', declarations: [{ property: 'opacity', value: '0.8' }] }],
        });
      },
      clone: async () => createSession(),
      destroy: () => undefined,
    });
    (globalThis as Record<string, unknown>)['LanguageModel'] = {
      availability: async () => 'available',
      create: async () => createSession(),
    };
  });

  await page.goto(stack.url);
  await waitForInspectorReady(page);
  const contrastBtn = page.getByTestId('text-contrast-btn');
  await pickFromSidePanel({ ...stack, page }, page, contrastBtn);
  await page.mouse.move(1, 1);

  // 1. 인정하지 못한 따옴표 문장은 Chrome AI 호출 0건 (AC-33)
  await setTextValue(page, INPUT, '“가, 나, 다” 느낌으로');
  await page.waitForTimeout(900);
  const promptsAfterBlocked = await page.evaluate(
    () => (globalThis as Record<string, unknown>)['__cpAiPrompts'] as string[],
  );
  expect(promptsAfterBlocked).toHaveLength(0);

  // 2. 글자만 바꾸면 대비 경고 0건 (AC-44)
  await setTextValue(page, INPUT, '"시작"으로 바꿔줘');
  await expect(contrastBtn).toHaveText('시작');
  await expect(page.locator('[data-contrast-warning]')).toHaveCount(0);

  // 3. 글자 + 노란색 동시 변경 → 대비 경고 1건, 확정·전송 정상 (AC-44)
  await setTextValue(page, INPUT, '"완료"로 바꿔줘, color: yellow');
  await expect(contrastBtn).toHaveText('완료');
  await expect(page.locator('[data-contrast-warning]')).toHaveCount(1);
  await domClickButton(page, '확정');
  await expect(page.locator('[data-contrast-warning]')).toHaveCount(1);
  await sendPending(page);
  await expect.poll(() => panelText(page)).toContain('2건을 전송했습니다.');
  expect(errors).toEqual([]);
});
