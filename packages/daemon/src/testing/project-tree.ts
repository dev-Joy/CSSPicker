import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

// 테스트 전용: mkdtemp 아래 실제 pnpm 모노레포 트리(심볼릭 링크 포함). 반환 경로는 모두 realpath.
export type ProjectTree = {
  /** mkdtemp 최상위(정리 대상). */
  readonly base: string;
  /** pnpm-workspace.yaml 이 있는 워크스페이스 루트. */
  readonly root: string;
  /** root 밖 디렉터리(외부 symlink 대상). */
  readonly outside: string;
  /** 워크스페이스·.git 마커가 없는 무관 디렉터리(chdir 테스트용). */
  readonly unrelated: string;
  readonly files: {
    readonly appTsx: string;
    readonly webPage: string;
    readonly uiButton: string;
    readonly webButton: string;
    readonly nodeModulesLib: string;
    readonly outsideSecret: string;
  };
  remove(): void;
};

const write = (path: string, content: string): void => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
};

export const createProjectTree = (): ProjectTree => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-tree-')));
  const root = join(base, 'monorepo');
  const outside = join(base, 'outside');
  const unrelated = join(base, 'unrelated');
  mkdirSync(unrelated, { recursive: true });

  write(join(root, 'pnpm-workspace.yaml'), 'packages:\n  - \'apps/*\'\n  - "packages/*" # libs\n');
  write(join(root, 'package.json'), JSON.stringify({ name: 'monorepo', private: true }));
  write(join(root, 'src', 'App.tsx'), 'export const App = () => <main className="app" />;\n');
  write(join(root, 'apps', 'web', 'package.json'), JSON.stringify({ name: 'web' }));
  write(join(root, 'apps', 'web', 'src', 'app', 'page.tsx'), 'export default function Page() {}\n');
  write(join(root, 'apps', 'web', 'src', 'components', 'Button.tsx'), 'export const Button = 1;\n');
  write(join(root, 'packages', 'ui', 'package.json'), JSON.stringify({ name: '@scope/ui' }));
  write(
    join(root, 'packages', 'ui', 'src', 'components', 'Button.tsx'),
    'export const Button = 2;\n',
  );
  write(
    join(root, 'node_modules', '.pnpm', 'lib@1.0.0', 'node_modules', 'lib', 'index.js'),
    'module.exports = {};\n',
  );
  write(join(outside, 'secret.tsx'), 'export const secret = 1;\n');

  mkdirSync(join(root, 'node_modules', '@scope'), { recursive: true });
  symlinkSync(join(root, 'packages', 'ui'), join(root, 'node_modules', '@scope', 'ui'), 'dir');
  symlinkSync(
    join(root, 'node_modules', '.pnpm', 'lib@1.0.0', 'node_modules', 'lib'),
    join(root, 'node_modules', 'lib'),
    'dir',
  );
  symlinkSync(outside, join(root, 'linked-outside'), 'dir');

  return {
    base,
    root,
    outside,
    unrelated,
    files: {
      appTsx: join(root, 'src', 'App.tsx'),
      webPage: join(root, 'apps', 'web', 'src', 'app', 'page.tsx'),
      uiButton: join(root, 'packages', 'ui', 'src', 'components', 'Button.tsx'),
      webButton: join(root, 'apps', 'web', 'src', 'components', 'Button.tsx'),
      nodeModulesLib: join(
        root,
        'node_modules',
        '.pnpm',
        'lib@1.0.0',
        'node_modules',
        'lib',
        'index.js',
      ),
      outsideSecret: join(outside, 'secret.tsx'),
    },
    remove: () => rmSync(base, { recursive: true, force: true }),
  };
};

/** vitest 실행 디렉터리(패키지 루트) — chdir 테스트 후 복원용(현재 작업 디렉터리 조회 금지). */
export const PACKAGE_DIR = realpathSync(new URL('../../', import.meta.url));
