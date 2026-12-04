import { readPairToken } from '../lib/pairing/read-pair-token';

// spec §6.4.3-2·§6.7 (D-23) — 데몬 `/pair` 페이지 전용 ISOLATED content script.
// 페이지 DOM 의 토큰을 SW 로 1회 전달만 하며, DOM·콘솔에 다시 쓰지 않는다.
// 인라인 `<script>` 주입 없음(페이지 CSP 무관 — ISOLATED world).
export default defineContentScript({
  matches: ['http://127.0.0.1/pair*'],
  allFrames: false,
  runAt: 'document_idle',
  main() {
    const message = readPairToken(
      {
        protocol: location.protocol,
        hostname: location.hostname,
        pathname: location.pathname,
        port: location.port,
      },
      document,
    );
    if (message === null) {
      return; // 폴백: 기존 1회 복사 UI(§6.4.3-4)
    }
    browser.runtime.sendMessage(message).catch(() => undefined);
  },
});
