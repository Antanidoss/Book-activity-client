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
- Run `npm run test:coverage` to measure client unit-test coverage across the source tree.
- Browser checks use Chromium at mobile and desktop sizes: run `npx playwright install chromium` once, then `npm run test:mobile`. They use mocked API responses and exercise key screens and reader controls; they do not replace testing on physical devices.

- The project was migrated away from Create React App / CRACO to Vite.
- Path aliases are resolved through `tsconfig.json` and `vite-tsconfig-paths`.

## Production container

The image installs locked dependencies, builds Vite assets, and serves `dist` with nginx on port 3000. Direct links such as `/books` and `/profile` fall back to the SPA entry point.

```powershell
docker build --build-arg VITE_SERVER_ADDRESS=https://api.example.com -t book-activity-client .
docker run --rm -p 3000:3000 book-activity-client
```

`VITE_SERVER_ADDRESS` is the API URL reachable from the user's browser, and is embedded **at build time**. Rebuild to change it; runtime `docker run -e` variables do not change the bundle. The default is `https://localhost:5001` for local development. Local `.env` files and `node_modules` are excluded from the build context. Terminate HTTPS at your deployment's reverse proxy and configure the API's `ClientAddress` for that exact frontend origin.

The existing Compose file is a legacy development stack; its HTTP backend does not satisfy the current HTTPS cookie requirements. Its client build now accepts `VITE_SERVER_ADDRESS` through build arguments (`docker compose build client`); use the workspace README to run the matching HTTPS API. Do not use the legacy stack as a production authentication setup.

CI runs `npm ci`, all client tests, the Docker production build, nginx configuration validation and an HTTP check of SPA routes. Pull requests build and check without Docker Hub credentials; only pushes to `master` publish after those checks. Set the repository variable `VITE_SERVER_ADDRESS` to the deployed API URL and secrets `DOCKER_USER_NAME` / `DOCKER_PASSWORD` for publishing.

## Reading and community updates

The readers page shows each reader's completed book count and searches by name and by the title of a completed book. Both filters apply together across all pages; a book is completed when its reading progress reaches 100%, including EPUB books without a page count. Search is applied with Enter or the search button.

Reviews, readers and notifications have page navigation. The notification badge shows the server's full count; live events refresh the current page without reconnecting the notification socket. Deleting the last active book or notification on a page moves to an existing page. Profile subscription buttons and follower counts update only after a successful request. Book details and reviews reload after writes, and reactions on different reviews can be saved concurrently without overwriting each other in the UI.

Notifications show the sender's avatar, or a default icon when the avatar or sender is unavailable.
GitHub Actions runs `npm run test:coverage` and `npm run test:mobile` on every push and on pull requests targeting `master`.
