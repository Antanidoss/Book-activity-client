import { PayloadAction, createSlice } from '@reduxjs/toolkit';
import { CurrentUserType } from 'common';

export type InitialUserStateType = {
  currentUser: CurrentUserType | null;
  isAuthenticated: boolean;
};

const initialState: InitialUserStateType = {
  currentUser: null,
  isAuthenticated: false,
};

export const userSlice = createSlice({
  name: 'activeBook',
  initialState,
  reducers: {
    setCurrentUser: (state, action: PayloadAction<CurrentUserType>) => {
      state.currentUser = action.payload;
      state.isAuthenticated = state.currentUser !== null;
    },
    updateCurrentUserAvatar: (
      state,
      action: PayloadAction<{ id: string; avatarImage: string }>,
    ) => {
      if (state.currentUser?.id === action.payload.id)
        state.currentUser.avatarImage = action.payload.avatarImage;
    },
    updateCurrentUserName: (state, action: PayloadAction<{ id: string; userName: string }>) => {
      if (state.currentUser?.id === action.payload.id)
        state.currentUser.userName = action.payload.userName;
    },
    clearCurrentUser: (state) => {
      state.currentUser = null;
      state.isAuthenticated = false;
    },
  },
});

export const { setCurrentUser, updateCurrentUserAvatar, updateCurrentUserName, clearCurrentUser } =
  userSlice.actions;

export default userSlice.reducer;
