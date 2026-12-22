import { Tag } from 'antd';
import { ROUT_PAGE_NAME } from 'common';
import { Link } from 'react-router-dom';
import styles from './TopicTags.module.css';

export default function TopicTags({ tags }: { tags: string[] }) {
  return (
    <div className={styles.topics}>
      {tags.map((tag) => (
        <Link key={tag} to={`${ROUT_PAGE_NAME.ALL_BOOKS}?${new URLSearchParams({ tag })}`}>
          <Tag className={styles.tag}>{tag}</Tag>
        </Link>
      ))}
    </div>
  );
}
