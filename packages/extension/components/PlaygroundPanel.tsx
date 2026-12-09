import { useRef, useState } from 'react';
import {
  CONTROL_LABELS,
  LABEL_MODE_LABELS,
  LABEL_MODE_OPTIONS,
  LINK_LAYOUT_LABELS,
  LINK_LAYOUT_OPTIONS,
  NUMBER_CONTROLS,
  SHADOW_LABELS,
  SHADOW_OPTIONS,
  labelModeOfLabel,
  linkLayoutOfLabel,
  shadowLevelOfLabel,
} from '../lib/playground/catalog';
import { generatePrompt } from '../lib/playground/generate-prompt';
import { createInitialPlaygroundState } from '../lib/playground/initial-values';
import { PRESET_LABELS, applyPreset } from '../lib/playground/presets';
import { PRESET_IDS } from '../lib/playground/types';
import type {
  PlaygroundGroupTarget,
  PlaygroundGroupTargets,
  PlaygroundSelection,
  PlaygroundTargetGroup,
  PlaygroundValues,
  PresetId,
  PresetSelection,
} from '../lib/playground/types';
import { KeywordSegment } from './KeywordSegment';
import { PlaygroundNumberField } from './PlaygroundNumberField';

// INT-20261209-152451 — FR-1~FR-9 Playground 패널: 프리셋 5종 + 카탈로그 4그룹 컨트롤 +
// 읽기 전용 프롬프트 미리보기 + 클립보드 복사(실패 시 텍스트 선택 폴백).

export type PlaygroundPanelProps = {
  readonly selection: PlaygroundSelection | null;
  readonly activeChainIndex: number | null;
  readonly catalogComputed: Readonly<Record<string, string>> | null;
  readonly onNotice: (message: string) => void;
};

type GroupHeaderProps = {
  readonly label: string;
  readonly group: PlaygroundTargetGroup;
  readonly assigned: PlaygroundGroupTarget | undefined;
  readonly canAssign: boolean;
  readonly onAssign: (group: PlaygroundTargetGroup) => void;
  readonly onClear: (group: PlaygroundTargetGroup) => void;
};

function GroupHeader({ label, group, assigned, canAssign, onAssign, onClear }: GroupHeaderProps) {
  const detail =
    assigned === undefined
      ? ''
      : ` (${assigned.componentName}${assigned.file === null ? '' : ` · ${assigned.file}`})`;
  return (
    <header className="flex items-center justify-between gap-2">
      <h3 className="text-[11px] font-semibold text-slate-600">
        {label}
        <span className="font-normal text-slate-400 [overflow-wrap:anywhere]">{detail}</span>
      </h3>
      <button
        type="button"
        disabled={!canAssign}
        aria-label={
          assigned === undefined ? `${label} 대상 현재 선택으로 지정` : `${label} 대상 지정 해제`
        }
        onClick={() => (assigned === undefined ? onAssign(group) : onClear(group))}
        className="rounded border border-slate-300 px-1 text-[10px] text-slate-600 disabled:opacity-40"
      >
        {assigned === undefined ? '현재 선택으로 지정' : '대상 해제'}
      </button>
    </header>
  );
}

function FallbackBadge({ show }: { readonly show: boolean }) {
  if (!show) {
    return null;
  }
  return (
    <span data-fallback-key="" className="rounded bg-slate-200 px-1 text-[10px] text-slate-600">
      기본값
    </span>
  );
}

type ToggleRowProps = {
  readonly label: string;
  readonly checked: boolean;
  readonly fallback?: boolean;
  readonly onChange: (checked: boolean) => void;
};

function ToggleRow({ label, checked, fallback = false, onChange }: ToggleRowProps) {
  return (
    <label className="flex items-center gap-2 text-[11px] text-slate-600">
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
      <span>{label}</span>
      <FallbackBadge show={fallback} />
    </label>
  );
}

export function PlaygroundPanel({
  selection,
  activeChainIndex,
  catalogComputed,
  onNotice,
}: PlaygroundPanelProps) {
  const initial = createInitialPlaygroundState(selection, activeChainIndex, catalogComputed);
  // 대상·계산값 도착 상태가 바뀌면 값·프리셋·그룹 지정을 초기화한다(EditPanel 접힘 초기화와 같은 패턴).
  const resetKey = `${selection?.reactTarget.fiberKey ?? 'none'}:${activeChainIndex ?? -1}:${
    catalogComputed === null ? 'pending' : 'ready'
  }`;
  const [state, setState] = useState(initial);
  const [preset, setPreset] = useState<PresetSelection>('current');
  const [groups, setGroups] = useState<PlaygroundGroupTargets>({});
  const [resetFor, setResetFor] = useState(resetKey);
  const previewRef = useRef<HTMLTextAreaElement | null>(null);

  if (resetFor !== resetKey) {
    setResetFor(resetKey);
    setState(initial);
    setPreset('current');
    setGroups({});
  }

  const values = state.values;
  const fallbackKeys = state.fallbackKeys;
  const target = { ...state.target, groups, fallbackKeys };
  const prompt = generatePrompt(target, values);
  const isFallback = (key: (typeof fallbackKeys)[number]): boolean => fallbackKeys.includes(key);

  const patchCard = (patch: Partial<PlaygroundValues['card']>): void => {
    setPreset('custom');
    setState((current) => ({
      ...current,
      values: { ...current.values, card: { ...current.values.card, ...patch } },
    }));
  };

  const patchField = (patch: Partial<PlaygroundValues['field']>): void => {
    setPreset('custom');
    setState((current) => ({
      ...current,
      values: { ...current.values, field: { ...current.values.field, ...patch } },
    }));
  };

  const patchAction = (patch: Partial<PlaygroundValues['action']>): void => {
    setPreset('custom');
    setState((current) => ({
      ...current,
      values: { ...current.values, action: { ...current.values.action, ...patch } },
    }));
  };

  // 미리보기 상태 토글은 프롬프트에 포함되지 않으므로 프리셋 선택을 유지한다.
  const patchPreviewState = (patch: Partial<PlaygroundValues['previewState']>): void => {
    setState((current) => ({
      ...current,
      values: {
        ...current.values,
        previewState: { ...current.values.previewState, ...patch },
      },
    }));
  };

  const selectPreset = (id: PresetId): void => {
    setPreset(id);
    setState((current) => ({
      ...current,
      values: applyPreset(id, initial.values, current.values),
    }));
  };

  const assignGroup = (group: PlaygroundTargetGroup): void => {
    const groupTarget: PlaygroundGroupTarget = {
      componentName: state.target.screenLabel ?? '선택 요소',
      file: state.target.file,
    };
    setGroups((current) => {
      const next: Record<PlaygroundTargetGroup, PlaygroundGroupTarget | undefined> = {
        card: current.card,
        field: current.field,
        action: current.action,
      };
      next[group] = groupTarget;
      return next;
    });
  };

  const clearGroup = (group: PlaygroundTargetGroup): void => {
    setGroups((current) => {
      const next: Record<PlaygroundTargetGroup, PlaygroundGroupTarget | undefined> = {
        card: current.card,
        field: current.field,
        action: current.action,
      };
      delete next[group];
      return next;
    });
  };

  const handleCopy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(prompt);
      onNotice('프롬프트를 클립보드에 복사했습니다.');
    } catch {
      const preview = previewRef.current;
      if (preview !== null) {
        preview.focus();
        preview.select();
      }
      onNotice(
        '클립보드 복사에 실패했습니다 — 미리보기 텍스트를 선택했습니다. 직접 복사(Cmd/Ctrl+C)하세요.',
      );
    }
  };

  return (
    <section
      aria-label="Playground 패널"
      data-playground-panel=""
      className="space-y-3 rounded border border-slate-200 p-2 text-xs"
    >
      <div role="group" aria-label="프리셋" className="flex flex-wrap items-center gap-1">
        {PRESET_IDS.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={preset === id}
            onClick={() => selectPreset(id)}
            className={
              preset === id
                ? 'bg-slate-900 text-white'
                : 'border border-slate-300 bg-white text-slate-700'
            }
          >
            {PRESET_LABELS[id]}
          </button>
        ))}
      </div>

      <p data-playground-target="" className="text-[11px] text-slate-500 [overflow-wrap:anywhere]">
        대상: {state.target.screenLabel ?? '미지정'} · 파일: {state.target.file ?? '미지정'}
      </p>

      <section aria-label="카드" className="space-y-1.5">
        <GroupHeader
          label="카드"
          group="card"
          assigned={groups.card}
          canAssign={selection !== null}
          onAssign={assignGroup}
          onClear={clearGroup}
        />
        <PlaygroundNumberField
          label={CONTROL_LABELS['card.widthPx']}
          {...NUMBER_CONTROLS['card.widthPx']}
          value={values.card.widthPx}
          fallback={isFallback('card.widthPx')}
          onChange={(widthPx) => patchCard({ widthPx })}
        />
        <PlaygroundNumberField
          label={CONTROL_LABELS['card.paddingPx']}
          {...NUMBER_CONTROLS['card.paddingPx']}
          value={values.card.paddingPx}
          fallback={isFallback('card.paddingPx')}
          onChange={(paddingPx) => patchCard({ paddingPx })}
        />
        <PlaygroundNumberField
          label={CONTROL_LABELS['card.radiusPx']}
          {...NUMBER_CONTROLS['card.radiusPx']}
          value={values.card.radiusPx}
          fallback={isFallback('card.radiusPx')}
          onChange={(radiusPx) => patchCard({ radiusPx })}
        />
        <div className="flex items-center justify-between gap-2">
          <KeywordSegment
            property={CONTROL_LABELS['card.shadow']}
            options={SHADOW_OPTIONS}
            value={SHADOW_LABELS[values.card.shadow]}
            onSelect={(label) => {
              const next = shadowLevelOfLabel(label);
              if (next !== null) {
                patchCard({ shadow: next });
              }
            }}
          />
          <FallbackBadge show={isFallback('card.shadow')} />
        </div>
        <ToggleRow
          label={CONTROL_LABELS['card.border']}
          checked={values.card.border}
          fallback={isFallback('card.border')}
          onChange={(border) => patchCard({ border })}
        />
        <ToggleRow
          label={CONTROL_LABELS['card.brandHeader.enabled']}
          checked={values.card.brandHeader.enabled}
          fallback={isFallback('card.brandHeader.enabled')}
          onChange={(enabled) =>
            patchCard({ brandHeader: { ...values.card.brandHeader, enabled } })
          }
        />
        <div className="grid grid-cols-2 gap-1">
          <input
            type="text"
            aria-label="브랜드 헤더 제목"
            placeholder="제목(선택)"
            value={values.card.brandHeader.title}
            onChange={(event) =>
              patchCard({
                brandHeader: { ...values.card.brandHeader, title: event.currentTarget.value },
              })
            }
            className="rounded border border-slate-300 px-1 py-0.5 text-[11px]"
          />
          <input
            type="text"
            aria-label="브랜드 헤더 안내문"
            placeholder="안내문(선택)"
            value={values.card.brandHeader.subtitle}
            onChange={(event) =>
              patchCard({
                brandHeader: { ...values.card.brandHeader, subtitle: event.currentTarget.value },
              })
            }
            className="rounded border border-slate-300 px-1 py-0.5 text-[11px]"
          />
        </div>
      </section>

      <section aria-label="입력 필드" className="space-y-1.5">
        <GroupHeader
          label="입력 필드"
          group="field"
          assigned={groups.field}
          canAssign={selection !== null}
          onAssign={assignGroup}
          onClear={clearGroup}
        />
        <div className="flex items-center justify-between gap-2">
          <KeywordSegment
            property={CONTROL_LABELS['field.labelMode']}
            options={LABEL_MODE_OPTIONS}
            value={LABEL_MODE_LABELS[values.field.labelMode]}
            onSelect={(label) => {
              const next = labelModeOfLabel(label);
              if (next !== null) {
                patchField({ labelMode: next });
              }
            }}
          />
          <FallbackBadge show={isFallback('field.labelMode')} />
        </div>
        <PlaygroundNumberField
          label={CONTROL_LABELS['field.gapPx']}
          {...NUMBER_CONTROLS['field.gapPx']}
          value={values.field.gapPx}
          fallback={isFallback('field.gapPx')}
          onChange={(gapPx) => patchField({ gapPx })}
        />
        <PlaygroundNumberField
          label={CONTROL_LABELS['field.inputHeightPx']}
          {...NUMBER_CONTROLS['field.inputHeightPx']}
          value={values.field.inputHeightPx}
          fallback={isFallback('field.inputHeightPx')}
          onChange={(inputHeightPx) => patchField({ inputHeightPx })}
        />
        <PlaygroundNumberField
          label={CONTROL_LABELS['field.inputRadiusPx']}
          {...NUMBER_CONTROLS['field.inputRadiusPx']}
          value={values.field.inputRadiusPx}
          fallback={isFallback('field.inputRadiusPx')}
          onChange={(inputRadiusPx) => patchField({ inputRadiusPx })}
        />
      </section>

      <section aria-label="버튼·링크" className="space-y-1.5">
        <GroupHeader
          label="버튼·링크"
          group="action"
          assigned={groups.action}
          canAssign={selection !== null}
          onAssign={assignGroup}
          onClear={clearGroup}
        />
        <ToggleRow
          label={CONTROL_LABELS['action.buttonFullWidth']}
          checked={values.action.buttonFullWidth}
          fallback={isFallback('action.buttonFullWidth')}
          onChange={(buttonFullWidth) => patchAction({ buttonFullWidth })}
        />
        <PlaygroundNumberField
          label={CONTROL_LABELS['action.buttonRadiusPx']}
          {...NUMBER_CONTROLS['action.buttonRadiusPx']}
          value={values.action.buttonRadiusPx}
          fallback={isFallback('action.buttonRadiusPx')}
          onChange={(buttonRadiusPx) => patchAction({ buttonRadiusPx })}
        />
        <PlaygroundNumberField
          label={CONTROL_LABELS['action.accentHue']}
          {...NUMBER_CONTROLS['action.accentHue']}
          value={values.action.accentHue}
          fallback={isFallback('action.accentHue')}
          onChange={(accentHue) => patchAction({ accentHue })}
        />
        <div className="flex items-center justify-between gap-2">
          <KeywordSegment
            property={CONTROL_LABELS['action.linkLayout']}
            options={LINK_LAYOUT_OPTIONS}
            value={LINK_LAYOUT_LABELS[values.action.linkLayout]}
            onSelect={(label) => {
              const next = linkLayoutOfLabel(label);
              if (next !== null) {
                patchAction({ linkLayout: next });
              }
            }}
          />
          <FallbackBadge show={isFallback('action.linkLayout')} />
        </div>
        <PlaygroundNumberField
          label={CONTROL_LABELS['action.linkTopMarginPx']}
          {...NUMBER_CONTROLS['action.linkTopMarginPx']}
          value={values.action.linkTopMarginPx}
          fallback={isFallback('action.linkTopMarginPx')}
          onChange={(linkTopMarginPx) => patchAction({ linkTopMarginPx })}
        />
      </section>

      <section aria-label="미리보기 상태" className="space-y-1.5">
        <h3 className="text-[11px] font-semibold text-slate-600">미리보기 상태</h3>
        <p className="text-[10px] text-slate-400">이 그룹은 프롬프트에 포함되지 않습니다.</p>
        <ToggleRow
          label="pwChanged=1 안내"
          checked={values.previewState.pwChanged}
          onChange={(pwChanged) => patchPreviewState({ pwChanged })}
        />
        <ToggleRow
          label="로그인 실패 메시지"
          checked={values.previewState.loginError}
          onChange={(loginError) => patchPreviewState({ loginError })}
        />
        <ToggleRow
          label="제출 중"
          checked={values.previewState.submitting}
          onChange={(submitting) => patchPreviewState({ submitting })}
        />
      </section>

      <section aria-label="프롬프트 미리보기" className="space-y-1 border-t border-slate-200 pt-2">
        <h3 className="text-[11px] font-semibold text-slate-600">생성 프롬프트</h3>
        <textarea
          ref={previewRef}
          aria-label="생성 프롬프트"
          readOnly
          rows={14}
          value={prompt}
          className="w-full rounded border border-slate-300 p-1 font-mono text-[10px] text-slate-700"
        />
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="rounded bg-slate-900 px-2 py-1 text-[11px] text-white"
        >
          프롬프트 복사
        </button>
      </section>
    </section>
  );
}
