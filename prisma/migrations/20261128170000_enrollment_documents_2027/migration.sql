CREATE TABLE "EnrollmentDocuments" (
    "tenantId" TEXT NOT NULL,
    "guardianId" UUID NOT NULL,
    "enrollmentId" INTEGER NOT NULL,
    "version" TEXT NOT NULL,
    "formAt" TIMESTAMP(3),
    "contractAt" TIMESTAMP(3),
    "authorizationsAt" TIMESTAMP(3),
    CONSTRAINT "EnrollmentDocuments_pkey" PRIMARY KEY ("tenantId","guardianId","enrollmentId","version"),
    CONSTRAINT "EnrollmentDocuments_guardianId_fkey" FOREIGN KEY ("guardianId") REFERENCES "GuardianUser"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
