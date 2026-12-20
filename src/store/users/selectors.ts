import { RootState } from '../redux-store';

export const userSelectors = {
  isAuthenticated: (state: RootState) => {
    return state.users.isAuthenticated;
  },
  userId: (state: RootState) => {
    return state.users.currentUser?.id;
  },
  curUser: (state: RootState) => {
    return state.users.currentUser;
  },
};
