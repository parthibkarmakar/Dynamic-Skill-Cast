
# Security Policy

## Dynamic Skill-Cast (DSC)

Security and privacy are important priorities for Dynamic Skill-Cast.

We take security vulnerabilities seriously and encourage responsible disclosure.

## Supported Versions

Security updates and vulnerability assessments are focused on the actively maintained version of Dynamic Skill-Cast.

| Version | Support |
|---|---|
| Current development version | Supported |
| Older versions | Not guaranteed |

## Reporting a Vulnerability

If you discover a potential security vulnerability, please report it privately to the project owner.

Do not publicly disclose vulnerabilities before they have been investigated and addressed.

When reporting a vulnerability, include:

- A clear description of the issue.
- Steps to reproduce the vulnerability.
- Potential security impact.
- Relevant screenshots or supporting evidence, if available.
- Suggested mitigation, if known.

## Security-Sensitive Areas

The following components require particular attention:

### Authentication and Authorization
- Supabase authentication.
- Role-based dashboard access.
- Account approval and suspension.
- Protected server-side API routes.

### GitHub Integration
- OAuth authorization.
- GitHub App installation verification.
- Access and refresh token encryption.
- Repository permission restrictions.

### Database Security
- Supabase Row Level Security (RLS).
- Student assessment access policies.
- Institution membership permissions.
- Recruiter profile visibility.

### API and Environment Security
- Gemini API credentials.
- Supabase server-side secret keys.
- GitHub App private keys.
- Token encryption keys.
- Environment variable protection.

## Security Guidelines

- Never commit API keys, passwords, or private keys.
- Never expose server-side secrets through client-side code.
- Keep dependencies updated.
- Validate and authorize all sensitive server-side operations.
- Apply the principle of least privilege.
- Maintain appropriate database access policies.
- Protect student information and assessment data.
- Avoid logging sensitive credentials or personal information.

## Student Privacy

Student assessment information must remain protected by the platform's access-control policies.

Recruiter visibility and institution assessment sharing must respect the student's individual privacy settings.

Unauthorized access to private repository information or student assessment data is strictly prohibited.

## Response Process

Reported vulnerabilities will be reviewed by the project owner or authorized maintainers.

The response process may include:

1. Reviewing the report.
2. Assessing the security impact.
3. Reproducing and validating the issue.
4. Developing an appropriate fix.
5. Testing the fix.
6. Releasing the security improvement.

## Contact

Security reports should be submitted privately to the project owner through an authorized communication channel.

Do not include passwords, API keys, access tokens, or other live credentials in vulnerability reports.

---

Dynamic Skill-Cast is proprietary software.

All rights reserved.

- The project is proprietary software governed by the All Rights Reserved license.