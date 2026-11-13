import { useCallback, useEffect, useId, useRef, useState, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { useBeforeUnload, useBlocker } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import MuiDialog from '@mui/material/Dialog'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import IconButton from '@mui/material/IconButton'
import useMediaQuery from '@mui/material/useMediaQuery'
import CloseIcon from '@mui/icons-material/Close'
import styles from '../trips/Trips.module.css'

export function Dialog({ title, children, onClose, alert = false }: { title: string; children: ReactNode; onClose: () => void; alert?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useRef(`dialog-${Math.random().toString(36).slice(2)}`).current
  useEffect(() => {
    const dialog = ref.current!
    const trigger = document.activeElement as HTMLElement | null
    dialog.showModal()
    return () => {
      dialog.close()
      if (trigger?.isConnected && !trigger.closest('[aria-hidden="true"]')) trigger.focus({ preventScroll: true })
    }
  }, [])
  return <dialog ref={ref} className={styles.dialog} aria-labelledby={heading} role={alert ? 'alertdialog' : undefined} onCancel={(event) => { event.preventDefault(); onClose() }}>
    <header className={styles.dialogHeader}><h2 id={heading}>{title}</h2><button type="button" className={styles.close} aria-label="关闭表单" onClick={onClose}>×</button></header>
    {children}
  </dialog>
}

export function MaterialDialog({ title, children, onClose, alert = false }: ComponentPropsWithoutRef<typeof Dialog>) {
  const heading = useId()
  const paper = useRef<HTMLDivElement>(null)
  const compact = useMediaQuery('(max-width: 640px)')
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  return <MuiDialog open fullWidth maxWidth="sm" fullScreen={compact && !alert}
    aria-labelledby={heading} role={alert ? 'alertdialog' : 'dialog'}
    transitionDuration={reducedMotion ? 0 : undefined}
    onClose={(_, reason) => { if (reason === 'escapeKeyDown') onClose() }}
    slotProps={{
      paper: {
        ref: paper,
        className: styles.materialDialog,
        sx: {
          bgcolor: 'background.paper', backgroundImage: 'none',
          borderRadius: compact && !alert ? 0 : '14px',
          ...(compact && alert && { m: 1.5, width: 'calc(100% - 24px)' }),
        },
      },
      backdrop: { sx: { bgcolor: '#433f3870' } },
      transition: { onEntered: () => {
        if (paper.current && paper.current === document.activeElement) {
          paper.current.querySelector<HTMLElement>('[data-dialog-autofocus]')?.focus()
        }
      } },
    }}>
    <DialogTitle id={heading} className={styles.materialTitle}>
      {title}
      <IconButton type="button" aria-label="关闭表单" onClick={onClose}><CloseIcon fontSize="small" /></IconButton>
    </DialogTitle>
    <DialogContent className={styles.materialContent}>{children}</DialogContent>
  </MuiDialog>
}

function DialogAction({ material, tone, ...props }: ComponentPropsWithoutRef<'button'> & {
  material: boolean; tone?: 'primary' | 'danger'
}) {
  return material
    ? <Button {...props} variant={tone ? 'contained' : 'outlined'} color={tone === 'danger' ? 'error' : 'primary'} />
    : <button className={tone ? styles[tone] : undefined} {...props} />
}

export function FormDialog<T>({ title, dirty, navigationDirty = false, children, onClose, onNavigateAway, onSave, onSaved, saveLabel = '保存', saveDisabled = false, material = false, onDelete }: {
  title: string; dirty: boolean; children: ReactNode; onClose: () => void;
  onNavigateAway: () => void;
  navigationDirty?: boolean;
  onSave: () => Promise<T>; onSaved: (result: T) => void; saveLabel?: string;
  saveDisabled?: boolean; material?: boolean;
  onDelete?: () => void;
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [closing, setClosing] = useState(false)
  const allowLeave = useRef(false)
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search || currentLocation.hash !== nextLocation.hash)
    && (dirty || navigationDirty || busy) && !allowLeave.current)
  useBeforeUnload(useCallback((event) => {
    if ((dirty || navigationDirty || busy) && !allowLeave.current) { event.preventDefault(); event.returnValue = '' }
  }, [dirty, navigationDirty, busy]))
  const requestClose = () => { if (!busy) dirty ? setClosing(true) : onClose() }
  const blocked = blocker.state === 'blocked'
  const continueEditing = () => { setClosing(false); if (blocked) blocker.reset() }
  const Frame = material ? MaterialDialog : Dialog
  const actions = material ? styles.materialActions : styles.formActions
  return <>
    <Frame title={title} onClose={requestClose}>
      <form onSubmit={async (event) => {
        event.preventDefault()
        if (busy || saveDisabled) return
        setBusy(true); setError('')
        try {
          const result = await onSave()
          allowLeave.current = true
          onSaved(result)
        } catch (failure) {
          setError(failure instanceof Error ? failure.message : '保存失败，请重试。')
          setBusy(false)
        }
      }}>
        <fieldset disabled={busy} className={material ? styles.materialFields : styles.fieldset}>{children}</fieldset>
        {error && (material ? <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert> : <p className={styles.error} role="alert">{error}</p>)}
        <footer className={actions}>
          <span>{busy ? '保存中…' : dirty ? '有未保存的修改' : '未修改'}</span>
          {onDelete
            ? <DialogAction material={material} type="button" tone="danger" onClick={onDelete} disabled={busy}>删除停留</DialogAction>
            : <DialogAction material={material} type="button" onClick={requestClose} disabled={busy}>取消</DialogAction>}
          <DialogAction material={material} type="submit" tone="primary" disabled={busy || saveDisabled}>{busy ? '保存中…' : saveLabel}</DialogAction>
        </footer>
      </form>
    </Frame>
    {(closing || blocked) && <Frame title={busy ? '正在保存' : '放弃未保存的修改？'} alert onClose={continueEditing}>
      <p>{busy ? '请等待保存结果后再离开。' : '当前有未保存的修改，离开将丢失这些修改。'}</p>
      <footer className={actions}>
        {!busy && <DialogAction material={material} type="button" tone="danger" onClick={() => {
          allowLeave.current = true
          if (blocked) { onNavigateAway(); blocker.proceed() } else onClose()
        }}>放弃修改并离开</DialogAction>}
        <DialogAction material={material} type="button" tone="primary" onClick={continueEditing}>继续编辑</DialogAction>
      </footer>
    </Frame>}
  </>
}

export function DeleteDialog({ title, description, onClose, onDelete, material = false }: { title: string; description: string; onClose: () => void; onDelete: () => Promise<void>; material?: boolean }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const Frame = material ? MaterialDialog : Dialog
  return <Frame title={title} alert onClose={() => { if (!busy) onClose() }}>
    <p>{description}</p>
    {error && (material ? <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert> : <p className={styles.error} role="alert">{error}</p>)}
    <footer className={material ? styles.materialActions : styles.formActions}>
      <DialogAction material={material} type="button" disabled={busy} onClick={onClose}>取消</DialogAction>
      <DialogAction material={material} type="button" tone="danger" disabled={busy} onClick={async () => {
      setBusy(true); setError('')
      try { await onDelete(); onClose() }
      catch (failure) { setError(failure instanceof Error ? failure.message : '删除失败，请重试。'); setBusy(false) }
      }}>{busy ? '删除中…' : '确认删除'}</DialogAction>
    </footer>
  </Frame>
}
