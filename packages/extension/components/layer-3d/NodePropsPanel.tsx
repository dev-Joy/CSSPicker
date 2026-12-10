import {
  NODE_PROPS_MASKED_TEXT,
  PROPS_MAX_ENTRIES,
  styleGroupsOf,
  type NodePropsDiff,
} from '../../lib/layer-3d/node-props';
import type { NodePropsViewState } from '../../lib/layer-3d/use-node-props';
import type { NodePropsEntry } from '../../lib/messages/types';

// INT-20261210-003123 FR-06·FR-07 — 선택 노드 props/computed style 표시.
// props 는 이름·kind·preview 목록, computed style 은 그룹별 <details> 접이식이며,
// 직전 결과와 값이 달라진 행만 이전 값(<del>)과 함께 diff 로 강조한다.

export type NodePropsPanelProps = {
  readonly nodeId: string | null;
  readonly state: NodePropsViewState;
  readonly onReload?: () => void;
};

const GROUP_LABELS: Readonly<Record<string, string>> = {
  layout: '레이아웃',
  box: '박스',
  color: '색상',
  typography: '타이포',
  border: '보더',
  other: '기타',
};

const sectionTitleClass = 'text-[11px] font-semibold text-slate-600';
const rowClass = 'flex min-w-0 items-baseline gap-1';
const nameClass = 'shrink-0 font-mono text-[10px] text-slate-500';
const valueClass = 'min-w-0 flex-1 truncate text-slate-700';
const kindClass = 'shrink-0 rounded bg-slate-100 px-1 text-[9px] text-slate-500';
const diffBeforeClass = 'shrink-0 text-[10px] text-slate-400 line-through';

const propsOf = (state: NodePropsViewState): readonly NodePropsEntry[] =>
  state.kind === 'ready' ? state.props.slice(0, PROPS_MAX_ENTRIES) : [];

const diffOf = (state: NodePropsViewState): NodePropsDiff =>
  state.kind === 'ready' ? state.diff : { props: {}, style: {} };

const styleOf = (state: NodePropsViewState): Readonly<Record<string, string>> =>
  state.kind === 'ready' ? state.computedStyle : {};

function PropsRows({
  props,
  diff,
}: {
  readonly props: readonly NodePropsEntry[];
  readonly diff: NodePropsDiff;
}) {
  if (props.length === 0) {
    return (
      <p data-props-empty="" className="text-[10px] text-slate-400">
        수집된 props가 없습니다.
      </p>
    );
  }
  return (
    <ul className="space-y-0.5">
      {props.map((entry) => {
        const before = diff.props[entry.name];
        const masked = entry.preview === NODE_PROPS_MASKED_TEXT;
        return (
          <li
            key={entry.name}
            data-props-row={entry.name}
            {...(before === undefined ? {} : { 'data-diff': 'changed' })}
            className={rowClass}
          >
            <span className={nameClass}>{entry.name}</span>
            <span className={kindClass}>{entry.kind}</span>
            {before === undefined ? null : (
              <del data-diff-before="" className={diffBeforeClass}>
                {before}
              </del>
            )}
            <span
              data-props-preview=""
              {...(masked ? { 'data-props-masked': 'true' } : {})}
              className={valueClass}
              title={entry.preview}
            >
              {entry.preview}
              {entry.truncated ? '…' : ''}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function StyleRows({
  style,
  diff,
}: {
  readonly style: Readonly<Record<string, string>>;
  readonly diff: NodePropsDiff;
}) {
  const groups = styleGroupsOf(style);
  if (groups.length === 0) {
    return (
      <p data-style-empty="" className="text-[10px] text-slate-400">
        수집된 스타일이 없습니다.
      </p>
    );
  }
  return (
    <div className="space-y-0.5">
      {groups.map((group) => (
        <details
          key={group.group}
          data-style-group={group.group}
          className="rounded bg-slate-50/60"
        >
          <summary className="cursor-pointer px-1 py-0.5 text-[11px] text-slate-600">
            {GROUP_LABELS[group.group] ?? group.group} ({group.items.length})
          </summary>
          <ul className="space-y-0.5 px-1 py-0.5">
            {group.items.map((item) => {
              const before = diff.style[item.name];
              return (
                <li
                  key={item.name}
                  data-style-row={item.name}
                  {...(before === undefined ? {} : { 'data-diff': 'changed' })}
                  className={rowClass}
                >
                  <span className={nameClass}>{item.name}</span>
                  {before === undefined ? null : (
                    <del data-diff-before="" className={diffBeforeClass}>
                      {before}
                    </del>
                  )}
                  <span className={valueClass} title={item.value}>
                    {item.value}
                  </span>
                </li>
              );
            })}
          </ul>
        </details>
      ))}
    </div>
  );
}

export function NodePropsPanel({ nodeId, state, onReload }: NodePropsPanelProps) {
  const truncated = state.kind === 'ready' && state.truncated;

  return (
    <section
      data-node-props=""
      data-props-node={nodeId ?? ''}
      aria-label="props 및 스타일"
      className="space-y-1 border-t border-slate-200 pt-2"
    >
      {state.kind === 'idle' ? (
        <p data-props-idle="" className="text-[11px] text-slate-400">
          노드를 선택하면 props와 스타일이 표시됩니다.
        </p>
      ) : null}

      {state.kind === 'loading' ? (
        <p data-props-loading="" role="status" className="text-[11px] text-slate-500">
          props를 불러오는 중입니다…
        </p>
      ) : null}

      {state.kind === 'error' ? (
        <div className="space-y-1">
          <p data-props-error="" role="alert" className="text-[11px] text-amber-800">
            {state.message}
          </p>
          {onReload === undefined ? null : (
            <button
              type="button"
              data-props-reload=""
              className="rounded border border-slate-300 px-2 py-0.5 text-[11px] text-slate-700 hover:bg-slate-50"
              onClick={onReload}
            >
              다시 시도
            </button>
          )}
        </div>
      ) : null}

      {state.kind === 'ready' ? (
        <>
          {truncated ? (
            <p
              data-props-truncated=""
              className="rounded bg-amber-50 px-1 py-0.5 text-[10px] text-amber-800"
            >
              일부 항목이 상한(64개·512자·64KB)을 넘어 잘렸습니다.
            </p>
          ) : null}

          <section aria-label="Props" className="space-y-1">
            <h4 className={sectionTitleClass}>Props</h4>
            <PropsRows props={propsOf(state)} diff={diffOf(state)} />
          </section>

          <section aria-label="Computed style" className="space-y-1">
            <h4 className={sectionTitleClass}>Computed style</h4>
            <StyleRows style={styleOf(state)} diff={diffOf(state)} />
          </section>
        </>
      ) : null}
    </section>
  );
}
