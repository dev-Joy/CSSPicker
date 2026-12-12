import { useState } from 'react';
import type { PairingAutoStatus } from '../lib/chrome/pairing-auto';

// FR-01·D-23 — `/pair?code=` 자동 수령 결과 대기/성공/실패 표시.
// 자동 경로가 실패했을 때만 1회 복사 폴백을 제공하며, 토큰 원문은 표시하지 않는다(NFR-05).

export type PairingBannerProps = {
  readonly autoStatus: PairingAutoStatus;
  readonly onCopyFallback?: () => void;
};

export function PairingBanner({ autoStatus, onCopyFallback }: PairingBannerProps) {
  const [copied, setCopied] = useState(false);

  if (autoStatus === 'success') {
    return (
      <section
        className="rounded border border-emerald-200 bg-emerald-50 p-2 text-xs text-emerald-700"
        data-pairing-state="success"
      >
        자동 페어링이 완료되었습니다. 연결 상태를 다시 확인하는 중입니다.
      </section>
    );
  }

  if (autoStatus === 'waiting') {
    return (
      <section
        className="rounded border border-sky-200 bg-sky-50 p-2 text-xs text-sky-700"
        data-pairing-state="waiting"
      >
        <p className="font-medium">자동 페어링 결과를 기다리는 중입니다.</p>
        <p className="text-sky-600">
          pnpm --filter @csspicker/daemon pair가 출력한 /pair?code= 페이지를 열어 주세요.
        </p>
      </section>
    );
  }

  return (
    <section
      className="rounded border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800"
      data-pairing-state="failed"
    >
      <p className="font-medium">
        자동 페어링에 실패했습니다. 저장된 페어링은 변경되지 않았습니다.
      </p>
      <p className="text-amber-700">
        자동 연결이 지연되고 있습니다 — 페이지의 /pair 안내를 다시 열거나 pnpm --filter
        @csspicker/daemon pair를 다시 실행하세요.
      </p>
      <button
        type="button"
        disabled={copied}
        onClick={() => {
          setCopied(true);
          onCopyFallback?.();
        }}
        className="mt-1 rounded bg-amber-600 px-2 py-1 text-white disabled:bg-amber-300"
      >
        {copied ? '복사 폴백 사용됨' : '복사 폴백 사용'}
      </button>
    </section>
  );
}
