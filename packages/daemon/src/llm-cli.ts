import { createInterface } from 'node:readline';
import type { ReadStream, WriteStream } from 'node:tty';
import { LLM_PROVIDER_IDS, type LlmProviderId } from '@csspicker/shared';
import { nodeFsDeps, type FsDeps } from './fs-deps.js';
import { createLogger } from './logger.js';
import {
  createLlmConfigStore,
  isValidApiKey,
  type LlmConfigStore,
} from './style-preview/llm-config-store.js';
import { LLM_PROVIDER_ADAPTERS } from './style-preview/provider.js';

// INT-20261224-123630 FR-5·FR-6 — `csspicker-daemon llm set|use|status|clear`.
// 키는 대화형 터미널에서만 받고, 인자·환경변수로 받지 않으며 어떤 출력에도 남기지 않는다.
export type RunLlmCliOptions = {
  readonly args: readonly string[];
  readonly homeDir: string;
  readonly stdinIsTTY: boolean;
  readonly stdoutIsTTY: boolean;
  readonly write: (text: string) => void;
  readonly writeErr: (text: string) => void;
  /** null 은 입력 중단(Ctrl+C·입력 종료). */
  readonly prompt: (question: string) => Promise<string | null>;
  readonly promptHidden: (question: string) => Promise<string | null>;
  readonly fs?: FsDeps;
};

const PROVIDER_CHOICES = LLM_PROVIDER_IDS.join('|');

const USAGE = `사용법:
  csspicker-daemon llm set [${PROVIDER_CHOICES}]     API 키 등록(터미널 입력)
  csspicker-daemon llm use <${PROVIDER_CHOICES}>     사용할 회사 변경
  csspicker-daemon llm status                          등록 상태 확인
  csspicker-daemon llm clear [${PROVIDER_CHOICES}]   API 키 삭제(생략 시 전부)
API 키는 명령 인자나 환경변수로 받지 않습니다.
`;

const parseProvider = (value: string | undefined): LlmProviderId | undefined =>
  LLM_PROVIDER_IDS.find((id) => id === value);

const isYes = (answer: string | null): boolean => /^(?:y|yes)$/i.test(answer?.trim() ?? '');

const formatNotice = (provider: LlmProviderId): string => {
  const { displayName, model } = LLM_PROVIDER_ADAPTERS[provider];
  const lines = [
    '',
    `[외부 전송 안내] AI 미리보기를 쓰면 아래 정보가 ${displayName}(모델 ${model})로 전송됩니다.`,
    '  - 보내는 정보: 입력한 요청 문장, 이미 적용한 CSS 선언, 브라우저 화면 크기, 직계 자식 수,',
    '    선택 요소·직계 부모·직계 자식(최대 12개)의 태그 이름·크기·배치 관련 스타일 값',
    '  - 보내지 않는 정보: 화면 텍스트, URL·링크 주소, id·class·data-* 등 속성값, 소스 코드·파일 경로, 스크린샷',
    `  - 비용: ${displayName} API 사용 요금이 발생할 수 있습니다.`,
    `  - 보관: 저장하지 않도록 요청하더라도 ${displayName} 자체 정책에 따라 요청이 일정 기간 보관될 수 있습니다.`,
  ];
  if (provider === 'anthropic') {
    lines.push('  - 키 종류: 워크스페이스 범위 키만 지원합니다(조직 범위 키는 호출이 실패합니다).');
  }
  return `${lines.join('\n')}\n\n`;
};

export const runLlmCli = async (options: RunLlmCliOptions): Promise<number> => {
  const { write, writeErr } = options;
  const store: LlmConfigStore = createLlmConfigStore({
    homeDir: options.homeDir,
    fs: options.fs ?? nodeFsDeps,
    logger: createLogger({ sink: (line) => writeErr(`${line}\n`) }),
  });
  const interactive = options.stdinIsTTY && options.stdoutIsTTY;
  const [command, rawProvider, ...rest] = options.args;
  const provider = parseProvider(rawProvider);

  const usageError = (): number => {
    // 인자에 키를 붙여 넣었을 수 있으므로 받은 값을 되풀이해 출력하지 않는다.
    writeErr(USAGE);
    return 1;
  };
  const cancelled = (): number => {
    writeErr('취소했습니다. 변경한 내용이 없습니다.\n');
    return 1;
  };

  if (rest.length > 0 || (rawProvider !== undefined && provider === undefined)) {
    return usageError();
  }

  const chooseProvider = async (): Promise<LlmProviderId | null> => {
    write('API 키를 등록할 회사를 고르세요.\n');
    LLM_PROVIDER_IDS.forEach((id, index) => {
      write(`  ${index + 1}. ${LLM_PROVIDER_ADAPTERS[id].displayName}\n`);
    });
    const answer = (await options.prompt(`번호(1-${LLM_PROVIDER_IDS.length}): `))?.trim();
    return LLM_PROVIDER_IDS.find((_id, index) => answer === String(index + 1)) ?? null;
  };

  const setKey = async (): Promise<number> => {
    if (!interactive) {
      writeErr('API 키 등록은 대화형 터미널에서만 할 수 있습니다. 저장하지 않았습니다.\n');
      return 1;
    }
    if ((await store.status()).corrupted) {
      write('기존 llm-config.json 을 읽을 수 없습니다. 계속하면 저장된 다른 키가 사라집니다.\n');
      if (!isYes(await options.prompt('새로 만들까요? (y/N): '))) {
        return cancelled();
      }
    }
    const target = provider ?? (await chooseProvider());
    if (target === null) {
      return cancelled();
    }
    write(formatNotice(target));
    if (!isYes(await options.prompt('동의하고 키를 등록할까요? (y/N): '))) {
      return cancelled();
    }
    const { displayName, model } = LLM_PROVIDER_ADAPTERS[target];
    const apiKey = (
      await options.promptHidden(`${displayName} API 키(화면에 표시되지 않음): `)
    )?.trim();
    if (apiKey === undefined || apiKey === '') {
      return cancelled();
    }
    if (!isValidApiKey(apiKey)) {
      writeErr(
        'API 키 형식이 올바르지 않습니다(공백 없는 영문·숫자·기호 16~512자). 저장하지 않았습니다.\n',
      );
      return 1;
    }
    await store.setKey(target, apiKey);
    write(`${displayName} 키를 저장하고 사용할 회사로 설정했습니다(모델 ${model}).\n`);
    return 0;
  };

  const printStatus = async (): Promise<number> => {
    const status = await store.status();
    for (const id of LLM_PROVIDER_IDS) {
      const { displayName, model } = LLM_PROVIDER_ADAPTERS[id];
      const registered = status.registered.includes(id) ? '등록됨' : '미등록';
      const active = status.activeProvider === id ? ` (사용 중, 모델 ${model})` : '';
      write(`${displayName}: ${registered}${active}\n`);
    }
    if (status.activeProvider === null) {
      write('사용 중인 회사가 없습니다. AI 미리보기가 꺼져 있습니다.\n');
    }
    return 0;
  };

  const clearKeys = async (): Promise<number> => {
    if (provider === undefined) {
      if (!interactive) {
        writeErr('전체 삭제는 확인이 필요해 대화형 터미널에서만 할 수 있습니다.\n');
        return 1;
      }
      if (!isYes(await options.prompt('등록된 모든 API 키를 삭제할까요? (y/N): '))) {
        return cancelled();
      }
      await store.clear();
      write('모든 API 키를 삭제했습니다.\n');
      return 0;
    }
    const status = await store.status();
    const { displayName } = LLM_PROVIDER_ADAPTERS[provider];
    if (status.corrupted) {
      writeErr('llm-config.json 을 읽을 수 없습니다. `llm clear` 로 전체 삭제하세요.\n');
      return 1;
    }
    if (!status.registered.includes(provider)) {
      write(`${displayName} 키가 등록되어 있지 않습니다.\n`);
      return 0;
    }
    await store.clear(provider);
    write(`${displayName} 키를 삭제했습니다.\n`);
    if (status.activeProvider === provider) {
      write('사용 중인 회사가 없어졌습니다. 다른 회사를 쓰려면 `llm use <회사>`를 실행하세요.\n');
    }
    return 0;
  };

  try {
    switch (command) {
      case 'set':
        return await setKey();
      case 'use': {
        if (provider === undefined) {
          return usageError();
        }
        const { displayName, model } = LLM_PROVIDER_ADAPTERS[provider];
        if (!(await store.use(provider))) {
          writeErr(
            `${displayName} 키가 등록되어 있지 않습니다. 먼저 \`llm set ${provider}\`을 실행하세요.\n`,
          );
          return 1;
        }
        write(`사용할 회사를 ${displayName}(모델 ${model})로 바꿨습니다.\n`);
        return 0;
      }
      case 'status':
        return rawProvider === undefined ? await printStatus() : usageError();
      case 'clear':
        return await clearKeys();
      default:
        return usageError();
    }
  } catch {
    // 예외 문구에 입력값이 섞일 가능성을 없애기 위해 원문을 출력하지 않는다.
    writeErr('llm-config.json 을 저장하지 못했습니다. 디렉터리 권한을 확인하세요.\n');
    return 1;
  }
};

type PromptInput = Pick<ReadStream, 'isRaw' | 'setRawMode' | 'on' | 'off' | 'resume' | 'pause'>;
type PromptOutput = Pick<WriteStream, 'write'>;

/** 한 줄을 화면에 표시하지 않고 읽는다. Ctrl+C·Ctrl+D·입력 종료는 null. 끝나면 항상 원래 모드로 되돌린다. */
export const readHiddenLine = async (
  question: string,
  input: PromptInput,
  output: PromptOutput,
): Promise<string | null> => {
  const wasRaw = input.isRaw;
  let onData: (chunk: Buffer | string) => void = () => undefined;
  let onEnd: () => void = () => undefined;
  // 표시를 먼저 끈 뒤 질문을 출력해, 미리 붙여 넣은 입력도 보이지 않게 한다.
  input.setRawMode(true);
  try {
    output.write(question);
    return await new Promise<string | null>((resolve) => {
      let line = '';
      onEnd = () => resolve(null);
      onData = (chunk) => {
        for (const char of chunk.toString()) {
          if (char === '\r' || char === '\n') {
            resolve(line);
            return;
          }
          if (char === '\u0003' || char === '\u0004') {
            resolve(null);
            return;
          }
          line = char === '\u007f' || char === '\b' ? line.slice(0, -1) : line + char;
        }
      };
      input.on('data', onData);
      input.on('end', onEnd);
      input.resume();
    });
  } finally {
    input.off('data', onData);
    input.off('end', onEnd);
    input.pause();
    input.setRawMode(wasRaw);
    output.write('\n');
  }
};

/** 실제 터미널용 입력 함수. */
export const createTerminalPrompts = (
  input: ReadStream,
  output: WriteStream,
): Pick<RunLlmCliOptions, 'prompt' | 'promptHidden'> => ({
  prompt: (question) =>
    new Promise((resolve) => {
      const reader = createInterface({ input, output });
      reader.once('close', () => resolve(null));
      reader.question(question, (answer) => {
        resolve(answer);
        reader.close();
      });
    }),
  promptHidden: (question) => readHiddenLine(question, input, output),
});
