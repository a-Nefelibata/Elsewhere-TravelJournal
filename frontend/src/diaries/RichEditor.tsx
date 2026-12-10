import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type PointerEvent, type InputHTMLAttributes } from 'react'
import { EditorContent, NodeViewWrapper, ReactNodeViewRenderer, useEditor, type NodeViewProps } from '@tiptap/react'
import { Node, mergeAttributes } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import AddLocationAltOutlinedIcon from '@mui/icons-material/AddLocationAltOutlined'
import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined'
import DragIndicatorIcon from '@mui/icons-material/DragIndicator'
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined'
import OpenInFullIcon from '@mui/icons-material/OpenInFull'
import FormatBoldIcon from '@mui/icons-material/FormatBold'
import FormatItalicIcon from '@mui/icons-material/FormatItalic'
import FormatListBulletedIcon from '@mui/icons-material/FormatListBulleted'
import FormatListNumberedIcon from '@mui/icons-material/FormatListNumbered'
import FormatQuoteIcon from '@mui/icons-material/FormatQuote'
import InsertLinkIcon from '@mui/icons-material/InsertLink'
import NotesIcon from '@mui/icons-material/Notes'
import RedoIcon from '@mui/icons-material/Redo'
import UndoIcon from '@mui/icons-material/Undo'
import { api } from '../api'
import { Dialog } from '../components/Dialog'
import type { DocNode } from './types'
import { safeUrl } from './rules'
import styles from './Diaries.module.css'
import forms from '../trips/Trips.module.css'

// Let the native input own the caret and the IME's uncommitted composition.
// Only actual attribute changes (including editor undo) should rewrite its value.
function CardInput({ value, onCommit, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: string; onCommit: (value: string) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const composing = useRef(false)
  const committed = useRef(value)
  useLayoutEffect(() => {
    committed.current = value
    if (input.current && !composing.current && input.current.value !== value) input.current.value = value
  }, [value])
  const commit = (text: string) => {
    if (committed.current === text) return
    committed.current = text
    onCommit(text)
  }
  return <input {...props} ref={input}
    onCompositionStart={() => { composing.current = true }}
    onCompositionEnd={(event) => { composing.current = false; commit(event.currentTarget.value) }}
    onInput={(event) => { if (!composing.current) commit(event.currentTarget.value) }}
    onBlur={(event) => { composing.current = false; commit(event.currentTarget.value) }} />
}

const DEFAULT_PHOTO_WIDTH = 640
const MIN_PHOTO_WIDTH = 160
const MAX_PHOTO_WIDTH = 960

function DiaryPhoto({ node, editor, updateAttributes, actions }: Pick<NodeViewProps, 'node' | 'editor' | 'updateAttributes'> & { actions: ReactNode }) {
  const { mediaId, caption, width } = node.attrs
  const figure = useRef<HTMLElement>(null)
  const gesture = useRef<{ id: number; x: number; y: number; width: number; aspect: number } | null>(null)
  const [preview, setPreview] = useState<number | null>(null)
  const [available, setAvailable] = useState(MAX_PHOTO_WIDTH)
  useLayoutEffect(() => {
    const container = figure.current?.parentElement
    if (!editor.isEditable || !container) return
    const measure = () => setAvailable(Math.min(MAX_PHOTO_WIDTH, container.clientWidth))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(container)
    return () => observer.disconnect()
  }, [editor.isEditable])

  const displayed = Math.min(preview ?? width, available)
  const clamp = (size: number) => Math.min(available, Math.max(MIN_PHOTO_WIDTH, Math.round(size)))
  const dragWidth = (event: PointerEvent<HTMLButtonElement>) => {
    const start = gesture.current
    if (!start || start.id !== event.pointerId) return null
    // The frame is centred, so its right edge travels half the width change.
    const horizontal = 2 * (event.clientX - start.x)
    const vertical = (event.clientY - start.y) * start.aspect
    return clamp(start.width + (Math.abs(horizontal) >= Math.abs(vertical) ? horizontal : vertical))
  }
  const cancel = () => { gesture.current = null; setPreview(null) }
  return <figure ref={figure} className={styles.photoCard} style={{ width: preview ?? width }}>
    {actions}
    <div className={styles.photoSurface}>
      <img src={`/media/${mediaId}`} alt={caption || '旅行照片'} draggable={false} />
      {editor.isEditable && <button type="button" className={styles.resizeCorner} role="slider" aria-label="图片宽度"
        aria-valuemin={Math.min(available, MIN_PHOTO_WIDTH)} aria-valuemax={available} aria-valuenow={displayed}
        aria-valuetext={`${displayed} 像素`} title="拖动等比缩放，或使用方向键" disabled={available <= MIN_PHOTO_WIDTH}
        onPointerDown={(event) => {
          if (event.button !== 0 || !event.isPrimary || !figure.current) return
          event.preventDefault()
          const img = figure.current.querySelector('img')!
          gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, width: figure.current.offsetWidth,
            aspect: img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1 }
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerMove={(event) => { const size = dragWidth(event); if (size !== null) setPreview(size) }}
        onPointerUp={(event) => {
          const size = dragWidth(event)
          if (size === null) return
          if (size !== gesture.current?.width) updateAttributes({ width: size })
          cancel()
        }}
        onLostPointerCapture={cancel} onPointerCancel={cancel}
        onKeyDown={(event) => {
          const sizes: Record<string, number> = { ArrowRight: displayed + 8, ArrowUp: displayed + 8,
            ArrowLeft: displayed - 8, ArrowDown: displayed - 8, Home: MIN_PHOTO_WIDTH, End: available }
          if (!(event.key in sizes)) return
          event.preventDefault()
          updateAttributes({ width: clamp(sizes[event.key]) })
        }}><OpenInFullIcon /></button>}
    </div>
    {editor.isEditable ? <CardInput aria-label="图片说明" placeholder="为这张照片写一句说明…" maxLength={2000}
      value={caption} onCommit={(text) => updateAttributes({ caption: text })} /> : caption && <figcaption>{caption}</figcaption>}
  </figure>
}

function CardNode({ node, editor, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const image = node.type.name === 'image'
  const attrs = node.attrs
  const editable = editor.isEditable
  const actions = editable && <>
    <span className={styles.cardDrag} data-drag-handle draggable="true" title="拖动调整顺序"><DragIndicatorIcon /></span>
    <button className={styles.cardRemove} type="button" onClick={deleteNode} title="移除" aria-label={image ? '移除图片' : '移除地点卡片'}><DeleteOutlinedIcon /></button>
  </>
  return <NodeViewWrapper className={`${styles.embedded} ${selected && editable ? styles.selected : ''}`} contentEditable={false}>
    {image ? <DiaryPhoto node={node} editor={editor} updateAttributes={updateAttributes} actions={actions} /> : <div className={styles.roadSign}>
      {actions}
      {editable ? <>
        <CardInput className={styles.signName} aria-label="地点名称" placeholder="地点名称" maxLength={200}
          value={attrs.name} onCommit={(name) => updateAttributes({ name })} />
        <CardInput aria-label="地址说明" placeholder="地址说明" maxLength={2000}
          value={attrs.address} onCommit={(address) => updateAttributes({ address })} />
        <CardInput className={styles.signLink} type="url" aria-label="地图链接" placeholder="地图链接（可留空）" maxLength={4096}
          value={attrs.mapUrl ?? ''} onCommit={(mapUrl) => updateAttributes({ mapUrl })} />
        {!!attrs.mapUrl && !safeUrl(attrs.mapUrl) && <small role="alert">地图链接须以 http:// 或 https:// 开头</small>}
      </> : <>
        <h3 className={styles.signName}>{attrs.name}</h3>
        {attrs.address && <p>{attrs.address}</p>}
        {safeUrl(attrs.mapUrl) && <a className={styles.signLink} href={attrs.mapUrl} target="_blank" rel="noopener noreferrer">在外部地图查看 ↗</a>}
      </>}
    </div>}
  </NodeViewWrapper>
}

const ImageNode = Node.create({
  name: 'image', group: 'block', atom: true, draggable: true,
  addAttributes() { return { mediaId: { default: null }, caption: { default: '' }, width: { default: DEFAULT_PHOTO_WIDTH } } },
  parseHTML() { return [{ tag: 'figure[data-media-id]', getAttrs: (element) => {
    const width = Number(element.getAttribute('data-width'))
    return { mediaId: Number(element.getAttribute('data-media-id')), caption: element.querySelector('figcaption')?.textContent || '',
      width: Number.isInteger(width) && width >= MIN_PHOTO_WIDTH && width <= MAX_PHOTO_WIDTH ? width : DEFAULT_PHOTO_WIDTH }
  } }] },
  renderHTML({ node }) { return ['figure', { 'data-media-id': node.attrs.mediaId, 'data-width': node.attrs.width }, ['img', { src: `/media/${node.attrs.mediaId}`, alt: node.attrs.caption }], ['figcaption', {}, node.attrs.caption]] },
  addNodeView() { return ReactNodeViewRenderer(CardNode) },
})
const PlaceNode = Node.create({
  name: 'placeCard', group: 'block', atom: true, draggable: true,
  addAttributes() { return { name: { default: '' }, address: { default: '' }, mapUrl: { default: '' } } },
  parseHTML() { return [{ tag: 'aside[data-place-card]' }] },
  renderHTML({ HTMLAttributes }) { return ['aside', mergeAttributes(HTMLAttributes, { 'data-place-card': '' })] },
  addNodeView() { return ReactNodeViewRenderer(CardNode) },
})

const extensions = [StarterKit.configure({ heading: { levels: [1, 2] }, code: false, codeBlock: false, strike: false, underline: false, horizontalRule: false,
  link: { openOnClick: false, protocols: ['http', 'https'], isAllowedUri: (url) => safeUrl(url), HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer' } },
}), ImageNode, PlaceNode]

type Upload = { id: number; file: File; error: string; busy: boolean }

export function RichEditor({ initial, editable = true, onChange, onPending }: {
  initial: DocNode; editable?: boolean; onChange?: (body: DocNode) => void; onPending?: (count: number) => void;
}) {
  const changes = useRef(onChange); changes.current = onChange
  const pending = useRef(onPending); pending.current = onPending
  const alive = useRef(true)
  const [uploads, setUploads] = useState<Upload[]>([])
  const sequence = useRef(0)
  const [link, setLink] = useState<string | null>(null)
  const editor = useEditor({ extensions, content: initial, editable, shouldRerenderOnTransaction: true,
    editorProps: { attributes: { class: styles.prose, 'aria-label': editable ? '日记正文' : '日记阅读正文', role: 'textbox', 'aria-multiline': 'true' } },
    onUpdate: ({ editor }) => changes.current?.(editor.getJSON() as DocNode),
  }, [])
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  useEffect(() => { pending.current?.(uploads.length) }, [uploads])

  const upload = async (item: Upload) => {
    setUploads((all) => all.map((u) => u.id === item.id ? { ...u, busy: true, error: '' } : u))
    try {
      if (!/\.(jpe?g|png|webp)$/i.test(item.file.name) || !['image/jpeg', 'image/png', 'image/webp'].includes(item.file.type)) throw new Error('仅支持 JPEG、PNG、WebP；不支持 HEIC、SVG 或视频。')
      if (item.file.size > 10 * 1024 * 1024) throw new Error('单张图片不能超过 10 MiB。')
      const data = new FormData(); data.append('file', item.file)
      const result = await api<{ id: number }>('/media', { method: 'POST', body: data })
      if (!alive.current || !editor || editor.isDestroyed) return
      editor.chain().focus().insertContent([{ type: 'image', attrs: { mediaId: result.id, caption: '' } }, { type: 'paragraph' }]).run()
      setUploads((all) => all.filter((u) => u.id !== item.id))
    } catch (failure) {
      if (alive.current) setUploads((all) => all.map((u) => u.id === item.id ? { ...u, busy: false, error: failure instanceof Error ? failure.message : '上传失败' } : u))
    }
  }

  if (!editor) return <p role="status">正在打开编辑器…</p>
  return <div className={styles.richEditor}>
    {editable && <div className={styles.toolbar} role="toolbar" aria-label="正文格式">
      <button type="button" aria-label="正文" title="正文" aria-pressed={editor.isActive('paragraph')} onClick={() => editor.chain().focus().setParagraph().run()}><NotesIcon /></button>
      <button type="button" aria-label="大标题" title="大标题" aria-pressed={editor.isActive('heading', { level: 1 })} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}><span className={styles.glyph}>H1</span></button>
      <button type="button" aria-label="小标题" title="小标题" aria-pressed={editor.isActive('heading', { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}><span className={styles.glyph}>H2</span></button>
      <span className={styles.toolSep} aria-hidden="true" />
      <button type="button" aria-label="加粗" title="加粗" aria-pressed={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}><FormatBoldIcon /></button>
      <button type="button" aria-label="斜体" title="斜体" aria-pressed={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}><FormatItalicIcon /></button>
      <span className={styles.toolSep} aria-hidden="true" />
      <button type="button" aria-label="引用" title="引用" aria-pressed={editor.isActive('blockquote')} onClick={() => editor.chain().focus().toggleBlockquote().run()}><FormatQuoteIcon /></button>
      <button type="button" aria-label="无序列表" title="无序列表" aria-pressed={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()}><FormatListBulletedIcon /></button>
      <button type="button" aria-label="有序列表" title="有序列表" aria-pressed={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()}><FormatListNumberedIcon /></button>
      <span className={styles.toolSep} aria-hidden="true" />
      <button type="button" aria-label="链接" title="链接" onClick={() => setLink(editor.getAttributes('link').href || '')}><InsertLinkIcon /></button>
      <label className={styles.uploadButton} title="插入图片"><AddPhotoAlternateOutlinedIcon /><input aria-label="上传图片" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={async (event) => {
        const batch = Array.from(event.target.files || []).map((file) => ({ id: sequence.current++, file, busy: true, error: '' }))
        event.target.value = ''; setUploads((all) => [...all, ...batch])
        for (const item of batch) { if (!alive.current) break; await upload(item) }
      }} /></label>
      <button type="button" aria-label="插入地点卡片" title="插入地点卡片" onClick={() => editor.chain().focus().insertContent([{ type: 'placeCard', attrs: { name: '新地点', address: '', mapUrl: '' } }, { type: 'paragraph' }]).run()}><AddLocationAltOutlinedIcon /></button>
      <span className={styles.toolSep} aria-hidden="true" />
      <button type="button" aria-label="撤销" title="撤销" disabled={!editor.can().undo()} onClick={() => editor.chain().focus().undo().run()}><UndoIcon /></button>
      <button type="button" aria-label="重做" title="重做" disabled={!editor.can().redo()} onClick={() => editor.chain().focus().redo().run()}><RedoIcon /></button>
    </div>}
    {uploads.length > 0 && <ul className={styles.uploads} aria-label="上传队列">{uploads.map((item) => <li key={item.id}>
      <span>{item.file.name} · {item.busy ? '等待或上传中…' : item.error}</span>
      {!item.busy && <><button type="button" onClick={() => upload(item)}>重试</button><button type="button" onClick={() => setUploads((all) => all.filter((u) => u.id !== item.id))}>移除失败项</button></>}
    </li>)}</ul>}
    <EditorContent editor={editor} />
    {link !== null && <Dialog title="设置正文链接" onClose={() => setLink(null)}>
      <form onSubmit={(event) => { event.preventDefault(); if (link && !safeUrl(link)) return; const chain = editor.chain().focus().extendMarkRange('link'); link ? chain.setLink({ href: link }).run() : chain.unsetLink().run(); setLink(null) }}>
        <div className={forms.fieldset}><label>链接地址<input type="url" value={link} placeholder="https://…（留空移除链接）" onChange={(e) => setLink(e.target.value)} /></label></div>
        <footer className={forms.formActions}><button type="button" onClick={() => setLink(null)}>取消</button><button className={forms.primary} disabled={!!link && !safeUrl(link)}>确定</button></footer>
      </form>
    </Dialog>}
  </div>
}
