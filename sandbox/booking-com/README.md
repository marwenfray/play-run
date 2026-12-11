# Booking.com tests

A small Playwright project that tests the public pages of [booking.com](https://www.booking.com).
It exists to give Play Run something real to run: several spec files, tags, two browser
projects, and an environment variable (`BASE_URL`).

It only reads public pages. It never signs in, never types an email address or a password, and
never books anything.

## Run it

```powershell
npm install
npm test                 # every test, on Edge and on Chromium
npm run test:edge        # Edge only
npm run test:smoke       # tests tagged @smoke
```

The `edge` project uses the Microsoft Edge that is already on your computer, so nothing needs to
be downloaded. The `chromium` project needs `npx playwright install chromium` once.

In Play Run, open this folder as a workspace, trust it, pick the `edge` project and run.

## What is covered

| File | Tag | What it checks |
|---|---|---|
| `tests/home.spec.ts` | | title, search form, categories, header pickers, sign in and register links |
| `tests/search.spec.ts` | `@search` | suggestions while typing, picking a place, calendar, guest picker, searching |
| `tests/destination.spec.ts` | `@destination` | a city page lists ten properties with name, address, price and a link |
| `tests/account.spec.ts` | `@account` | the sign-in page: heading, email field, other options, legal links |
| `tests/navigation.spec.ts` | | 404 page, logo, footer links, language from the URL |

`@smoke` marks a handful of fast checks across the files.

## Things to know

- **It tests a live site.** Booking.com changes its pages often, so a selector can stop working
  without any change here. When a test fails, look at the trace before blaming the test.
- **Cookies and pop-ups.** `tests/support/booking.ts` declines optional cookies and closes the
  sign-in offer, because that offer blocks the whole page until it is closed.
- **Bot checks.** If Booking.com shows a "confirm you are human" page, the test is skipped with
  that reason. Nothing here tries to get past it. Running one worker with no retries keeps the
  load low, which makes a check less likely.
- **Searching.** From a plain browser, a city search ends on the city's own page instead of a
  filterable results list, so the tests cover that page.
- **`BASE_URL`** changes the site the tests start from (see `.env.example`). The sign-in tests
  still end up on `account.booking.com`, which is a different host.
