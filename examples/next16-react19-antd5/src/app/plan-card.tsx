'use client'

import { Card, Flex } from 'antd'

export function PlanCard() {
  return (
    <Card title="요금제" style={{ maxWidth: '420px' }}>
      <Flex vertical gap={12}>
        <span style={{ fontSize: '0.875rem', fontWeight: 600 }}>프로 플랜</span>
        <span style={{ fontSize: '0.875rem', color: '#475569' }}>
          팀 협업과 무제한 프로젝트를 제공합니다.
        </span>
        <button className="plan-cta rounded-md bg-indigo-600 px-4 py-2 text-sm text-white hover:bg-indigo-700">업그레이드</button>
      </Flex>
    </Card>
  )
}
