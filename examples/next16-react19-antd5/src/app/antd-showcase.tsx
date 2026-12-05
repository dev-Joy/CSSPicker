'use client'

import { Button, Modal } from 'antd'
import { useState } from 'react'

export function AntdShowcase() {
  const [open, setOpen] = useState(false)

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      <Button type="primary" onClick={() => setOpen(true)}>
        AntD 기본 버튼
      </Button>
      <p style={{ margin: 0, color: '#475569' }}>
        AntD 컴포넌트는 StyleProvider layer와 함께 사용합니다.
      </p>
      <Modal
        title="AntD 모달"
        open={open}
        onOk={() => setOpen(false)}
        onCancel={() => setOpen(false)}
        okText="확인"
        cancelText="닫기"
      >
        <p>AntD Modal은 Portal로 렌더링됩니다.</p>
        <p>:where() 선택자와 CSS layer가 적용된 스타일을 사용합니다.</p>
      </Modal>
    </section>
  )
}
