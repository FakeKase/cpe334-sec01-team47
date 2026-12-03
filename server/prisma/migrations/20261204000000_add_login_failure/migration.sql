-- SR-03 §2.4 (NFR-14): failed logins, kept so the count survives a restart and a redeploy (NFR-07). Additive: drop the table to roll back.
CREATE TABLE "LoginFailure" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "failedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "LoginFailure_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LoginFailure_email_failedAt_idx" ON "LoginFailure"("email", "failedAt");
