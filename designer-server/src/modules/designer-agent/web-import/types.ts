export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface ExtractedElement {
  index: number;
  role:
    | 'box'
    | 'text'
    | 'input'
    | 'checkbox'
    | 'radio'
    | 'button'
    | 'select'
    | 'image'
    | 'icon';
  rect: Box;
  name: string;
  text: string;
  style: Record<string, string>;
  inputType?: string;
  placeholder?: string;
  icon?: string;
  checked?: boolean;
  controlSize?: number;
  options?: { label: string; value: string }[];
  assetUrl?: string;
}
export interface Extraction {
  root: Box;
  elements: ExtractedElement[];
  notes: string[];
}
export interface ImportArgs {
  url?: string;
  html?: string;
  selector: string;
  viewport: { width: number; height: number };
  fit?: 'scale' | 'center' | 'none';
  region?: Box;
}
