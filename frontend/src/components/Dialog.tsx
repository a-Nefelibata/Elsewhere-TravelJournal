import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useBeforeUnload, useBlocker } from 'react-router-dom'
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

export function FormDialog<T>({ title, dirty, navigationDirty = false, children, onClose, onNavigateAway, onSave, onSaved, saveLabel = '保存', saveDisabled = false }: {
  title: string; dirty: boolean; children: ReactNode; onClose: () => void;
  onNavigateAway: () => void;
  navigationDirty?: boolean;
  onSave: () => Promise<T>; onSaved: (result: T) => void; saveLabel?: string;
  saveDisabled?: boolean;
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
  return <>
    <Dialog title={title} onClose={requestClose}>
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
        <fieldset disabled={busy} className={styles.fieldset}>{children}</fieldset>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <footer className={styles.formActions}><span>{busy ? '保存中…' : dirty ? '有未保存的修改' : '未修改'}</span><button type="button" onClick={requestClose} disabled={busy}>取消</button><button className={styles.primary} disabled={busy || saveDisabled}>{busy ? '保存中…' : saveLabel}</button></footer>
      </form>
    </Dialog>
    {(closing || blocked) && <Dialog title={busy ? '正在保存' : '放弃未保存的修改？'} alert onClose={continueEditing}>
      <p>{busy ? '请等待保存结果后再离开。' : '当前有未保存的修改，离开将丢失这些修改。'}</p>
      <footer className={styles.formActions}>
        {!busy && <button type="button" className={styles.danger} onClick={() => {
          allowLeave.current = true
          if (blocked) { onNavigateAway(); blocker.proceed() } else onClose()
        }}>放弃修改并离开</button>}
        <button type="button" className={styles.primary} onClick={continueEditing}>继续编辑</button>
      </footer>
    </Dialog>}
  </>
}

export function DeleteDialog({ title, description, onClose, onDelete }: { title: string; description: string; onClose: () => void; onDelete: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <Dialog title={title} alert onClose={() => { if (!busy) onClose() }}>
    <p>{description}</p>
    {error && <p className={styles.error} role="alert">{error}</p>}
    <footer className={styles.formActions}><button disabled={busy} onClick={onClose}>取消</button><button className={styles.danger} disabled={busy} onClick={async () => {
      setBusy(true); setError('')
      try { await onDelete(); onClose() }
      catch (failure) { setError(failure instanceof Error ? failure.message : '删除失败，请重试。'); setBusy(false) }
    }}>{busy ? '删除中…' : '确认删除'}</button></footer>
  </Dialog>
}
