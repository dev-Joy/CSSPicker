import { useState } from 'react';

const LIST_ITEMS = [
  { id: 'item-1', label: '첫째 항목' },
  { id: 'item-2', label: '둘째 항목' },
  { id: 'item-3', label: '셋째 항목' },
] as const;

function ContrastTestButton() {
  return (
    <button
      type="button"
      data-testid="text-contrast-btn"
      style={{ color: 'black', backgroundColor: 'white', fontSize: '16px' }}
      className="rounded-md border border-slate-300 px-3 py-1.5 font-medium"
    >
      대비 테스트
    </button>
  );
}

export function TextCases() {
  const [rerenderTick, setRerenderTick] = useState(0);
  const [sameValueWritten, setSameValueWritten] = useState(false);
  const [sameTextRemountKey, setSameTextRemountKey] = useState(0);

  return (
    <section
      aria-label="글자 변경 테스트"
      data-testid="text-cases"
      className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          data-testid="text-simple-btn"
          className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white"
        >
          로그인
        </button>

        <button
          type="button"
          data-testid="text-icon-btn"
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-900"
        >
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            data-testid="text-icon-svg"
          >
            <title>아이콘</title>
            <circle cx="8" cy="8" r="6" fill="currentColor" />
          </svg>
          아이콘 버튼
        </button>

        <input
          type="text"
          aria-label="테스트 입력란"
          data-testid="text-input"
          defaultValue="입력값"
          className="rounded-md border border-slate-300 px-2.5 py-1 text-sm"
        />

        <p data-testid="text-multi-node" className="text-sm text-slate-700">
          안녕 <strong>사용자</strong>님
        </p>

        <ContrastTestButton />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          data-testid="text-rerender-target"
          className="rounded-md border border-sky-300 bg-sky-50 px-3 py-1.5 text-sm text-sky-900"
        >
          {rerenderTick === 0 ? '갱신 대상' : `갱신됨 ${rerenderTick}`}
        </button>
        <button
          type="button"
          data-testid="text-rerender-trigger"
          onClick={() => setRerenderTick((count) => count + 1)}
          className="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-700"
        >
          앱 글자 갱신
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          data-testid="text-same-value-target"
          className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-sm text-emerald-900"
        >
          {sameValueWritten ? '같은 값' : '같은 값 대기'}
        </button>
        <button
          type="button"
          data-testid="text-same-value-trigger"
          onClick={() => setSameValueWritten(true)}
          className="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-700"
        >
          같은 값으로 다시 쓰기
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          key={sameTextRemountKey}
          type="button"
          data-testid="text-same-remount-target"
          className="rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm text-amber-900"
        >
          같은 글자 대상
        </button>
        <button
          type="button"
          data-testid="text-same-remount-trigger"
          onClick={() => setSameTextRemountKey((count) => count + 1)}
          className="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-700"
        >
          같은 글자로 다시 그리기
        </button>
      </div>

      <ul data-testid="text-keyed-list" className="flex flex-wrap gap-2">
        {LIST_ITEMS.map((item) => (
          <li
            key={item.id}
            data-testid={`text-list-${item.id}`}
            className="rounded border border-slate-200 px-2.5 py-1 text-sm text-slate-800"
          >
            {item.label}
          </li>
        ))}
      </ul>
    </section>
  );
}
