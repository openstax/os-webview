# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

OpenStax webview — the main openstax.org website. A Preact/TypeScript SPA that fetches content from an OpenStax CMS API and renders educational resource pages (textbooks, subjects, blog, errata, etc.).

## Commands

### Build
```bash
script/build             # Dev build (output in dist/; needs nvm, else run `yarn webpack --mode development`)
```

### Testing
```bash
yarn test                # Run all tests with coverage
yarn jest layout.test    # Run a single test by name pattern
yarn jest test/src/components/shell.test.tsx  # Run a specific test file
```
Note: Tests require the build (`dist/` directory) to exist.
CI runs `jest --coverage ./test/src` with a 100% global threshold on branches, lines, functions and
statements (`package.json`), so one untested branch fails the build even when every test passes. Run
the same command before pushing. If `.claude/worktrees/` exists, add
`--testPathIgnorePatterns '/.claude/worktrees/'`, or jest also runs the worktree copies.

### Linting
```bash
yarn lint                # Run all linters (JS + TS + CSS)
yarn lint:js             # ESLint only
yarn lint:ts             # TypeScript type-checking only (tsc --noEmit)
yarn lint:css            # Stylelint on SCSS files
```

## Architecture

### Framework & Rendering
- **Preact** with `@preact/compat` aliased as `react`/`react-dom` (in both webpack and jest configs)
- **React Router DOM v6** for routing
- **React Intl** for internationalization (babel-plugin-formatjs for message extraction)

### Entry Point & App Structure
- `src/app/main.js` — bootstraps the app: fetches CMS settings, renders `<App>` into `#app`
- `src/app/components/shell/shell.tsx` — top-level component, wraps everything in context providers
- Context provider nesting: `SharedData → User → Personalization → Language → Portal → SubjectCategory → BrowserRouter`
- `src/app/components/shell/router.tsx` — main route definitions

### State Management
All state management uses React Context (no Redux). Key contexts in `src/app/contexts/`:
- `user.ts` — authentication, faculty status, account info
- `language.tsx` — locale/language selection
- `layout.tsx` — layout switching (default vs landing)
- `portal.tsx` — portal routing (landing page sub-sites)
- `salesforce.tsx` — Salesforce form integration
- `shared-data.ts` — shared data across components
- `subject-category.ts` — subject filtering
- `personalization.tsx` — audience and segments for the visitor (see below)

#### Personalization
`usePersonalization()` returns `{status, data, has(segment)}`; `status` is `loading | anonymous | ready | error`.
The provider sits directly inside the User provider and reads `GET /api/v1/personalization` from sfapi
(`models/personalization.ts`, via `sfApiFetch(..., {withCredentials: true})`). Only contract `v: 1` payloads
are accepted; any other version, a null, or a failed request is `error`. They reach Sentry as two issues:
  "Personalization request failed" (the request never completed or the body was not JSON) and "Unusable
  personalization response" (sfapi answered with JSON that is not contract v1, which means sfapi changed). The
  first is mostly dropped connections and visitors leaving the page, but an sfapi outage lands there too: sfapi's
  error pages carry no CORS headers, so the browser reports them as network errors and hides the status. Don't
  archive it as noise; a jump in users affected is the frontend's only sign that sfapi is down.
- Anonymous visitors get `anonymous` and no request. Logged-in visitors trigger one request per page load,
  shared by every consumer and keyed by the user's uuid, so a different login refetches.
- sessionStorage holds only `{uuid, audience, segments, v, savedAt}` (10-minute TTL) so a reload paints
  without flicker. It is used only while the request is in flight and only if the uuid matches. Until the
  response arrives, `data` has just those fields; `first_name`, `school`, `adoption` and `assignable` are
  undefined.
- Source of truth: Accounts owns identity and verification; sfapi owns school, adoption and Assignable
  state; the CMS owns content and flags.
- The renewal popup (`layouts/default/microsurvey-popup/`) goes to viewers with `role:instructor` and
  `adopter:renewal_due`, and never shows on `error`. It reads books and last year's student counts from sfapi
  `adoptions/renewal-status` and posts to the same Pardot handler as `/renewal-form`, through a hidden iframe.
  The page cannot see whether Pardot accepted the submission. `renewal-fields.tsx` holds the fields both forms send.
  The popup can only report English, so anyone with a book in another language gets a link to the full form.
  `/renewal-form` preselects the editions used last year: a translation's `salesforce_abbreviation` in the CMS must
  be the Salesforce book name plus the language, like `Precalc [Spanish]`, or the English edition is preselected.
  To measure it, use `popup-one-tap`: it is the nudge placement on views and clicks, and `from=popup-one-tap` in
  `Adoption__c.Tracking_Parameters__c`. `from=popup` there means the popup's link to the full form. PostHog gets
  `renewal_submitted` when the post finishes; `/renewal-form` doesn't send it.
- The book page's two "let us know" buttons (`pages/details/common/let-us-know/`) read `data.adoption` and the
  segments. An instructor with this book on record sees a thank-you, or a link to `/renewal-form` when this year
  isn't confirmed. Where their school has Assignable, they don't use it yet and the book is in it, the sign-up
  button points to `/assignable`. sfapi's book names match the CMS `salesforce_abbreviation`.
- Guardrail: personalization data never goes on `window`, in `dataLayer`, GTM or Sentry, or in storage
  other than the segments above. GTM tags and CMS embeds can read anything global. The one exception is
  PostHog: `components/shell/posthog-identity.tsx` identifies a logged-in visitor by uuid and sets
  `audience`, `segments` and the school name as person properties, for experiment targeting and
  breakdowns. Names, adoption books and Assignable details never go to PostHog.

### Data Fetching
- `src/app/helpers/cms-fetch.ts` — primary data fetching utility, wraps `fetch()` with retry logic
- CMS API endpoint controlled by `API_ORIGIN` env var (defaults to `https://dev.openstax.org`)
- Settings loaded from `{API_ORIGIN}/cms/webview-settings`
- Custom hooks (`usePageData`, `useDocumentHead`, etc.) in `src/app/helpers/`
- CMS failures are reported to Sentry where they happen (`cmsFetch`, `fetchFromCMS`, and
  `useFetchedData`'s slug branch), as the classes in `helpers/cms-errors.ts`:
  `CmsUnreachableError` (fetch rejected) and `NotJsonError`
  (`CMS returned text/html instead of JSON (HTTP 502) for <path>`). Keep the browser's own error
  text out of their messages: each engine words it differently, and those wordings are on
  Sentry's noise lists. `CmsUnreachableError` keeps it in `reason`, which Sentry shows as extra
  data. `applyCmsRules` in `beforeSend` keeps the first of each kind per endpoint per page load.
  Every `CmsUnreachableError` goes to one Sentry issue at warning level, because only a jump in the
  count means anything; filter by the `cms_endpoint` tag to see one endpoint. `NotJsonError` gets an
  issue per endpoint. Call sites may report the same error object again; Sentry skips an object it
  has already captured.
- A page renamed in the CMS has a redirect from its old address, but the server follows it only for
  crawlers. `components/moved-page/moved-page.tsx` looks it up (`redirects/?path=`) and follows it in the
  browser. Wrap any new not-found message in it; `pages/404/404` and the blog's missing article already are.
  With no redirect, the missing article searches the blog for the words in its address and shows those posts.
  PostHog gets `page_not_found` (`path`, `reason`) and `moved_page_redirected` (`from_path`, `to_url`). They use
  `captureEventWhenLoaded`, because `captureEvent` drops anything sent before GTM has loaded PostHog.
- sfapi host (`src/app/models/sfapi.ts`) follows `accountHref`: dev and qa call
  `dev.salesforce.openstax.org`; staging and production call `salesforce.openstax.org`.
- Book details "used in N classrooms, saving students $S" numbers come from sfapi
  (`GET /api/v1/impact/books?name=<salesforce_name>`, Tableau rollover model), fetched by
  `src/app/models/book-impact.ts`. The CMS `adoptions`/`savings` fields are stale and unused.
- `~/models/sfapi.ts` sends no cookies by default. Pass `{withCredentials: true}` only for endpoints
  that need the Accounts login cookie (sfapi must allow credentials for that origin). Send no
  headers beyond `Accept`: anything else triggers a CORS preflight, and sfapi allows a fixed list.
  Writes go through `sfApiPost`, which fetches a CSRF token from `/csrf` first. sfapi accepts
  cookie-authenticated writes only from its named frontend origins, on its browser-facing routes.
  CORS allows only each environment's own openstax.org origins (production sfapi allows only the apex; dev
  sfapi allows dev, qa and staging), so development builds (`script/dev`) never call sfapi. `sfApiFetch`
  answers from `models/sfapi-samples.ts` instead: a new endpoint needs a sample there.
- Forms and live addresses: the CMS gives every environment the same live Pardot addresses, and the contact
  form's Zapier address is in the code. Development builds load `helpers/block-live-forms.ts`, which sends any
  form to `about:blank` (with a console warning) unless it posts to localhost, dev or the Salesforce sandbox.
  It does not see `fetch` calls. The dev CMS publishes a test receiver's addresses instead of the live ones
  (openstax-cms `salesforce/form_test.py`), so give a new form an address the CMS can replace. Staging is live.
- School search (`src/app/models/use-school-suggestion-list.ts`) reads sfapi `GET /api/v1/schools?name=`
  through `sfApiFetch`, with a 3-character minimum and a 200 ms debounce. sfapi returns at most 50 schools,
  prefix matches first, and does not say when it left some out. An answer with fewer than 50 is complete, so
  the hook filters it locally for longer queries instead of asking again (sfapi throttles this route per IP).
  The hook's `status` is `idle | loading | ready | error`. A 404 is `ready` with no schools. A 429 or a
  network failure is `error`, and only the network failure is reported to Sentry. There is no CMS
  fallback. sfapi adds `total_school_enrollment` for openstax.org origins; it becomes a string for the form's
  hidden field, or empty. The separatemap page still uses the CMS schools endpoint through `query-schools.ts`.
- `ContactInfo` forms (adoption, interest, gated blog) look up the visitor's school from their email domain with
  sfapi `GET /schools?domain=` (`useSchoolsForEmail`). One match fills the field in, several are listed on focus, and
  none, a failure or 50 or more changes nothing. Only the domain is ever sent, never the address.
- Every form with a school field uses `src/app/components/school-combobox/`: interest, adoption and gated
  blog content (through `ContactInfo`), the thank-you note, and the partner info request. The "We don't have
  that school" questions open only after the visitor leaves the field or picks "Not in the list?", and never
  while a search is running. Until the name is resolved the input is invalid, so a form cannot be submitted
  without the school type and location. Typing a listed name in full selects that school only when one
  school has the name; when several do, the visitor has to pick one or say theirs is not listed.
- `/adoption` and `/renewal-form` share `src/app/components/adoption-questions/`: which books, for which
  school year, and students per book. Each report is about one year: the current one, or the coming one from
  April to June. `?year=2027` in a link overrides that (last, this and next year only); renewal emails use it.
  The year before is asked for separately, with its own counts, and only when sfapi doesn't have it, because
  a new count replaces the one in Salesforce. Don't send one count for several years.
  Taking a book that was on file off the list sends it with `howUsing: 'Not using'`, and Salesforce moves its
  opportunity to "Inactive - Book No Longer in Use" (`components/adoption-questions/use-book-report.ts`). Every
  other entry becomes a confirmed adoption. Books the visitor picked and unpicked aren't sent, and neither is
  anything dropped from a past year's report. A form with only dropped books can be submitted.
  `helpers/adoption-json.ts` writes `adoption_json`, one entry per book per year. `/interest` shares the
  book selector and `StudentCount`, but reports one total in `number_of_students`.
- Logged-in visitors on the adoption and renewal forms see `src/app/components/school-on-file/` instead of a
  school field. It links to the Accounts profile, the one place a person changes their school, because
  Salesforce files an adoption under the school on the person's Contact and ignores the `school` a form
  sends. For a person with a Contact, a school change waits for Customer Experience to review it. Until then
  Accounts keeps returning the confirmed school in `school_name` and puts the request in
  `requested_school_name`. The component shows the request as waiting for review. The forms still post only
  the confirmed school.

### CMS previews

A `?preview` page loads Wagtail's userbar (`HeadlessUserbar`), which makes the CMS
editor's Checks panel read the page: title, description, word count, accessibility.
Wagtail reads it once, when the userbar loads, so `HeadlessUserbar` waits for the
page's own title (`PAGE_TITLE_SET`, which placeholder titles don't fire) and for the
DOM to stop changing (20 seconds at most).

### Code Splitting
- `src/app/helpers/jit-load.tsx` — lazy loading wrapper using `React.lazy` + `Suspense`
- Webpack splits vendor chunks per-package
- Production chunk names are content-hashed, so a deploy invalidates all ~500 of them. A tab
  opened before a deploy 404s on the next chunk it requests; `src/app/helpers/stale-chunk.ts`
  detects that and reloads (at most twice per tab, tracked in sessionStorage).

### Flex pages and audience gating
- `src/app/pages/flex-page/flex-page.tsx` renders CMS-authored flex pages via
  `@openstax/flex-page-renderer`'s `ContentBlockRoot`, using the block components in
  `src/app/pages/flex-page/block-map.ts`.
- CMS editors can set a free-text `rendering_condition` on a `hero`, `section`, or CTA button-bar
  block (comma-separated condition slugs — OR semantics, at least one active slug renders the
  block). `src/app/helpers/use-audience-conditions.ts` returns the slugs that apply to the current
  viewer and `flex-page.tsx` passes that as `activeConditions` to `ContentBlockRoot`. The slugs are
  the segments from sfapi personalization (see State Management); only when that request fails does
  the hook fall back to deriving them from the Accounts user model, so gating degrades to the
  pre-sfapi behaviour instead of breaking.
- Slug vocabulary (the source of truth — keep this table, the CMS field's help text, and sfapi's
  segment list in sync). The condition column is the Accounts-derived fallback (`buildConditions`
  in the hook); sfapi computes the same segments server-side and also returns server-only ones such
  as `adopter:current`, `adopter:renewal_due`, `adopter:lapsed`, `adopter:confirmed`,
  `school:assignable_possible` and `assignable:user`, which have no fallback and are never active
  when sfapi is down. `adopter:yes` may be absent from sfapi if Accounts does not expose it:
  check that before relying on it.

  | slug | condition |
  |---|---|
  | `role:anonymous` | not logged in |
  | `role:student` | `accountsModel.self_reported_role === 'student'` |
  | `role:instructor` | `accountsModel.faculty_status === 'confirmed_faculty'` |
  | `role:admin` | `accountsModel.self_reported_role` is `administrator`, `librarian`, or `designer` |
  | `status:verified` | `accountsModel.faculty_status === 'confirmed_faculty'` |
  | `status:pending` | `userModel.pendingInstructorAccess` is true |
  | `school:assignable` | `accountsModel.assignable_school_integrated === true` |
  | `adopter:yes` | `accountsModel.using_openstax === true` |

  A viewer can match several slugs at once (e.g. a confirmed-faculty self-declared administrator
  gets `role:instructor`, `status:verified`, and `role:admin`).
- Form conditions come from the answers on the adoption or interest form, so they work signed out. They
  exist only right after a form: routing sees them at submit, and flex pages read them from the router
  state's `conditions` list (kept across a reload, gone on any later navigation). `helpers/form-conditions.ts`
  accepts only these three from state, so state can't claim an account slug.

  | slug | answer |
  |---|---|
  | `level:higher_ed` | role `level` `higher_ed`; else position `Higher Education`; else school type college, technical or community college, career school |
  | `level:k12` | role `level` `k12`; else position `K12` or `Home School Teacher`; else school type high school, K-12 or home school |
  | `book:assignable` | a selected book is flagged `assignable_book` in the CMS |
- Roles come from `snippets/roles` as `{id, display_name, salesforce_name, level}`. Several can share a
  `salesforce_name` (Salesforce's Position picklist is restricted), so `RoleDropdown` identifies the pick by
  `display_name`, which must be unique, and hands back the whole role. Forms still post `salesforce_name`.
- sfapi also returns `level:k12` or `level:higher_ed` for anyone signed in who is not a student, from the school on
  file. A level answered on the adoption or interest form replaces it (`withAnswers` in `helpers/form-conditions.ts`).
- Site banners take one of the same slugs in `audience` (`layouts/default/shared.tsx`). A banner aimed at the
  visitor beats the ones for everyone. While the audience is loading, a page that has an aimed banner shows none.
  Of the banners left, the most specific wins: `url_pattern`, then a section (`subjects`, `book_details`, `blog`),
  then `all`. Only banners of the same scope are picked between at random, as an A/B test.
  A banner's `purpose` (`donate`, `adoption`, `announcement`; missing means `donate`) is its analytics nudge type and
  sets its screen-reader label. Closing a donation banner hides all donation banners for 7 days; closing any other
  hides only that one, and the visitor gets the donation banner from the next page load.
- `useAudienceConditions` returns `undefined` while personalization is `loading`, not an early
  `['role:anonymous']`. That keeps gating additive: unconditioned blocks always render, and a
  conditioned block only appears once the viewer's audience is actually known — emitting
  `role:anonymous` immediately would show anonymous content to a logged-in instructor for a
  moment and then swap it, a flash of wrong content plus a double layout shift. It returns
  `['role:anonymous']` for `anonymous`, `data.segments` for `ready`, and the Accounts-derived
  slugs for `error`.
- `block-map.ts` wraps every block type (not just hero/section/CTA) with the same
  `rendering_condition` check at module scope, so gating works even for block types the
  `flex-page-renderer` package hasn't added its own check to yet. The condition value is a
  comma-separated string, which is what the CMS's `rendering_condition` field emits and what the
  renderer's own hero, section and CTA checks require.

### Form destinations and merge tags
- After the adoption or interest form, `useFormDestination` picks the next page from
  `adoption_next` / `interest_next` on `pages/form-headings?locale=<language>`:
  `{default, rules: [{conditions, url}]}`. `conditions` is a list of comma-separated slug groups: every
  group must match, and any slug in a group matches it. An empty list never matches. The first matching
  rule wins, then `default`, then `/partners`. Only paths starting with a single `/` are used. Rules see
  the account conditions and the form conditions (above); account ones may still be loading at submit,
  so an account rule can be passed over for a later form-only rule. The hook loads the data itself because
  `InterestForm` also renders on K12 pages without `FormHeader`, so `/adoption` and `/interest` request it
  twice.
- Flex page text can use `{{first_name}}`, `{{last_name}}`, `{{school}}` and `{{books}}`, with an optional
  fallback: `{{first_name|there}}`. A tag with no value and no fallback renders as nothing. Names and school
  come from what the visitor just submitted (`models/submitted-contact.ts`, used only when the router state has
  `confirmation`), then their account. `books` comes from the router state's `bookTitles`, the names shown on
  the form (`book` holds Salesforce abbreviations). FormHeader uses the same helper with account values only.
- Submitted names and school live in module memory only, so a reload drops them. Don't move them to router
  state (`window.history.state` is global and persists), storage or analytics.
- `pages/flex-page/merge-body.ts` walks blocks by their renderer `fields` types: `rich-text`, `text` and
  the table's empty message. Link targets, `id` fields and `html` blocks are never touched. A new block
  whose fields don't describe what it renders needs an entry in `overrides` there.
- Fill markup with `interpolateHtml`, which writes into parsed text nodes. Never string-replace a value
  into HTML.
- A body whose tags need the account shows the loading placeholder until the user model loads, for at most
  5 seconds.

### Patched dependencies
- `patches/` holds `patch-package` diffs, reapplied by the `postinstall` script on every install.
- `react-aria-carousel@0.2.0` is patched because its MutationObserver calls `hasAttribute` on
  every added node, including text nodes, which throws on any page with a carousel. 0.2.0 is the
  newest published version, so there is no upgrade to take instead. `test/src/components/
  carousel.test.tsx` asserts the patch is present, since an install that skips scripts drops it
  silently.

### Routing
Main routes in `router.tsx`:
- `/` — Home page
- `/errata/*` — Errata pages
- `/details/*` — Book detail pages
- `/embedded/*` — Embeddable pages (e.g., contact form)
- `/:dir/*` — Catch-all for CMS-driven pages (subjects, blog, general, flex pages, portals)

### Path Alias
- `~/` maps to `src/app/` (configured in webpack, tsconfig, and jest)

### Testing Patterns
- **Jest 27** with `@testing-library/preact` and `@testing-library/user-event`
- Tests live in `test/src/` mirroring `src/app/` structure
- Test data fixtures in `test/src/data/`
- Test helpers in `test/helpers/` (fetch mocker, localStorage mock, etc.)
- `test/setupFile.js` sets up global mocks (localStorage, requestAnimationFrame, ReactModal, etc.)
- Heavy use of `jest.spyOn` to mock imported modules and `usePageData` for CMS data

## Code Style

### Enforced by ESLint (strict)
- Max complexity: 6, max depth: 4, max params: 4, max line length: 120
- Single quotes, semicolons required, no trailing commas
- `prefer-const`, `prefer-arrow-callback`, `prefer-template`
- React hooks rules enforced (`exhaustive-deps` is an error)
- `no-shadow` enabled — avoid variable shadowing
- Unused vars pattern: prefix with `_`

### Prettier Config
- Single quotes, no trailing commas, no bracket spacing, JSX uses double quotes

### TypeScript
- Strict mode enabled, target ES6, module ES2020
- Gradually migrating from JS/JSX to TS/TSX

## Error reporting (Sentry)

- `src/app/sentry.js` is the only `Sentry.init` — imported first by `main.js`.
- `enabled` is false everywhere but `openstax.org`. Don't move that check into `beforeSend`:
  session envelopes skip `beforeSend`, so dev and staging would still skew release health.
- Noise filtering lives in four lists. `ignoreErrors` stays in `sentry.js`: Sentry
  substring-matches it against the whole exception value, which is too broad to reuse. The other
  three are in `src/app/helpers/exception-filters.ts` — `ignoreMessages`
  (substring match, applied in `beforeSend`), `denyFrameSchemes` (drops an exception whose every
  stack frame is a browser-extension url, including Safari's `webkit-masked-url://`), and
  `denyUrls` (script origin). Use `denyUrls`, not `ignoreUrls` — the latter was removed in SDK v7
  and silently does nothing.
- `beforeSend` also drops errors whose stack has no `/dist/` frame and whose script frames all
  come from other origins (vendor CDNs, extensions). Inline frames, which carry the page's URL,
  are kept, because GTM custom-HTML tags (consent, PostHog) and CMS embeds run that way. The
  exception is Chrome and the Google app on iOS: they inject inline scripts of their own, so
  there every stack with no `/dist/` frame is dropped.
- CMS-embedded scripts (RawHTML `embed`, which includes flex-page HTML blocks) run from `blob:`
  URLs that `activate-scripts.ts` records. `beforeSend` keeps their errors on every browser and
  tags them `cms_embed:true`, for filtering or alerting. A `blob:` URL is used rather than
  `//# sourceURL` because WebKit ignores `sourceURL` in stacks, and a `sourceURL` on another
  origin makes WebKit mute the error entirely.
- Integrations come from `@sentry/react` (v10). Do not add `@sentry/integrations`; it pulls a
  second copy of the SDK core into the bundle. `dedupe` is already on by default.
- Errors only — no tracing, replay, or feedback. `browserTracingIntegration` is deliberately
  absent, and the production webpack config defines `__SENTRY_TRACING__` and `__SENTRY_DEBUG__`
  as `false` so that code is stripped rather than merely unused. Adding a tracing integration
  back without removing those defines will silently not work.
- Render errors surface through `useErrorBoundary` in `shell/router-context.tsx`. That hook
  swallows the error unless a handler is passed, so the `Sentry.captureException` callback
  there is load-bearing.
- Anywhere we start handling a rejection that used to go unhandled, report it with
  `Sentry.captureException`: handling it removes it from Sentry's unhandled-rejection capture.
- Filters here reach only pages running the current bundle. Restored Safari and iOS tabs keep
  running builds that are months old, so a new ignore entry won't silence them. Filter those by
  release in Sentry instead.
- User context (uuid, `logged_in`, `user_role`) is attached in `contexts/user.ts`. Keep names
  and emails out of it.
- Chunk-load failures are recovered from rather than reported — see `stale-chunk.ts`. They stay
  in the ignore lists because Sentry's own global handlers capture them before the reload runs.
- Source maps are uploaded by CodeBuild, not GitHub Actions (`bit-deployment`
  `cfn/fe_project.yml`). After `script/build production` it runs `posthog-cli sourcemap process`,
  then `sentry-cli sourcemaps inject` and `upload` on `dist/`, under release
  `osweb@$RELEASE_VERSION` (the release tag). `sentry.js` builds the same string from
  `process.env.RELEASE_VERSION`. Tokens come from SSM `/shared/codebuild/*`. If one is missing the
  build warns and skips the upload, so a release can ship unsymbolicated without failing.

## PostHog analytics and experiments

- `helpers/posthog.ts` is the only handle on PostHog for analytics: feature flags
  (`useExperimentReader`), events (`captureEvent`), super properties (`registerProperties`), and
  `whenPostHogLoads` for anything that must wait for GTM to load PostHog. Calls made before then are
  dropped, not queued.
- Some events come from GTM tags, not this repo, and GTM decides what counts:
  - `book_engagement_clicked` matches link text: View online, Download a PDF, Order a print copy, Table of
    contents, the Instructor and Student resources tabs, Download for Kindle, and the order options.
  - `resource_downloaded` matches only some instructor-resource file URLs.
  - The others are `donate_clicked`, `nav_click` (`[data-analytics-link]`) and `form_submitted_gtm`.

  `book_engagement_clicked` and `donate_clicked` are PostHog conversion goals. Don't capture the same
  clicks again from code under another name. `resource_accessed` is not a duplicate: it covers every
  resource item, which neither GTM event does.

  `adoption_form_submitted` and `interest_form_submitted` carry `book_count`, `level` (`higher_ed`, `k12`
  or `unknown`), `assignable_book`, `role` (the position sent) and `signed_in`, to size the audiences that
  routing and `rendering_condition` can target (`submissionProperties`). Keep names, schools and book titles out.

  The CMS sends `errata_submitted` and `thankyou_note_submitted` itself when it saves the row. Don't
  capture them here. The CMS API strips cookies and headers, so both forms post `posthog_distinct_id`,
  `posthog_session_id` and `page_path` (from `getPostHogFormFields`) with the form. They are read at
  submit, not at render, because PostHog can finish loading after the page does. Event properties
  are snake_case (`book_slug`, `search_query`).

## Error reporting (PostHog)

- Webview errors go to Sentry only. Don't report them to PostHog from this repo.
- PostHog is loaded by a Custom HTML tag in the GTM container, not by this bundle. Its
  `posthog.init` passes `capture_exceptions: false` when the dataLayer holds
  `'os.app': 'os-webview'` (pushed by `tag-manager.js`). That init option overrides the project's
  autocapture setting, which stays on for the other apps sharing the PostHog project (Accounts,
  help). Because GTM always loads the current tag, this reaches stale bundles too.
