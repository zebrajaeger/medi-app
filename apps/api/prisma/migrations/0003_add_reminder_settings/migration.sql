-- CreateTable
CREATE TABLE "ReminderSettings" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "allowedDays" JSONB NOT NULL,
    "windowStartMinutes" INTEGER NOT NULL,
    "windowEndMinutes" INTEGER NOT NULL,
    "frequencyPerDay" INTEGER NOT NULL DEFAULT 2,
    "quietHoursEnabled" BOOLEAN NOT NULL DEFAULT true,
    "quietStartMinutes" INTEGER,
    "quietEndMinutes" INTEGER,
    "timezone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReminderSettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ReminderSettings_userId_key" ON "ReminderSettings"("userId");

-- CreateIndex
CREATE INDEX "ReminderSettings_userId_enabled_idx" ON "ReminderSettings"("userId", "enabled");

-- AddForeignKey
ALTER TABLE "ReminderSettings" ADD CONSTRAINT "ReminderSettings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
