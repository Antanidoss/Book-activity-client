import { createContext, useState, type PropsWithChildren } from 'react';
import type { MentionedBook } from './Composer';

type PostDraft = {
  revision: number;
  title?: string;
  preview?: string;
  showPreview?: boolean;
  books?: MentionedBook[];
  cover?: File;
  nodes?: ChildNode[];
};

type DraftSession = {
  draft: PostDraft;
  publishing: boolean;
  setPublishing: (value: boolean) => void;
  clear: () => void;
};

export const PostDraftContext = createContext<DraftSession | undefined>(undefined);

export function PostDraftProvider({ children }: PropsWithChildren) {
  const [draft, setDraft] = useState<PostDraft>({ revision: 0 });
  const [publishing, setPublishing] = useState(false);
  const clear = () => setDraft({ revision: draft.revision + 1 });

  return (
    <PostDraftContext.Provider value={{ draft, publishing, setPublishing, clear }}>
      {children}
    </PostDraftContext.Provider>
  );
}
