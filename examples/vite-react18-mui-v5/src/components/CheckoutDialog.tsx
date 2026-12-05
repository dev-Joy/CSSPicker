import { useState } from 'react'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import TextField from '@mui/material/TextField'

export function CheckoutDialog() {
  const [open, setOpen] = useState(false)

  return (
    <section className="checkout">
      <Button variant="outlined" onClick={() => setOpen(true)}>
        주소 입력
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>배송지 입력</DialogTitle>
        <DialogContent>
          <TextField label="주소" variant="outlined" margin="normal" fullWidth />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>닫기</Button>
        </DialogActions>
      </Dialog>
    </section>
  )
}
