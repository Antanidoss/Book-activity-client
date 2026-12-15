import { ROUT_PAGE_NAME } from 'common';
import { useLocation, useNavigate } from 'react-router-dom';

export function useLoginRedirect() {
  const navigate = useNavigate();
  const { pathname, search, hash } = useLocation();

  return () =>
    navigate(ROUT_PAGE_NAME.USER_LOGIN, { state: { returnTo: pathname + search + hash } });
}
