import { Pagination, PaginationProps } from 'antd';
import { scrollToBookList } from 'commonComponents/BookListLayout';
import { bookSelectors, updateBookAnchor, useAppDispatch, useAppSelector } from 'store';

const BookPagination = ({ current, pageSize }: { current: number; pageSize: number }) => {
  const dispatch = useAppDispatch();
  const totalBookCount = useAppSelector(bookSelectors.totalCount);

  const onPaginationChange: PaginationProps['onChange'] = (page) => {
    dispatch(updateBookAnchor((page - 1) * pageSize));
    scrollToBookList();
  };

  return (
    <Pagination
      hideOnSinglePage
      style={{ display: 'flex', justifyContent: 'center', marginTop: '8px', marginBottom: '12px' }}
      current={current}
      total={totalBookCount}
      pageSize={pageSize}
      showSizeChanger={false}
      onChange={onPaginationChange}
    />
  );
};

export default BookPagination;
