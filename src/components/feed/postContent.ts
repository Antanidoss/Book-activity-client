export type InlinePart = (
  | { text: string; imageIndex?: never }
  | { imageIndex: number; text?: never }
) & {
  bold?: boolean;
  italic?: boolean;
  heading?: boolean;
  quote?: boolean;
};

export type ListPart = { list: 'ordered' | 'bullet'; items: Part[][] };
export type Part = InlinePart | ListPart;
