import { z } from 'zod';
import { ChangeScopeSchema, FiberKeySchema, SourceLocationSchema } from './source-location.js';

// spec §6.1.2
export const ComponentNodeSchema = z.object({
  name: z.string(),
  location: SourceLocationSchema.optional(), // 이 컴포넌트 요소가 생성된 JSX 위치(호출부)
  definitionLocation: SourceLocationSchema.optional(), // D-21①, §6.1.2 — 컴포넌트 함수/클래스 선언 위치(데몬 산출·앵커 검증). 저장 형식은 location.file 과 동일(projectRoot 기준 상대경로, rawFile 미부착)
  isUserCode: z.boolean(), // Extension 휴리스틱 → 데몬 realpath(§6.2-3)로 최종 보정
});

export const CodeFingerprintSchema = z.object({
  ownerComponentName: z.string().optional(),
  jsxTagHint: z.string().optional(),
  staticClassTokens: z.array(z.string()).max(5), // 런타임 해시 제외 정적 클래스 최대 5개
  textSnippet: z.string().max(40).optional(), // 최대 40자, password/입력값 제외
});

export const ReactTargetSchema = z.object({
  reactVersion: z.string().optional(),
  fiberKey: FiberKeySchema,
  location: SourceLocationSchema, // 사용자 코드로 스냅된 file:line:column
  componentChain: z.array(ComponentNodeSchema), // leaf -> user component -> ancestor
  slotSelector: z.string(), // 컴포넌트 내부 대상 슬롯/요소 CSS 셀렉터 (3D 공유)
  scope: ChangeScopeSchema,
  fingerprint: CodeFingerprintSchema.optional(),
});

export type ComponentNode = z.infer<typeof ComponentNodeSchema>;
export type CodeFingerprint = z.infer<typeof CodeFingerprintSchema>;
export type ReactTarget = z.infer<typeof ReactTargetSchema>;
