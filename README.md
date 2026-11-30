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

- Authentication uses the API's HTTPS-only HttpOnly cookie; JWT/localStorage credentials are no longer used. Deploy the matching client and server together and sign in again after upgrading.
- Set the server's `ClientAddress` to the exact frontend origin. The browser sends the required `Origin` header automatically. Prefer HTTPS on the same site for SPA and API to avoid third-party-cookie restrictions.
- Registration redirects to sign-in. `Remember me` gives a fixed 7-day session; otherwise it lasts 30 minutes. “Sign out on all devices” revokes all sessions and clears local user state and Apollo cache.
- Run `npm test` and `npm run build` to verify changes.

- The project was migrated away from Create React App / CRACO to Vite.
- Path aliases are resolved through `tsconfig.json` and `vite-tsconfig-paths`.
