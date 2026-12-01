# Book Activity Client

Frontend for a social reading app where users can browse books, track active reading, write notes, and follow other readers.

## Stack

- React 18
- TypeScript
- Vite
- Ant Design
- Redux Toolkit
- Apollo Client

## Development

1. Install dependencies with `npm install`
2. Set `VITE_SERVER_ADDRESS` in `.env`
3. Start the app with `npm run start`
4. Build production assets with `npm run build`

## Notes

- The catalogue uses a compact book shelf: two columns on phones, three on tablets and four to five on wide screens. Covers remain fully visible; titles use up to two lines with the full title available on the link. Each book shows one numeric rating, its rating count, and the existing add/sign-in action or an “In your books” status. Cover and title links open the book details.

- Authentication uses the API's HTTPS-only HttpOnly cookie; JWT/localStorage credentials are no longer used. Deploy the matching client and server together and sign in again after upgrading.
- Set the server's `ClientAddress` to the exact frontend origin. The browser sends the required `Origin` header automatically. Prefer HTTPS on the same site for SPA and API to avoid third-party-cookie restrictions.
- Registration redirects to sign-in. `Remember me` gives a fixed 7-day session; otherwise it lasts 30 minutes. “Sign out on all devices” revokes all sessions and clears local user state and Apollo cache.
- Run `npm test` and `npm run build` to verify changes.

- The project was migrated away from Create React App / CRACO to Vite.
- Path aliases are resolved through `tsconfig.json` and `vite-tsconfig-paths`.

GitHub Actions runs `npm test` on every push and on pull requests targeting `master`.
