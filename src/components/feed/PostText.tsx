import { postAssetVersion } from './postAssetVersion';
import React from 'react';
import { SERVER_ADDRESS } from 'api/instanceAxios';
import { quoteStyle } from 'components/common/quoteStyle';
import type { Part, InlinePart, ListPart } from './postContent';

type Props = {
  content: string;
  postId?: string;
  version?: string;
  imageUrls?: string[];
  ru: boolean;
};

const bodyStyle = { whiteSpace: 'pre-wrap', fontSize: 18, lineHeight: 1.6 } as const;

export default function PostText({ content, postId, version, imageUrls, ru }: Props) {
  const renderParts = (parts: Part[]): React.ReactNode => {
    const groups: (InlinePart[] | ListPart)[] = [];
    for (const part of parts) {
      if ('list' in part) {
        groups.push(part);
        continue;
      }

      const last = groups[groups.length - 1];
      if (
        Array.isArray(last) &&
        part.imageIndex == null &&
        last[0].imageIndex == null &&
        !!last[0].heading === !!part.heading &&
        !!last[0].quote === !!part.quote
      )
        last.push(part);
      else groups.push([part]);
    }

    return groups.map((chunks, index) => {
      if (!Array.isArray(chunks)) {
        const List = chunks.list === 'ordered' ? 'ol' : 'ul';

        return (
          <List key={index}>
            {chunks.items.map((item, i) => (
              <li key={i}>{renderParts(item)}</li>
            ))}
          </List>
        );
      }

      const first = chunks[0];
      if (first.imageIndex != null) {
        const src =
          imageUrls?.[first.imageIndex] ??
          (postId &&
            `${SERVER_ADDRESS ?? ''}/api/feed/posts/${postId}/images/${first.imageIndex}${postAssetVersion(version)}`);

        return src ? (
          <img
            key={index}
            className="post-illustration"
            loading="lazy"
            src={src}
            alt={`${ru ? 'Иллюстрация' : 'Illustration'} ${first.imageIndex + 1}`}
          />
        ) : (
          <React.Fragment key={index}> </React.Fragment>
        );
      }

      const text = chunks.map((p, i) => (
        <span
          key={i}
          style={{
            fontWeight: p.bold ? 'bold' : undefined,
            fontStyle: p.italic ? 'italic' : undefined,
          }}
        >
          {p.text}
        </span>
      ));

      if (first.quote)
        return (
          <blockquote key={index} style={{ ...quoteStyle, marginInline: 0 }}>
            {text}
          </blockquote>
        );

      return first.heading ? (
        <span
          key={index}
          role="heading"
          aria-level={3}
          aria-label={chunks.map((part) => part.text).join('')}
          style={{ fontSize: '1.2em', fontWeight: 'bold' }}
        >
          {text}
        </span>
      ) : (
        <span key={index}>{text}</span>
      );
    });
  };

  try {
    return (
      <div className="post-text" style={bodyStyle}>
        {renderParts(JSON.parse(content))}
      </div>
    );
  } catch {
    return (
      <p className="post-text" style={bodyStyle}>
        {content}
      </p>
    );
  }
}
