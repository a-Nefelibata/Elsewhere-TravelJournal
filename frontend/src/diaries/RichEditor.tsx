import { useEffect, useRef, useState } from 'react'
import { EditorContent, NodeViewWrapper, ReactNodeViewRenderer, useEditor, type NodeViewProps, type Editor } from '@tiptap/react'
import { Node, mergeAttributes } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import AddLocationAltOutlinedIcon from '@mui/icons-material/AddLocationAltOutlined'
import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined'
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
import { moveBlock, safeUrl } from './rules'
import styles from './Diaries.module.css'
import forms from '../trips/Trips.module.css'

function moveNode(editor: Editor, position: number, direction: number) {
  const { doc, tr } = editor.state
  const resolved = doc.resolve(position)
  const index = resolved.index()
  const parent = resolved.parent
  if (index + direction < 0 || index + direction >= parent.childCount) return
  const blocks = moveBlock(parent.content.toJSON() as DocNode[], index, direction)
  editor.view.dispatch(tr.replaceWith(resolved.start(), resolved.start() + parent.content.size, blocks.map((block) => editor.schema.nodeFromJSON(block))).scrollIntoView())
  editor.commands.focus()
}

function CardNode({ node, editor, getPos, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const image = node.type.name === 'image'
  const attrs = node.attrs
  return <NodeViewWrapper className={`${styles.embedded} ${image ? styles.photoCard : styles.postcard} ${selected ? styles.selected : ''}`} contentEditable={false}>
    {editor.isEditable && <div className={styles.nodeActions}>
      <span data-drag-handle draggable="true" role="button" tabIndex={0} aria-label="拖动卡片" title="拖动可调整顺序；也可用上移、下移">⠿</span>
      <span>{image ? '图片' : '地点卡片'}</span>
      <button type="button" onClick={() => { const pos = getPos(); if (pos !== undefined) moveNode(editor, pos, -1) }}>上移</button>
      <button type="button" onClick={() => { const pos = getPos(); if (pos !== undefined) moveNode(editor, pos, 1) }}>下移</button>
      <button type="button" onClick={deleteNode}>移除</button>
    </div>}
    {image ? <figure><img src={`/media/${attrs.mediaId}`} alt={attrs.caption || '旅行照片'} draggable={false} />
      {editor.isEditable ? <input aria-label="图片说明" placeholder="为这张照片写一句说明…" maxLength={2000} value={attrs.caption} onChange={(e) => updateAttributes({ caption: e.target.value })} /> : attrs.caption && <figcaption>{attrs.caption}</figcaption>}
    </figure> : <div className={styles.place}>
      <div className={styles.placeBody}>
        {editor.isEditable ? <>
          <label>地点名称<input value={attrs.name} maxLength={200} onChange={(e) => updateAttributes({ name: e.target.value })} /></label>
          <label>地址说明<input value={attrs.address} maxLength={2000} onChange={(e) => updateAttributes({ address: e.target.value })} /></label>
          <label>地图链接<input type="url" placeholder="https://…（可留空）" value={attrs.mapUrl} onChange={(e) => updateAttributes({ mapUrl: e.target.value })} /></label>
          {!!attrs.mapUrl && !safeUrl(attrs.mapUrl) && <p role="alert">地图链接须以 http:// 或 https:// 开头</p>}
        </> : <><h3>⌖ {attrs.name}</h3>{attrs.address && <p>{attrs.address}</p>}{safeUrl(attrs.mapUrl) && <a href={attrs.mapUrl} target="_blank" rel="noopener noreferrer">在外部地图查看 ↗</a>}</>}
      </div>
      <span className={styles.stamp} aria-hidden="true" />
    </div>}
  </NodeViewWrapper>
}

const ImageNode = Node.create({
  name: 'image', group: 'block', atom: true, draggable: true,
  addAttributes() { return { mediaId: { default: null }, caption: { default: '' } } },
  parseHTML() { return [{ tag: 'figure[data-media-id]', getAttrs: (element) => ({ mediaId: Number(element.getAttribute('data-media-id')), caption: element.querySelector('figcaption')?.textContent || '' }) }] },
  renderHTML({ node }) { return ['figure', { 'data-media-id': node.attrs.mediaId }, ['img', { src: `/media/${node.attrs.mediaId}`, alt: node.attrs.caption }], ['figcaption', {}, node.attrs.caption]] },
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
