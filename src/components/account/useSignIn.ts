import { userApi } from 'api';
import { setCurrentUser, useAppDispatch } from 'store';
import { setTourStatus } from 'app/libraryTour';

export function useSignIn() {
  const dispatch = useAppDispatch();

  return async (email: string, password: string, rememberMe: boolean, registeredName?: string) => {
    const response = await userApi.auth(email, password, rememberMe);
    if (!response.success) return false;
    const { userName, userId, avatarImage, roles } = response.result;
    if (registeredName && registeredName === userName) setTourStatus(userId, 'pending');

    dispatch(
      setCurrentUser({
        userName,
        id: userId,
        avatarImage,
        roles,
        email: response.result.email,
        hasPassword: true,
        isDemo: response.result.isDemo,
      }),
    );

    return true;
  };
}
