export type DocNode = { type: string; attrs?: Record<string, unknown>; text?: string; marks?: { type: string; attrs?: Record<string, unknown> }[]; content?: DocNode[] }
export type DiaryInput = { title: string; start_date: string; end_date: string; stay_ids: number[]; starred: boolean; body: DocNode }
export type Diary = DiaryInput & { id: number; trip_id: number; word_count: number; has_content: boolean; summary: string; cover_url: string | null; created_at: string; updated_at: string }
