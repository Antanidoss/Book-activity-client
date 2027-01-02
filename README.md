# Book Activity Client

Frontend for a social reading app where users can browse books, track active reading, write notes, and follow other readers.

Readers can feature up to four achievement badges below their profile's follower counts. In the badge picker, clicking the × on a selected badge removes it from the preview. Save applies the selection and keeps the badge in the reader's collection.

## Telegram Login on the web

The browser shows Telegram alongside Google and Yandex ID when the API lists `Telegram` in `GET /user/external`. Configure Telegram OpenID Connect on the server only. The browser follows the API's redirect and uses HttpOnly cookies.

Linked readers return to their original page. For an unknown Telegram ID, existing readers should sign in as usual and link Telegram in Settings → Account. New readers can explicitly create an account without email or password. Opening the callback link alone never creates an account. If the temporary session expires, start sign-in again.

The Telegram row in Settings → Account keeps its bot preferences and uses browser linking when enabled. Otherwise it opens the Mini App. The Mini App always uses its own sign-in and linking flow.

## Telegram Mini App

After sign-in, reloading the Mini App keeps the current page if the server confirms the same reader. The client does not save or replay signed launch data on reload. If you reload before completing sign-in or need to link Telegram after a reload, reopen the Mini App from Telegram.

On launch, Telegram Desktop and Telegram for macOS users with Mini Apps API 8.0 or later get a fullscreen request. In fullscreen, the sidebar fits below Telegram's controls so the channel link stays visible at the bottom. If the client declines the request, the app opens in its usual window. Mobile and web clients keep their usual launch behavior.

The same reader build runs at `https://book-activity.app` in the browser and in the Main Mini App of [@BookActivityBot](https://t.me/BookActivityBot). Only a Telegram launch loads the official SDK. Keep the bot token on the API server. Deploy the API with the Telegram endpoints before this client.

Open the [Mini App](https://t.me/BookActivityBot?startapp). A linked Telegram identity signs in automatically. Otherwise the app shows only the account choice, including when opened from a shared link. New readers explicitly create a profile using Telegram without email or password. Existing readers sign in and confirm the two accounts within five minutes. Google and Yandex ID use the external browser and require a previously linked provider. Serve the SPA at `/telegram` for both the initial handoff and OAuth return. Only the protected link request goes to the browser, and only the destination goes back to Telegram. The original WebView checks the link on return and offers a manual retry. Returning readers keep their page if the cookie still belongs to the same reader. Expired sessions require a fresh launch or sign-in. Account settings allow disconnecting a provider while retaining at least one available sign-in method. In Settings → Account → Sign-in options, expand the linked Telegram row to manage bot messages. Grant write access or confirm that the bot is running, then select events, daily reminders and weekly summaries individually. Granting access alone does not subscribe you to any messages. Unlinking signs out all sessions. The Mini App uses the saved theme or starts with Telegram's theme, handles the native back button and accepts `book_<uuid>`, `post_<uuid>`, `profile_<uuid>`, `reading`, `settings` and `feed` as launch destinations. Share links contain public identifiers only.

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

The separate administrator app uses the same dependencies and API: start it with
`npm run start:admin` and open `http://localhost:3001/admin/`; build it with
`npm run build:admin` and publish `dist-admin`. Configure the server's
`AdminAddress` to this app's exact origin. On Render, set `VITE_SERVER_ADDRESS`
to `/api` at build time and rewrite `/api/*` to the existing API before the
SPA fallback. Both apps share the existing database through that API. Only
administrators can sign in to the admin app; reader accounts use the main app.
Admin sign-in uses email and password; OAuth remains available to readers.
The administrator app displays the same book icon in the browser tab as the reader app.

## Notes

- The Readers page loads personalized picks in one GraphQL request. `readerPicksPage.readers` contains one profile and avatar per reader. Cards in each section use `readerId` to show that profile alongside their own books and progress. Deploy the server with `readerPicksPage` before updating the client. Older clients can continue using `readerPicks`.

- Book DNA shows signed-in readers five segments per scale. Each known fiction trait (1–5) fills consecutive segments from the left. One trait is enough to display the panel. Unknown traits stay hidden. Nonfiction presentation highlights one position between two labels, with the middle segment indicating balance. Presentation scores come from the analysis of the work or anonymous responses from at least three readers. The analysis can use knowledge of a recognized book even without a description. Mixed books can show both presentation scales and fiction traits. Missing scales stay hidden even when older servers return nonfiction traits. Similarity by presentation (`styleMatch`) and by trait (`match`) appears below the scales on the book page only.

- Reader DNA groups favorites rated 4–5 stars by reading category. Selecting a fiction trait or a nonfiction scale shows examples from those favorites with ratings and links to the books. Each nonfiction scale shows the weighted average from books with data for that scale. A started book contributes half weight until the first completion, then full weight even when rereading. Each book counts once. If the server returns no scales, the profile still shows available interests and fiction traits.

- In My books, open impressions for a finished nonfiction book and expand the optional presentation questions. Each scale starts blank unless you already answered it. You can skip, edit or clear individual answers. Strategy versus tactics appears only for business books. The form requests personal ratings with `?adaptive=true`. It sends `ratings` when the set changes or only ratings remain after editing. An empty object clears the last rating.

- Book pages show public tags below categories, including for guests and books without DNA. GraphQL `bookTags` combines up to seven topics or genres and four formats. Each tag opens a shareable `/books?tag=…` link. The tag combines with search, category, rating and sorting, and can be removed on its own or with all filters. Only the tag is included in the URL. A reader's own DNA panel links to their interests in priority order. Missing tags or interests leave the corresponding section hidden.

- The catalogue uses a compact book shelf: two columns on phones, three on tablets and four to five on wide screens. Covers remain fully visible; titles use up to two lines with the full title available on the link. Each book shows one numeric rating, its rating count, and the existing add/sign-in action or an “In your books” status. Cover and title links open the book details.

- Authentication uses the API's HTTPS-only HttpOnly cookie; JWT/localStorage credentials are no longer used. Deploy the matching client and server together and sign in again after upgrading.
- Set the server's `ClientAddress` to the exact frontend origin. The browser sends the required `Origin` header automatically. Prefer HTTPS on the same site for SPA and API to avoid third-party-cookie restrictions.
- Registration redirects to sign-in. `Remember me` gives a fixed 7-day session; otherwise it lasts 30 minutes. “Sign out on all devices” revokes all sessions and clears local user state and Apollo cache.
- If a delayed sign-out response arrives after the session changes, the app checks the current cookie before updating the displayed account and does not navigate away from the new session.
- Expired responses from requests started before a session change cannot sign the new session out. Other tabs recheck their cookie session when notified.
- Delayed sign-in and profile-edit results are ignored after the session changes; a stale profile save cannot update favorite categories for a later session. Profile changes update the displayed name, biography and categories only while the edited profile is open.
- Run `npm run lint`, `npm run format:check`, `npm test` and `npm run build` to verify changes. ESLint checks blank lines between imports, functions, control-flow blocks and returns; run `npx eslint . --fix` to apply automatic fixes. Run `npm run format:fix` to format frontend code; Prettier targets 100 columns.
- Run `npm run test:coverage` to measure client unit-test coverage across the source tree.
- Vitest isolates test files and uses up to 20 workers. CI runs it once with coverage on Node.js 22. The production browser suite and three Playwright shards run in parallel with this job. CI caches browser binaries by OS, architecture and Playwright version. The admin build and Docker checks wait for all test jobs on pull requests and pushes to `dev` or `prod`.
- Browser checks use Chromium at mobile and desktop sizes. WebKit tests cover touch navigation in the reader and check that long names and handles wrap beside the follow button on `/users`. Run `npx playwright install chromium webkit` once, then `npm run test:mobile`. Playwright runs up to three workers, including independent reader scenarios in parallel. Use `npm run test:mobile -- --shard=1/3` to reproduce the first CI shard. These tests use mocked API responses and do not replace testing on physical devices.

- The project was migrated away from Create React App / CRACO to Vite.
- Path aliases are resolved through `tsconfig.json` and `vite-tsconfig-paths`.

In the administration book form, search for existing categories or select “Create category” for a new title. New categories are created when the book is saved; an existing title is reused regardless of letter case. A category may remain available if saving the book subsequently fails.

## Production container

The image installs locked dependencies, builds Vite assets, and serves `dist` with nginx on port 3000. Direct links such as `/books` and `/profile` fall back to the SPA entry point.

```powershell
docker build --build-arg VITE_SERVER_ADDRESS=https://api.example.com -t book-activity-client .
docker run --rm -p 3000:3000 book-activity-client
```

`VITE_SERVER_ADDRESS` is the API URL reachable from the user's browser, and is embedded **at build time**. Rebuild to change it; runtime `docker run -e` variables do not change the bundle. The default is `https://localhost:5001` for local development. Local `.env` files and `node_modules` are excluded from the build context. Terminate HTTPS at your deployment's reverse proxy and configure the API's `ClientAddress` for that exact frontend origin.

The existing Compose file is a legacy development stack; its HTTP backend does not satisfy the current HTTPS cookie requirements. Its client build now accepts `VITE_SERVER_ADDRESS` through build arguments (`docker compose build client`); use the workspace README to run the matching HTTPS API. Do not use the legacy stack as a production authentication setup.

CI runs `npm ci`, all client tests, the Docker production build, nginx configuration validation and an HTTP check of SPA routes. Images are built locally in CI and are not published. Set the repository variable `VITE_SERVER_ADDRESS` to the deployed API URL for the image build.

SignalR notifications use HTTP long polling so they can connect through the Render static-site API rewrite.

## Reading and community updates

The guest and personal feeds, profile posts, individual posts and discussions request `avatarUrls=true`. The client resolves each versioned `avatarUrl` against the API address. The browser revalidates cached images, and reloading the list after an avatar change picks up the new URL. Missing or unavailable avatars fall back to the reader icon. Older API versions can still supply `avatarDataBase64`.

Processing the last request on a queue page returns the administrator to the nearest preceding page with requests. While a book file is uploading, its file picker stays disabled. Choosing the current section in mobile navigation closes the menu.

When confirming an existing catalogue book for a request, the selected edition, search and pagination are locked until the server responds. A failed confirmation lets the administrator choose again.

Readers see updated vote counts each time they open their own review. Personal shelves, profile shelves and book mentions can display an Open Library cover even when the book has no stored image. If neither image is available, readers see the title or a book icon.

If reading statistics fail to load, the reader's profile stays available and the statistics can be retried separately. Closing a post editor returns the post to reading mode, including after a reload. While a book request is being submitted, its details are locked. A failed submission makes them editable again.

The notifications panel fits the viewport on narrow screens so both the sender and the remove button remain accessible.

Saving profile settings keeps readers on a page they opened during the save. The favorite genre picker clears previous suggestions when a new search starts. Returning to the active shelf refreshes both reading progress and the availability of uploaded book files.

When a new genre is created during a book save, the admin form keeps any genre selections changed in the meantime for the next submission. Post links with a trailing slash open the requested comment. Removing a notification disables its remove button until the request finishes.

Deleting a post from an expanded profile keeps the other loaded posts available. In the admin book form, the cover preview follows the most recent selection. If a genre lookup fails in the catalogue filter, the suggestions show a message inviting the reader to search again.

A catalogue refresh updates the rating and vote count on books already shown. If you keep typing in a personal note while it saves, you can save the newer draft as soon as the first save finishes. Leaving the sign-in form during authentication keeps you on the page you chose.

Deleting a post removes it from the current feed, including when another page is loading. Reopening a discussion while a comment like is being saved keeps the confirmed reaction and count. Mentioned books keep their titles when switching between post preview and editing.

Registration opens the login page on success while the form is still open. Readers who leave the form stay on their chosen page. Profile posts can be retried after a loading error. Following a post or reader link in the notification panel closes the panel.

After signing in to add a review, follow a reader, or like a quote, readers return to the page where they started. Deleting a quote keeps the other expanded quotes visible. Repeated clicks on Load more while the next batch is loading append that batch once.

The active bookshelf sorts by creation date in either direction or by the most recent update. Account settings can open while reading statistics are offline. After deleting a private note in the editor, any unsaved edits can be saved as a new note.

Liking or unliking a quote keeps the expanded list open. Profile posts appear four at a time, including after a failed page request is retried. Blank paragraphs in a post keep their spacing in the preview and the published text.

Review ratings show half stars. Guests who sign in after reacting to a review return to the same book. On the active bookshelf, the progress indicator reaches 100% when the reader finishes the book.

Discussions load 20 comments at a time and show the total count. A comment notification opens the discussion and scrolls to the reply even when its parent has not loaded yet. The reply moves under its parent once that page arrives. Readers can start their next draft while a comment is being sent. The discussion and its count use the latest requested list when responses arrive out of order.

The category form keeps edits made while an earlier save is in progress. Invalid category titles and note text or positions receive localized errors.

Author names and surnames must each contain non-blank text of at most 50 characters. If author or category search fails while editing a book, the form shows a retryable search error.

Sign-in and registration display localized error messages and do not display diagnostic text returned by the server. Public notes and quotes require non-blank text of at most 3000 characters.

The reader can open a book while private notes are unavailable and offers a separate retry for notes. Author, book, review and public note forms block repeated submission until the current request finishes. New drafts in note and review forms are preserved when an earlier request finishes.

Paginated lists return to the last available page when items disappear while browsing; filters and the selected profile keep their own results.

Profile shelf lists return to the last available page if books are removed, and open on the first page when the profile or shelf changes.

The reader attempts to save a pending position when the page closes or is left. If saving fails or the browser stops the request, the position remains on this device and the reader offers recovery when the book is reopened. Position drafts use browser storage; clearing it removes unsaved drafts.

After deleting a private reader note, it disappears immediately even if refreshing the remaining notes fails; the reader is told when the list could not be refreshed. When note-list requests overlap, older responses cannot replace a newer list.

The reading-status selector remains available while active books load. The “Want to read” list loads independently, so a slow active-books request does not block it.

If books are removed elsewhere while the “Want to read” list is open, it returns to the last available page; changing accounts starts on the first page.

The readers page shows each reader's completed book count and searches by name and by the title of a completed book. Both filters apply together across all pages; a book is completed when its reading progress reaches 100%, including EPUB books without a page count. Search is applied with Enter or the search button.

Reviews, readers and notifications have page navigation. The notification badge shows the server's full count; live events refresh the current page without reconnecting the notification socket. Deleting the last active book or notification on a page moves to an existing page. Profile subscription buttons and follower counts update only after a successful request. Book details and reviews reload after writes, and reactions on different reviews can be saved concurrently without overwriting each other in the UI.

After unsubscribing from a reader in your own following list, the list refreshes and returns to the previous page if the last page becomes empty.

Notifications show the sender's avatar, or a default icon when the avatar or sender is unavailable. Registration and profile edits send a 256 × 256 PNG crop of the selected avatar. An avatar upload is abandoned if the session changes while reading the file; a delayed response is ignored after a session change. A completed upload updates the owner's profile only if it is still open.
GitHub Actions runs `npm run test:coverage` and `npm run test:mobile` on every push and on pull requests targeting `dev` or `prod`.

При переходе по имени автора на странице книги каталог открывается с выбранным автором; фильтр можно очистить.

## Search discovery

Deploy the API with the GraphQL `notificationInbox` field and notification avatar endpoint before deploying this client. Both the old and new clients can use that API. The reverse proxy should forward `Range` and `Content-Range` for PDF downloads.

The reader site uses [book-activity.app](https://book-activity.app). Set the Render client build variable `VITE_SERVER_ADDRESS=/api` and rewrite `/api/*` to the server before the SPA fallback. Render redirects `www` to the root domain. The HTML entry point forwards old `book-activity-client.onrender.com` links to the new site, preserving the path, query and fragment. Readers need to sign in again because cookies belong to the original host.

Deploy the thumbnail endpoint first. Set `VITE_COVER_CDN_URL=https://book-activity-server.onrender.com` at build time to fetch public WebP thumbnails directly from the Render edge cache. Leave it unset locally to use the API address. Personal covers and full-size images always use the API. If a thumbnail fails, the client retries with the original.

The reader app preconnects to the configured CDN during startup. The first three covers in the catalog or the top recommendation row start loading as soon as the books arrive. The catalog and personal library start loading nearby cards up to 500 px before they enter the viewport. Browsers that support `IntersectionObserver.scrollMargin` also load the next 200 px of horizontally scrolling rows. Keyboard focus loads a card immediately.

Deploy the API migration and the API before this client. Catalog, recommendation and personal library queries request `coverPreview`. A nonempty value is a small Base64 WebP displayed while the public thumbnail downloads. An empty string selects the bundled catalog placeholder, avoiding a request per book. A missing or null preview keeps the previous loading behavior. Personal and external edition images retain priority.

When opening a book, the app can show its recent public thumbnail while the original loads. It remembers only the last 100 successfully loaded thumbnail URLs. A different version or a personal cover never uses that preview.

The public catalog is listed in `public/sitemap.xml` and advertised in `public/robots.txt`. The initial HTML contains a Russian title and description for search engines. The interface language can still be changed in the app. The sitemap uses the production origin `https://book-activity.app`; update both files when the public origin changes, and keep them accessible with HTTP 200 without SPA rewrites. The sitemap deliberately lists only the public catalog; individual book pages are loaded by JavaScript and are not generated in the sitemap.

After deployment, verify the site and submit `/sitemap.xml` in Yandex Webmaster and Google Search Console. Check page rendering there: the catalog and book content are client-rendered and depend on the API. Sitemap submission does not guarantee indexing or ranking. Separate admin deployments should prevent indexing at their hosting layer.

### Поисковая доступность

Публичный каталог указан в карте сайта; начальная HTML-страница содержит русскоязычные название и описание приложения. Страницы каталога и книг формируются в браузере и зависят от доступности API. Настройка карты сайта и проверка индексирования описаны в README клиента.
