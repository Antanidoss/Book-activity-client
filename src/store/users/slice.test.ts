import { describe, expect, it } from 'vitest';
import { updateCurrentUserAvatar, updateCurrentUserName, userSlice } from './slice';

describe('late avatar updates', () => {
  it('does not restore a logged out user or overwrite another session', () => {
    const update = updateCurrentUserAvatar;
    const original = userSlice.reducer(
      undefined,
      userSlice.actions.setCurrentUser({
        id: 'one',
        userName: 'One',
        avatarImage: null,
        roles: [],
      }),
    );
    const loggedOut = userSlice.reducer(original, userSlice.actions.clearCurrentUser());
    expect(
      userSlice.reducer(loggedOut, update({ id: 'one', avatarImage: 'image' })).currentUser,
    ).toBeNull();
    const other = userSlice.reducer(
      original,
      userSlice.actions.setCurrentUser({
        id: 'two',
        userName: 'Two',
        avatarImage: null,
        roles: [],
      }),
    );
    expect(
      userSlice.reducer(other, update({ id: 'one', avatarImage: 'image' })).currentUser?.id,
    ).toBe('two');
    expect(
      userSlice.reducer(original, update({ id: 'one', avatarImage: 'image' })).currentUser
        ?.avatarImage,
    ).toBe('image');
  });
});

it('ignores a delayed name update after logout or an account change', () => {
  const original = userSlice.reducer(
    undefined,
    userSlice.actions.setCurrentUser({ id: 'one', userName: 'One', avatarImage: null, roles: [] }),
  );
  const loggedOut = userSlice.reducer(original, userSlice.actions.clearCurrentUser());
  expect(
    userSlice.reducer(loggedOut, updateCurrentUserName({ id: 'one', userName: 'Changed' }))
      .currentUser,
  ).toBeNull();
  const other = userSlice.reducer(
    original,
    userSlice.actions.setCurrentUser({ id: 'two', userName: 'Two', avatarImage: null, roles: [] }),
  );
  expect(
    userSlice.reducer(other, updateCurrentUserName({ id: 'one', userName: 'Changed' })).currentUser
      ?.userName,
  ).toBe('Two');
  expect(
    userSlice.reducer(original, updateCurrentUserName({ id: 'one', userName: 'Changed' }))
      .currentUser?.userName,
  ).toBe('Changed');
});
