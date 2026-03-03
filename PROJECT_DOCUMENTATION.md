# TP Auto Reviewer - Project Documentation

## Overview

`tp-auto-reviewer` automatically:

1. Polls GitHub repository invitations.
2. Accepts invitation and clones repository.
3. Reads repository context and sends it to Anthropic for evaluation.
4. Extracts final evaluation score from markdown output.
5. Stores evaluation artifacts (markdown + repo zip) in S3.
6. Persists review metadata in PostgreSQL (via Prisma).
7. Sends Slack and email notifications.

## Main flow

1. Poll cron starts from `src/cron/invitation-poller.ts`.
2. Invitations are processed in `src/services/review.service.ts`.
3. Prompt template is selected by department in `src/services/ai.service.ts`.
4. Score extraction runs through `src/services/score.service.ts`.
5. S3 upload/download runs through `src/services/s3.service.ts`.
6. API routes are defined in `src/index.ts`.

## Environment configuration

Core env values:

- GitHub: `GITHUB_TOKEN`
- Anthropic: `ANTHROPIC_API_KEY`
- Email: `RESEND_API_KEY`, `NOTIFICATION_EMAIL`, `FROM_EMAIL`
- Database: `DATABASE_URL`
- Scheduler: `POLL_INTERVAL_CRON`, `PORT`
- Optional markdown file generation: `GENERATE_MARKDOWN_FILES`
- S3: `ENABLE_S3_STORAGE`, `AWS_REGION`, `AWS_S3_BUCKET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`
- Department defaults: `SUPPORTED_DEPARTMENTS`

## API endpoints

### Health and operations

- `GET /health`
- `POST /trigger-poll`

### Reviews

- `GET /reviews`
- `GET /reviews/:id`
- `POST /reviews/:id/retry`
  - Body (optional): `{ "department": "BE" }`
- `POST /reviews/:id/resend-email`
- `POST /reviews/:id/generate-markdown`
- `GET /reviews/:id/download-markdown`
- `GET /reviews/:id/download-zip`

### Prompt templates

- `GET /prompt-templates`
- `POST /prompt-templates`
  - Body: multipart form-data with `department` and `file` (`.md`)
- `GET /prompt-templates/:department`
- `PUT /prompt-templates/:department`
  - Body: multipart form-data with `file` (`.md`)
- `PUT /prompt-templates/:department/upsert`
  - Body: multipart form-data with `file` (`.md`)
- `POST /prompt-templates/:department/upsert`
  - Body: multipart form-data with `file` (`.md`)
- `DELETE /prompt-templates/:department`

### Departments

- `GET /departments`
- `POST /departments`
  - Body: `{ "department": "FE" }`


### 6) New/updated API endpoints

#### Existing endpoints (kept)

- `GET /health`
- `GET /reviews`
- `GET /reviews/:id`
- `POST /trigger-poll`
- `POST /reviews/:id/retry` (enhanced with optional `department` in body)
- `POST /reviews/:id/resend-email`
- `POST /reviews/:id/generate-markdown`

#### New endpoints

- `GET /reviews/:id/download-markdown`  
  Downloads markdown content from S3 (returns `text/markdown`).
- `GET /reviews/:id/download-zip`  
  Downloads repo zip from S3 and returns local downloaded file path.
- `GET /prompt-templates`  
  Lists all prompt templates.
- `POST /prompt-templates`  
  Creates a prompt template (`department`, `template`).
- `GET /prompt-templates/:department`  
  Gets one template by department.
- `PUT /prompt-templates/:department`  
  Updates template for department.
- `DELETE /prompt-templates/:department`  
  Deletes template by department.
- `GET /departments`  
  Lists supported runtime departments.
- `POST /departments`  
  Adds a department at runtime.
  

## Notes on template selection

- If review department is `BE`, BE prompt template is loaded from DB.
- If department is undefined/null, no template prefix is injected.
- On retry, department can be manually passed and persisted for that review.
- Automatic selector currently assigns `BE` when repository name matches `address book` variants (`address-book`, `addressBook`, `address_book`, `addressbook`).
- Selector rules are centralized in `src/services/department-selector.service.ts` for easier extension.

## Updating BE template in S3 + DB

Use one call:

- `POST /prompt-templates/BE/upsert`
- Content-Type: `multipart/form-data`
- Field name: `file`
- Example:

```bash
curl -X POST 'http://localhost:3008/prompt-templates/BE/upsert' \
  --header 'Content-Type: multipart/form-data' \
  --form file=@/absolute/path/to/tp-review.md
```

Behavior:

1. uploads the markdown to S3,
2. updates `markdownS3URL`,
3. creates/updates the `prompt_template` row for `BE`.

## Suggested operational checklist

1. Run `npm run db:generate`
2. Run `npm run db:push`
3. Run `npm run build`
4. Start app with `npm run dev`
5. Use `/trigger-poll` for manual testing
