export type LegalDocumentKey = 'terms' | 'privacy'

export interface LegalSection {
  id: string
  title: string
  paragraphs: string[]
  items?: string[]
}

export interface LegalDocumentContent {
  intro: string
  sections: LegalSection[]
}
