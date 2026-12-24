import { translate } from 'app/language';
import { Button, Modal, Rate, Space, Typography } from 'antd';
import TextArea from 'antd/es/input/TextArea';
import React, { ReactNode, useEffect, useState } from 'react';
import { DislikeTwoTone, LikeTwoTone } from '@ant-design/icons';
import {
  GetBookOpinionByUserId,
  GetBookOpinionByUserIdItem,
  GET_BOOK_OPINION_BY_USER_ID,
} from 'query';
import { useLazyQuery } from '@apollo/client';
import { userSelectors, useAppSelector } from 'store';
import { CustomSpin } from 'commonComponents';
import ReviewActions from '../ReviewActions';

const { Paragraph } = Typography;

const BookOpinionView: React.FC<{
  bookId: string;
  trigger?: ReactNode;
  onClose?: () => void;
  onChanged?: () => void;
}> = ({ bookId, trigger, onClose, onChanged }) => {
  const [isModalVisible, setIsModalVisible] = useState(!!onClose);
  const [bookOpinion, setBookOpinion] = useState<GetBookOpinionByUserIdItem>();
  const [loading, setLoading] = useState(bookOpinion === undefined);
  const [error, setError] = useState(false);

  const userId = useAppSelector(userSelectors.userId);

  const [getBookOpinion] = useLazyQuery<GetBookOpinionByUserId>(GET_BOOK_OPINION_BY_USER_ID, {
    fetchPolicy: 'network-only',
  });

  useEffect(() => {
    if (isModalVisible && userId) {
      let active = true;
      setLoading(true);
      setError(false);
      getBookOpinion({ variables: { bookId, userId } })
        .then((res) => {
          if (!active) return;
          const opinion = res.data?.bookOpinions.items[0];
          if (res.error || !opinion) setError(true);
          else setBookOpinion(opinion);
        })
        .catch(() => {
          if (active) setError(true);
        })
        .finally(() => {
          if (active) setLoading(false);
        });

      return () => {
        active = false;
      };
    }
  }, [getBookOpinion, isModalVisible, bookId, userId]);

  const handleCancel = () => {
    setIsModalVisible(false);
    onClose?.();
  };

  const showModal = () => {
    setIsModalVisible(true);
  };

  return (
    <>
      {trigger && <span onClick={showModal}>{trigger}</span>}
      <Modal
        title={translate('Book opinion')}
        open={isModalVisible}
        onCancel={handleCancel}
        footer={[
          <Button key="back" onClick={handleCancel}>
            {translate('Cancel')}
          </Button>,
        ]}
      >
        {!userId ? (
          <p role="alert">{translate('Could not load review.')}</p>
        ) : loading ? (
          <CustomSpin loading={loading} />
        ) : error ? (
          <p role="alert">{translate('Could not load review.')}</p>
        ) : (
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <Paragraph style={{ marginBottom: 0 }}>
                {translate('Review details for your current reading account.')}
              </Paragraph>
              {bookOpinion && onChanged && (
                <ReviewActions
                  review={bookOpinion}
                  onChanged={() => {
                    handleCancel();
                    onChanged();
                  }}
                />
              )}
            </div>
            {bookOpinion?.description && (
              <TextArea
                value={bookOpinion.description}
                rows={10}
                readOnly
                autoSize
                style={{ maxHeight: '700px' }}
              />
            )}
            <div>
              <Rate value={bookOpinion?.grade} allowHalf disabled={true} />
              <Button style={{ marginLeft: '20px' }} disabled>
                <LikeTwoTone /> {bookOpinion?.likesCount}
              </Button>
              <Button disabled>
                <DislikeTwoTone /> {bookOpinion?.dislikesCount}
              </Button>
            </div>
          </Space>
        )}
      </Modal>
    </>
  );
};

export default BookOpinionView;
