import { useState } from 'react';
import { SHADOW_LABELS, SHADOW_OPTIONS, shadowLevelOfLabel } from '../lib/playground/catalog';
import { GROUP_FALLBACK_LABEL } from '../lib/playground/generate-prompt';
import type { PlaygroundTargetGroup, ShadowLevel } from '../lib/playground/types';
import {
  PLAIN_CONTROLS,
  PLAIN_CONTROL_FALLBACKS,
  numberRangeOf,
} from '../lib/plain-controls/catalog';
import { activeGroupOf, matchedGroupsOf, plainValuesOf } from '../lib/plain-controls/derive';
import type { PlainControlValue } from '../lib/plain-controls/derive';
import { patchOfPlainChange } from '../lib/plain-controls/draft-patch';
import type { DraftPatch, EditItem } from '../lib/edit-store/types';
import { UI_TERMS } from '../lib/ui-terms';
import { KeywordSegment } from './KeywordSegment';
import { PlaygroundNumberField } from './PlaygroundNumberField';
import { Badge, ToggleButton } from './ui';

// INT-20261210-222226 — FR-2·FR-5·FR-11 Edit 모드 쉬운말 컨트롤 섹션.
// baseline 매칭 최다 그룹을 기본 활성으로 두고, 매칭 ≥1 그룹만 탭으로 노출한다(상호 배타 렌더).
// 화면에는 한글 라벨만 보이고 CSS 속성명은 프롬프트·changes 에만 등장한다(FR-10).

export type PlainControlsSectionProps = {
  readonly item: EditItem;
  readonly onChange: (patch: DraftPatch) => void;
};

type PlainControlRowProps = {
  readonly value: PlainControlValue;
  readonly onChange: (next: number | ShadowLevel | boolean) => void;
};

function FallbackBadge({ show }: { readonly show: boolean }) {
  if (!show) {
    return null;
  }
  return (
    <Badge tone="muted" className="shrink-0" data-fallback-key="">
      기본값
    </Badge>
  );
}

function PlainControlRow({ value, onChange }: PlainControlRowProps) {
  const spec = PLAIN_CONTROLS[value.key];
  const fallback = PLAIN_CONTROL_FALLBACKS[value.key];
  const reasonId = `plain-reason-${value.key}`;
  const reason =
    value.unsupportedReason === null ? null : (
      <p id={reasonId} className="text-xs text-amber-700" data-plain-control-reason={value.key}>
        {value.unsupportedReason}
      </p>
    );

  if (spec.kind === 'number') {
    const range = numberRangeOf(value.key);
    const numeric =
      typeof value.value === 'number' ? value.value : typeof fallback === 'number' ? fallback : 0;
    return (
      <div data-plain-control={value.key} className="space-y-0.5">
        <PlaygroundNumberField
          label={spec.label}
          min={range?.min ?? 0}
          max={range?.max ?? numeric}
          step={range?.step ?? 1}
          unit={spec.unit ?? undefined}
          value={numeric}
          fallback={value.fallback}
          disabled={value.value === null}
          describedBy={value.unsupportedReason === null ? undefined : reasonId}
          onChange={(next) => onChange(next)}
        />
        {reason}
      </div>
    );
  }

  if (spec.kind === 'shadow') {
    const level: ShadowLevel =
      typeof value.value === 'string'
        ? value.value
        : typeof fallback === 'string'
          ? (fallback as ShadowLevel)
          : 'none';
    return (
      <div data-plain-control={value.key} className="space-y-0.5">
        <div className="flex items-center justify-between gap-2.5">
          <KeywordSegment
            property={spec.label}
            options={SHADOW_OPTIONS}
            value={SHADOW_LABELS[level]}
            onSelect={(label) => {
              const next = shadowLevelOfLabel(label);
              if (next !== null) {
                onChange(next);
              }
            }}
          />
          <FallbackBadge show={value.fallback} />
        </div>
        {reason}
      </div>
    );
  }

  return (
    <div data-plain-control={value.key} className="space-y-0.5">
      <label className="flex items-center gap-2.5 text-xs text-slate-600">
        <input
          type="checkbox"
          aria-label={spec.label}
          checked={value.value === true}
          onChange={(event) => onChange(event.currentTarget.checked)}
        />
        <span>{spec.label}</span>
        <FallbackBadge show={value.fallback} />
      </label>
      {reason}
    </div>
  );
}

export function PlainControlsSection({ item, onChange }: PlainControlsSectionProps) {
  const groups = matchedGroupsOf(item.baseline);
  const defaultGroup = activeGroupOf(item.baseline);
  // 항목(changeId) 전환 시 기본 활성 그룹으로 되돌린다(EditPanel 접힘 초기화와 같은 패턴).
  const [selectedFor, setSelectedFor] = useState(item.changeId);
  const [selected, setSelected] = useState<PlaygroundTargetGroup | null>(defaultGroup);
  if (selectedFor !== item.changeId) {
    setSelectedFor(item.changeId);
    setSelected(defaultGroup);
  }
  const group = selected !== null && groups.includes(selected) ? selected : (groups[0] ?? null);
  const values = group === null ? [] : plainValuesOf(item.baseline, group, item.edits);

  return (
    <div data-plain-controls="" role="group" aria-label="쉬운말 스타일" className="space-y-2">
      <h3 className="text-[13px] font-semibold text-slate-700">쉬운말 스타일</h3>
      {groups.length === 0 ? null : (
        <div role="group" aria-label="스타일 그룹" className="flex flex-wrap items-center gap-1.5">
          {groups.map((candidate) => (
            <ToggleButton
              key={candidate}
              data-plain-group-tab={candidate}
              pressed={candidate === group}
              tone="slate-outline"
              size="xs"
              onClick={() => setSelected(candidate)}
            >
              {GROUP_FALLBACK_LABEL[candidate].title}
            </ToggleButton>
          ))}
        </div>
      )}
      {group === null ? (
        <p className="text-xs text-slate-500" data-plain-controls-empty="true">
          이 요소에서 쉬운말로 조정할 수 있는 항목이 없습니다 — 스타일 변경 요청 또는{' '}
          {UI_TERMS.rawCss}을 사용하세요.
        </p>
      ) : (
        values.map((value) => (
          <PlainControlRow
            key={value.key}
            value={value}
            onChange={(next) => onChange(patchOfPlainChange(value.key, next, item.baseline))}
          />
        ))
      )}
    </div>
  );
}
