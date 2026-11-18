# Dynamic Skill-Cast

**AI Assisted Technical Capability Platform**

Dynamic Skill-Cast (DSC) is a fresh, locally runnable Next.js application for evidence-led technical capability assessment. Students connect GitHub and choose repositories for analysis; Gemini produces an evidence-linked skill assessment. Approved recruiters can publish openings, compare publicly shared student assessments with role requirements, and save candidates. Approved College / TPO teams can invite students who explicitly opt in to share assessment summaries and track cohort readiness.

## Technology

- Next.js 16 App Router, React 19, TypeScript
- Tailwind CSS 4 with a custom Apple-inspired interface system
- Supabase Auth and PostgreSQL with Row Level Security (RLS)
- Google Gemini API (`gemini-3.8-flash` by default)
- GitHub App with read-only Repository Contents and Metadata permissions

## Prerequisites

- Node.js 22 LTS (Node.js 20.9+ is the minimum for this Next.js version)
- npm and VS Code
- Your own Supabase project, Google AI Studio API key, and registered GitHub App

## First-time local setup (Windows)

1. Extract the ZIP to `C:\DSC` or another development folder and open that folder in VS Code.
2. Copy `.env.example` to `.env.local`.
3. Fill in the values in `.env.local` using the service credentials you created. **Do not paste secrets into chat or commit `.env.local`.**
4. In Supabase Dashboard → SQL Editor, run the complete `supabase/migrations/001_initial_schema.sql` file once. This creates the application's tables, triggers, indexes, and RLS policies. Do this before signing up test users.
5. In Supabase Authentication → URL Configuration, set the Site URL to `http://localhost:3000` and add `http://localhost:3000/auth/callback` to the redirect allow list.
6. In your GitHub App settings, set the **user authorization callback URL** to `http://localhost:3000/api/github/oauth/callback` and the separate **setup URL** to `http://localhost:3000/api/github/install/callback`. Do not use the same callback for both. The app starts user authorization from inside DSC before starting the GitHub App installation flow, so leave automatic user authorization during installation disabled. Disable webhooks, subscribe to no events, allow installation on any account, and grant only Repository Contents: Read-only and Metadata: Read-only.
7. Set `PLATFORM_ADMIN_EMAILS` to the email address of the account you will use to approve Recruiter and College / TPO registrations. You can list multiple addresses separated by commas.
8. Run the commands below in the VS Code terminal (PowerShell):

   ```powershell
   npm install
   npm run typecheck
   npm run lint
   npm run dev
   ```

9. Open `http://localhost:3000`.

## Environment variables

See `.env.example` for the full placeholder list.

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_APP_URL` | Canonical application URL; use `http://localhost:3000` locally |
| `NEXT_PUBLIC_SUPABASE_URL` | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key (`sb_publishable_...`) |
| `SUPABASE_SECRET_KEY` | Supabase server-only secret key (`sb_secret_...`); required for protected server-side database operations |
| `GEMINI_API_KEY` | Google Gemini API key; server-side only |
| `GEMINI_MODEL` | Defaults to `gemini-3.8-flash` |
| `GITHUB_APP_ID` | Numeric GitHub App ID |
| `GITHUB_APP_SLUG` | GitHub App URL slug; defaults to `dynamic-skill-cast` |
| `GITHUB_CLIENT_ID` | GitHub App Client ID |
| `GITHUB_CLIENT_SECRET` | GitHub App client secret; server-side only |
| `GITHUB_APP_PRIVATE_KEY_BASE64` | Base64-encoded contents of the downloaded GitHub App `.pem` private key |
| `GITHUB_TOKEN_ENCRYPTION_KEY` | 32-byte (64 hex character) encryption key used to encrypt GitHub user tokens at rest |
| `PLATFORM_ADMIN_EMAILS` | Comma-separated email allow-list for `/admin` account approvals |

### Generate the local encryption key (PowerShell)

Run this from the project folder:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Copy the output into `GITHUB_TOKEN_ENCRYPTION_KEY` in `.env.local`.

### Encode your GitHub App private key (PowerShell)

After downloading the `.pem` file from GitHub, run this command with its actual local path:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes('C:\DSC\secrets\dynamic-skill-cast.private-key.pem'))
```

Copy the resulting Base64 string into `GITHUB_APP_PRIVATE_KEY_BASE64`. Keep the original `.pem` file in a private location and never commit or share it.

## GitHub student connection flow

1. A signed-in student clicks **Authorize GitHub**. DSC uses a state cookie and PKCE, requests an expiring GitHub App user token (`offline_access`), and encrypts access and refresh tokens before storing them.
2. The student clicks **Install app**. GitHub lets the student choose the repositories the Dynamic Skill-Cast GitHub App can read.
3. GitHub returns to the separate setup URL. The server verifies that the installation belongs to the already-authorized GitHub user and that the installation belongs to this GitHub App before saving its installation ID.
4. DSC creates short-lived installation tokens and reads only repositories made available to that installation. It does not request repository write permissions.
5. For an assessment, DSC sends repository metadata, README text, and a capped selection of source-code excerpts to the configured Gemini API. Gemini is instructed to treat all repository text as untrusted data and ignore embedded instructions.

**Student privacy:** private repository contents are used by the DSC server and the selected evidence is sent to Google Gemini to produce an assessment. Students see a confirmation before each repository analysis. Raw source files are not saved as application records. Assessment summaries are visible to recruiters only when a student enables a public profile. A student who joins a College / TPO institution explicitly consents to share their name, email, graduation year, and assessment summaries with that institution's administrators; they can leave the institution later.

## Roles and workflows

- **Student:** self-service registration; GitHub authorization and installation; selected repository listing; Gemini technical assessment; persisted assessment history; private/public recruiter visibility setting; optional institution membership.
- **Recruiter:** registration remains pending until a platform administrator approves it; create job openings; Gemini candidate-to-job matching against students who made their profiles public; match rationale and skill-gap signals; save candidates to a persistent shortlist.
- **College / TPO:** registration remains pending until approved; create one institution workspace; share an invite code; view students who voluntarily join, including batch-wise readiness summaries and assessment counts; students can leave later.
- **Platform administrator:** `/admin` is available only to email addresses in `PLATFORM_ADMIN_EMAILS`; approve or reject pending Recruiter and College / TPO accounts.

## Important scoring and matching limitations

- Gemini readiness and job-fit scores are advisory estimates based on the evidence supplied. They are not certifications, verified examinations, or automatic hiring decisions.
- Repository analysis inspects repository metadata, README text, and a limited number of source files. Very large monorepos may not have every file inspected.
- The application does not claim tests passed or code executed unless the repository evidence establishes that.
- Recruiter candidate matching uses up to 40 public student profiles per run and combines each candidate’s recent repository assessments; private student profiles are excluded. Matching does not infer protected traits, seniority, communication ability, personality, or work authorization from code.
- College analytics include only students who voluntarily join using the institution invite code. Students are not enrolled automatically.

## Security notes

- Keep `SUPABASE_SECRET_KEY`, `GEMINI_API_KEY`, `GITHUB_CLIENT_SECRET`, `GITHUB_APP_PRIVATE_KEY_BASE64`, `GITHUB_TOKEN_ENCRYPTION_KEY`, and the original GitHub `.pem` file private.
- `SUPABASE_SECRET_KEY` bypasses RLS and is used only in server-side route handlers and server components. Never prefix it with `NEXT_PUBLIC_` or import it into client components.
- GitHub user access and refresh tokens are encrypted with AES-256-GCM before being stored. The database role used by browser clients has no access to the GitHub connection table or its encrypted token records.
- Student email addresses are kept in a separate private contact table and are not part of recruiter-visible profiles.
- `.gitignore` excludes `.env*` (except `.env.example`), `.pem`, `.key`, `node_modules`, and build output.
- Before any public launch, configure production callback URLs, email delivery, backups, monitoring, rate limiting, and a security review.

## Troubleshooting

- **Supabase configuration missing:** check the variable names in `.env.local` and restart the dev server after editing it.
- **Database table not found:** run the entire initial SQL migration in Supabase SQL Editor before signing up or using the dashboards.
- **Email confirmation not arriving:** check Supabase Auth email settings and the spam folder. For local-only smoke tests, you can adjust the Supabase email confirmation setting; turn it back on before launch.
- **GitHub OAuth callback mismatch:** the user authorization callback must exactly match `http://localhost:3000/api/github/oauth/callback` locally.
- **GitHub installation callback mismatch:** the setup URL must exactly match `http://localhost:3000/api/github/install/callback` locally.
- **No repositories listed:** open the student dashboard and choose **Manage access** to revisit the GitHub installation and select repositories, then refresh the list.
- **Gemini request fails:** check that the API key is active, the selected model is available to your Google AI Studio project, and that the project has remaining quota.
- **Admin approval page redirects away:** set `PLATFORM_ADMIN_EMAILS` to the exact email address used to sign in, then restart Next.js.

## Validation

The project was checked with `npm run lint` and `npm run typecheck`. The production build could not be completed in the Linux packaging workspace because only the Windows Next.js native compiler package was present and external registry access was unavailable. The ZIP excludes `node_modules`; run `npm install` on your Windows machine to install the correct platform-specific dependencies, then run `npm run build` locally.
