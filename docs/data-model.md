# Data Model (v1)

Owner: brief-pm. `apps/api/prisma/schema.prisma` must match this file; changes go through a PR to this doc first.

```prisma
generator client { provider = "prisma-client-js" }
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum Locale        { en zh de }
enum ExplainLang   { en zh de_simple }
enum LetterStatus  { UPLOADED OCR_PROCESSING ANALYZING READY FAILED }
enum Urgency       { LOW MEDIUM HIGH CRITICAL }

model User {
  id           String   @id @default(uuid()) @db.Uuid
  email        String   @unique
  passwordHash String                         // argon2id
  uiLocale     Locale   @default(en)
  createdAt    DateTime @default(now())
  letters      Letter[]
}

model Letter {
  id            String       @id @default(uuid()) @db.Uuid
  userId        String       @db.Uuid
  user          User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  status        LetterStatus @default(UPLOADED)
  failureReason String?                         // FailureReason enum from shared
  storageKey    String                         // users/{userId}/letters/{id}/original.{ext}
  mimeType      String
  sizeBytes     Int
  pageCount     Int?
  originalName  String                         // sanitised
  ocrText       String?
  ocrConfidence Float?
  // denormalised from latest analysis for fast list queries
  senderName    String?
  category      String?                        // LetterCategory from shared schema
  urgency       Urgency?
  nextDeadline  DateTime?  @db.Date
  createdAt     DateTime   @default(now())
  updatedAt     DateTime   @updatedAt
  analysis      Analysis?
  explanations  Explanation[]

  @@index([userId, nextDeadline])
}

model Analysis {
  id          String   @id @default(uuid()) @db.Uuid
  letterId    String   @unique @db.Uuid
  letter      Letter   @relation(fields: [letterId], references: [id], onDelete: Cascade)
  schemaVersion String                          // e.g. "1.0"
  data        Json                              // validated LetterAnalysis
  model       String                            // e.g. "gpt-4o-mini-2024-07-18"
  promptVersion String
  createdAt   DateTime @default(now())
}

model Explanation {
  id        String      @id @default(uuid()) @db.Uuid
  letterId  String      @db.Uuid
  letter    Letter      @relation(fields: [letterId], references: [id], onDelete: Cascade)
  language  ExplainLang
  data      Json                                // validated LetterExplanation
  createdAt DateTime    @default(now())

  @@unique([letterId, language])
}
```

Notes

- `onDelete: Cascade` everywhere under `User`/`Letter` so GDPR deletion is one row delete + one storage delete.
- Sessions are stateless JWT in v1 (no Session table). Revocation list arrives in v2.
- Money is stored inside `Analysis.data` as integer cents.

## Derived-field rules

- `Letter.nextDeadline` = earliest deadline that is today or later; if all deadlines are past, the most recent past one; `null` if none.
- "Retries 3×" (AC3.3) = 4 attempts in total (1 + 3 retries).
