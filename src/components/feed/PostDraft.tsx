import { createContext, useState, type PropsWithChildren } from 'react';
import type { MentionedBook } from './Composer';

type PostDraft = {
  title?: string;
  preview?: string;
  showPreview?: boolean;
  books?: MentionedBook[];
  cover?: File;
  nodes?: ChildNode[];
};

export const PostDraftContext = createContext<PostDraft | undefined>(undefined);

export function PostDraftProvider({ children }: PropsWithChildren) {
  const [draft] = useState<PostDraft>({});

  return <PostDraftContext.Provider value={draft}>{children}</PostDraftContext.Provider>;
}
