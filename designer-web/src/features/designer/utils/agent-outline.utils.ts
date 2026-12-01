/** The server writes outlines as "Dàn ý: <title>" followed by numbered regions. */
const OUTLINE_PREFIX = 'Dàn ý: '

/** Whether an assistant message is an outline waiting for approval. */
export function isAgentOutline(content: string | undefined | null) {
  return !!content && content.startsWith(OUTLINE_PREFIX) && /\n1\. /.test(content)
}
