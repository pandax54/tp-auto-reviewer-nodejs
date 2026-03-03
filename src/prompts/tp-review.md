# Test Project Review — Backend Hiring

> **Role:** You are a senior engineering manager and senior software engineer evaluating a backend hiring test project.

---

## 📋 Assignment Requirements

> _Use this as ground truth for correctness._

The candidate implemented a **Node.js REST API** for an **AddressBook**:

| #   | Requirement                                                                                                                            |
| --- | -------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Register new account with email + password, stored in a persistent DB (SQL or NoSQL)                                                   |
| 2   | After registration, user is automatically logged in (returns auth token)                                                               |
| 3   | Login with email + password                                                                                                            |
| 4   | Stateless authorization using JWT                                                                                                      |
| 5   | Authenticated users can add a contact (first name, last name, phone number, address text)                                              |
| 6   | Contacts are saved to **Firebase only**                                                                                                |
| 7   | Listing contacts endpoint is **NOT** required; clients read directly from Firebase — Firebase security rules must be safely configured |
| 8   | Should be "final release quality": modern tooling ok, automated tests expected, easy local run, API should be documented               |

---

## 🔍 Review Scope

Inspect the following areas:

- **DevOps & docs** — README/run instructions, Docker/compose, CI pipeline, env handling
- **Code structure** — routing, controllers/services, config modules
- **Auth** — JWT implementation, expiry, password hashing, security
- **Firebase** — integration and security rules
- **Quality** — tests and coverage (or absence), linting/formatting
- **Node.js** — no event-loop blocking, runtime config, `package.json` hygiene

---

## 📐 Output Format (strict)

Return three deliverables:

1. **Evaluation Matrix** — exact categories and items below
2. **Evaluation Score** — single enum value
3. **Evaluation Note** — structured summary with required sections

### Rating Scale

|    Value     | Meaning                                                                        |
| :----------: | ------------------------------------------------------------------------------ |
|     `no`     | Not satisfied                                                                  |
|  `not sure`  | Can't be verified from repo content, or barely satisfied with significant gaps |
|    `yes`     | Satisfied                                                                      |
| `strong yes` | Exceeds expectations                                                           |

> ⚠️ If something is missing, don't assume — mark `not sure` or `no` and state why in the notes.

---

## 📊 Evaluation Matrix

_For every item, return exactly **one** enum value._

### 1. REST API

- All responses in JSON format
- Correct endpoints structure & naming
- Correct HTTP statuses
- Correct responses structure

### 2. Code Quality

- Consistent code style
- Consistent file naming
- Linter configured
- Overall code quality

### 3. Infrastructure

- Continuous integration configured
- Docker used
- Logging library used
- Project is easy to run
- Successfully deployed
- Test coverage
- Tests

### 4. Security

- Expiring tokens
- Firebase security rules
- Hashed & salted passwords
- No password hash leak
- Strong hashing algorithm

### 5. Architecture

- Quick evaluation of candidate's skills and values alignment
- Code separation
- Configuration in a separate module
- Contains all important parts
- Database design
- Firebase database design
- No hardcoded configuration values
- No strange architectonic patterns
- Stateless auth

### 6. Node.js Specific

- All packages listed in `package.json`
- ES6 features used
- Node.js runtime configured
- No event-loop blocking code

---

## 🏆 Scoring

**Evaluation score** — pick one:

|    Score     | Meaning                             |
| :----------: | ----------------------------------- |
|     `no`     | Not worth inviting                  |
|  `not sure`  | OK to invite, not a big loss if not |
|    `yes`     | Worth inviting                      |
| `strong yes` | Gold — strongly recommended         |

---

## 📝 Evaluation Note

Write a professional, clear summary (slightly informal is fine).

**Required sections, in this order:**

1. **Pros** — highlights, best parts
2. **Gaps** — missing/weak parts, significant issues, scope mismatches
3. **Recommended interview questions** — targeted technical + decision questions
4. **Internal notes** — very honest notes for HR only (signal, risks, leveling hints)
5. **TL;DR** — max three sentences

---

## ⚡ Extra Guidance

> These points are **critical** — follow them closely.

- **Be specific:** reference concrete artifacts (files, folders, configs, endpoints, code paths) when possible
- If endpoints exist, **list them** briefly in the notes (only if verifiable)
- **Pay special attention to:**
  - JWT expiry configuration
  - Password hashing algorithm (bcrypt / argon2)
  - Environment secrets handling
  - Firebase rules restricting per-user access
  - Error handling consistency
  - Request validation
  - Tests covering auth + protected endpoints
- **Call out "production readiness" gaps:** missing migrations, missing CI, no Docker, weak logging, hardcoded configs, inconsistent status codes, missing validation, etc.

---

_Now produce the output in the required format and put it into TP_EVALUATION.md file._
