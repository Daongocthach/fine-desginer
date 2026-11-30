/**
 * Shared look of the system list tables (projects, users, roles), modelled on the projects table.
 * Use inside a `.projects-ui` page: `<div className={listTable.container}><div className={listTable.scroll}><Table …>`.
 */
export const listTable = {
  /** Rounded card around the table and its pagination. */
  container: 'flex min-h-0 flex-col overflow-hidden rounded-xl border border-pj-border bg-pj-surface shadow-pj-xs',
  /** Scroll area between the card and the table. */
  scroll: 'min-h-0 overflow-auto scrollbar-visible',
  /** `wrapperClassName` of `<Table>`. */
  wrapper: 'h-auto flex-none rounded-none border-0 bg-pj-surface scrollbar-visible',
  table: 'w-full border-separate border-spacing-0 text-left',
  header: 'sticky top-0 z-20 [&_tr]:border-0',
  headRow: 'border-0 hover:bg-transparent [&>th]:border-b [&>th]:border-pj-border',
  head: 'h-auto bg-pj-surface px-4 py-3 text-pj-body font-medium normal-case tracking-normal text-pj-fg-2 whitespace-nowrap',
  body: 'divide-y-0',
  row: 'group border-0 transition-colors hover:bg-pj-row-hover [&>td]:border-b [&>td]:border-pj-divider last:[&>td]:border-b-0',
  /** Fixed row height so every list table has the same rhythm, whatever the content. */
  cell: 'h-14 px-4 py-2 text-xs',
  /** Avatar / thumbnail size in a row (users, project icon, member avatars). */
  avatar: 'size-8',
  /** Primary text of a row (name). */
  title: 'truncate text-pj-body font-medium leading-tight text-pj-fg',
  /** Secondary line under the title (code, username). */
  subtitle: 'mt-0.5 truncate text-2xs text-pj-muted',
} as const
