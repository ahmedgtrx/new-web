# RxFlow

RxFlow is a static site for timetables, lecture reading, practice and class news. Serve the repository root over HTTP. The checked-in catalogs, lecture bundles and search indexes are ready to use.

## Run locally

Use Node.js 22 or newer. From the checkout run `npx --yes serve@14.2.4 . -l 3000` and open `http://localhost:3000/`. The rewrites in `serve.json` map short paths to their HTML pages. Use equivalent rewrites and revalidation headers on other hosts. Deploy HTML, CSS, JS, content and assets together. The preview designs, scripts, SQL and source metadata can stay outside the public deployment.

## Accounts and news

Configure the project URL and publishable key in `js/supabase-client.js`. Keep privileged credentials off the client. Enable Google sign-in in Supabase, configure the provider callback and allow each site's exact `/auth-callback.html` URL in the redirect list. Static course material is public. Database authorization controls personal progress and editing.

For a new project or an upgrade from the original schema, use the SQL editor on the intended project. Apply these repeatable scripts in order before switching the frontend.

1. `supabase/schema.sql` creates profiles, personal progress and ownership policies.
2. `supabase/owner-only-semester.sql` installs the account-scoped semester RPC. The owner gets a header shortcut. Students can change their own semester from Profile.
3. `supabase/news-progress.sql` installs personal news and standalone topic progress.
4. `supabase/news-admin.sql` sets up the owner and admin policies, publication filters and atomic bulletin import. Check the owner identity in `rx_owner_email()` when setting up a new project. The upgrade moves editor identities into `private.news_edits` and converts known standalone topic completions. Keep the private schema outside the Data API.

On News, an admin can import the original bulletin. The first edit also completes this import when needed. Existing IDs, edits and hidden rows are preserved. The import marker prevents a deliberately empty feed from repopulating. Old unscoped browser progress is available through **Profile → Import earlier browser progress**. Only claim data belonging to the signed-in account. Quiz answers remain local to each browser and account.

## Content updates

After editing a lecture, question bank or exam panel run `node scripts/build-search-index.mjs`. A semester argument such as `402` limits the index written. Both modes use the full corpus for text repair and refresh `content/exam-modules.js`. Commit the regenerated output with its source. Keep question IDs stable. Reused questions reference an original ID through `sameQuestionAs`. An optional `optionOrder` lists the source letters in the new order. Each placement retains its own sources, explanation and answer history.

Optional authoring tools use external inputs. Set `RXFLOW_STUDY_LIBRARY` to the directory containing semester folders. With PowerShell 7 run `./scripts/generate-library-catalog.ps1 -Semester 402` followed by `./scripts/generate-lecture-content.ps1 -Semester 402`. The catalog also accepts a library root via `-SourceFolder`, while the lecture generator accepts the semester's lectures directory. Set `RXFLOW_SCHEDULES` to the schedule module directory or pass that directory to `node scripts/import-schedules.mjs`. Keep private source files outside this checkout.

## Manual release checks

- Sign in, choose a semester, cancel a profile change and verify the saved value. Sign out and switch accounts on the same browser.
- Tick and clear an assignment and a lecture. Check the result after reloading and after a temporary connection failure.
- Open a module, an exam-only question, a written answer and a mixed quiz. Retry a missed question and reopen the full attempt.
- Search for a table term and a module-only question, dismiss results with Escape and try another semester.
- Verify a schedule range including minutes. Check a narrow mobile layout, keyboard focus and night mode.
- With a staging admin, import the bulletin and hide an entry. Verify another account sees only published content and no editor identity.
