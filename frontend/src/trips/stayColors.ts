export const STAY_COLORS = [
  { value: 'pink', label: '粉', background: '#ead3dc', border: '#ae7e91', text: '#664552' },
  { value: 'purple', label: '紫', background: '#dfd8ed', border: '#9380b0', text: '#554568' },
  { value: 'blue', label: '蓝', background: '#d8e4f3', border: '#7f9cbd', text: '#405974' },
  { value: 'yellow', label: '黄', background: '#eee5bd', border: '#b3a05d', text: '#66582d' },
  { value: 'green', label: '绿', background: '#dbe5d5', border: '#88a17b', text: '#455c3c' },
  { value: 'orange', label: '橙', background: '#f0ddcb', border: '#bd9670', text: '#765234' },
] as const

export type StayColor = typeof STAY_COLORS[number]['value']
