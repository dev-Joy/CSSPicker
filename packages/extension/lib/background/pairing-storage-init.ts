import { PAIRING_STORAGE_KEY } from '../constants';

export type SessionAccessLevelStorage = {
  setAccessLevel?: (accessOptions: {
    accessLevel: 'TRUSTED_CONTEXTS' | 'TRUSTED_AND_UNTRUSTED_CONTEXTS';
  }) => Promise<void>;
};

export type LegacyLocalStorage = {
  remove(key: string): Promise<void>;
};

/**
 * Service Worker 기동 시 페어링 저장소를 강화한다.
 * - `storage.session` 접근 레벨을 신뢰된 확장 컨텍스트(`TRUSTED_CONTEXTS`)로 고정한다.
 * - 이전 버전의 `storage.local` 레거시 페어링 키를 best-effort로 제거한다.
 */
export const hardenPairingStorage = async (
  sessionStorage: SessionAccessLevelStorage,
  localStorage: LegacyLocalStorage,
): Promise<void> => {
  try {
    await sessionStorage.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' });
  } catch {
    // best-effort: 접근 레벨 설정 실패는 Service Worker 기동을 막지 않는다.
  }

  try {
    await localStorage.remove(PAIRING_STORAGE_KEY);
  } catch {
    // best-effort: 레거시 키 정리 실패는 Service Worker 기동을 막지 않는다.
  }
};
