import { addDays, weekStart, type DateString } from '@sadhana/shared';
import type {
  AdminAnnouncementRow,
  AdminBatch,
  AdminCenter,
  AdminDataset,
  AdminDevoteeRow,
  AuditLogRow,
  DevoteeCardRecord,
  LoginEventRecord,
  ScoringRuleRow,
  StaffMemberRow,
} from './adminData';

export function buildTestOnlyDataset(today: DateString): AdminDataset {
  const c1: AdminCenter = { id: '10000000-0000-0000-0000-000000000001', name: 'TEST_ONLY Mumbai Center' };
  const c2: AdminCenter = { id: '10000000-0000-0000-0000-000000000002', name: 'TEST_ONLY Pune Center' };
  const b1: AdminBatch = { id: '20000000-0000-0000-0000-000000000001', centerId: c1.id, name: 'TEST_ONLY Batch A', excludeFromAverages: false };
  const b2: AdminBatch = { id: '20000000-0000-0000-0000-000000000002', centerId: c1.id, name: 'TEST_ONLY Sahadev', excludeFromAverages: true };
  const b3: AdminBatch = { id: '20000000-0000-0000-0000-000000000003', centerId: c2.id, name: 'TEST_ONLY Batch B', excludeFromAverages: false };

  const currentWeek = weekStart(today);
  const yesterday = addDays(today, -1);
  const tenDaysAgo = addDays(today, -10);
  const thirtyDaysAgo = addDays(today, -30);

  const devotees: AdminDevoteeRow[] = [
    {
      userId: '30000000-0000-0000-0000-000000000001',
      displayName: 'TEST_ONLY Devotee One',
      email: 'devotee@test.invalid',
      centerId: c1.id,
      centerName: c1.name,
      batchId: b1.id,
      batchName: b1.name,
      joinedOn: thirtyDaysAgo,
      excludedFromAverages: false,
      percentage: null,
      filledDates: [currentWeek, yesterday, today],
      lastActivityDate: today,
      status: 'active',
      accessUntil: null,
      isUnder18: false,
      guardianConfirmed: false,
      lastSeenAt: `${today}T14:20:00+05:30`,
      lastEntryDate: today,
      supportCode: '30000001',
    },
    {
      userId: '30000000-0000-0000-0000-000000000010',
      displayName: 'TEST_ONLY Devotee Quiet',
      email: 'quiet@test.invalid',
      centerId: c1.id,
      centerName: c1.name,
      batchId: b1.id,
      batchName: b1.name,
      joinedOn: thirtyDaysAgo,
      excludedFromAverages: false,
      percentage: null,
      filledDates: [],
      lastActivityDate: tenDaysAgo,
      status: 'active',
      accessUntil: null,
      isUnder18: false,
      guardianConfirmed: false,
      lastSeenAt: `${tenDaysAgo}T20:05:00+05:30`,
      lastEntryDate: tenDaysAgo,
      supportCode: '30000010',
    },
    {
      userId: '30000000-0000-0000-0000-000000000011',
      displayName: 'TEST_ONLY Sahadev Member',
      email: 'sahadev@test.invalid',
      centerId: c1.id,
      centerName: c1.name,
      batchId: b2.id,
      batchName: b2.name,
      joinedOn: thirtyDaysAgo,
      excludedFromAverages: true,
      percentage: null,
      filledDates: [today],
      lastActivityDate: today,
      status: 'active',
      accessUntil: null,
      isUnder18: false,
      guardianConfirmed: false,
      lastSeenAt: `${today}T07:30:00+05:30`,
      lastEntryDate: today,
      supportCode: '30000011',
    },
    {
      userId: '30000000-0000-0000-0000-000000000005',
      displayName: 'TEST_ONLY Under Eighteen',
      email: 'minor@test.invalid',
      centerId: c2.id,
      centerName: c2.name,
      batchId: b3.id,
      batchName: b3.name,
      joinedOn: today,
      excludedFromAverages: false,
      percentage: null,
      filledDates: [],
      lastActivityDate: null,
      status: 'pending',
      accessUntil: null,
      isUnder18: true,
      guardianConfirmed: false,
      lastSeenAt: null,
      lastEntryDate: null,
      supportCode: '30000005',
    },
    {
      userId: '30000000-0000-0000-0000-000000000002',
      displayName: 'TEST_ONLY Pending Adult',
      email: 'pending@test.invalid',
      centerId: c2.id,
      centerName: c2.name,
      batchId: b3.id,
      batchName: b3.name,
      joinedOn: today,
      excludedFromAverages: false,
      percentage: null,
      filledDates: [],
      lastActivityDate: null,
      status: 'pending',
      accessUntil: null,
      isUnder18: false,
      guardianConfirmed: false,
      lastSeenAt: null,
      lastEntryDate: null,
      supportCode: '30000002',
    },
  ];

  const cardsByUser: Record<string, DevoteeCardRecord[]> = {
    '30000000-0000-0000-0000-000000000001': [
      {
        id: 'card-1',
        cardDate: today,
        complete: true,
        scoreBlocked: true,
        testOnly: true,
        percentage: null,
        dimensions: { soul: null, body: null, seva: null, reading: null, hearing: null },
        unlocked: false,
      },
      {
        id: 'card-2',
        cardDate: yesterday,
        complete: true,
        scoreBlocked: true,
        testOnly: true,
        percentage: null,
        dimensions: { soul: null, body: null, seva: null, reading: null, hearing: null },
        unlocked: false,
      },
    ],
  };

  const loginEventsByUser: Record<string, LoginEventRecord[]> = {
    '30000000-0000-0000-0000-000000000001': [
      { id: 'le-1', provider: 'email', createdAt: `${today}T06:45:00+05:30` },
      { id: 'le-2', provider: 'email', createdAt: `${yesterday}T21:10:00+05:30` },
    ],
  };

  const staff: StaffMemberRow[] = [
    {
      userId: '30000000-0000-0000-0000-000000000008',
      fullName: 'TEST_ONLY Admin One',
      email: 'radha_govinda@test.invalid',
      role: 'admin',
      centerId: null,
      centerName: 'All centers',
      totpEnrolled: true,
      status: 'active',
      accessUntil: null,
    },
    {
      userId: '30000000-0000-0000-0000-000000000006',
      fullName: 'TEST_ONLY In Charge One',
      email: 'inchargetest1@test.invalid',
      role: 'in_charge',
      centerId: c1.id,
      centerName: c1.name,
      totpEnrolled: true,
      status: 'active',
      accessUntil: null,
    },
  ];

  const scoringRules: ScoringRuleRow[] = [
    {
      id: 'rule-1',
      batchId: b1.id,
      batchName: b1.name,
      effectiveFrom: '2026-01-01',
      requiredFields: ['sleep', 'wake'],
      isTestOnly: true,
      blockedReason: 'Provisional scores: official chart pending',
    },
    {
      id: 'rule-2',
      batchId: b3.id,
      batchName: b3.name,
      effectiveFrom: '2026-01-01',
      requiredFields: ['sleep', 'wake'],
      isTestOnly: true,
      blockedReason: 'Provisional scores: official chart pending',
    },
  ];

  const auditLog: AuditLogRow[] = [
    {
      id: 'audit-1',
      createdAt: `${today}T09:15:00+05:30`,
      actorLabel: 'radha_govinda@test.invalid',
      action: 'create_announcement',
      targetLabel: 'All centers',
      detailSummary: 'Preview audit entry',
    },
    {
      id: 'audit-2',
      createdAt: `${yesterday}T18:40:00+05:30`,
      actorLabel: 'inchargetest1@test.invalid',
      action: 'unlock_date',
      targetLabel: 'devotee@test.invalid',
      detailSummary: `card_date=${yesterday}`,
    },
  ];

  const announcements: AdminAnnouncementRow[] = [
    {
      id: 'post-1',
      audienceLabel: 'All active devotees',
      centerId: null,
      batchId: null,
      title: 'Evening Sangha Schedule',
      body: 'Join the weekly reading session at 7:30 PM IST.',
      linkUrl: null,
      publishAt: `${today}T10:00:00+05:30`,
      deletedAt: null,
      stats: { sent: 3, reached: 2, failed: 0, seen: 2, acknowledged: 1 },
    },
  ];

  return {
    centers: [c1, c2],
    batches: [b1, b2, b3],
    devotees,
    cardsByUser,
    loginEventsByUser,
    staff,
    scoringRules,
    auditLog,
    announcements,
    centerStats: [],
    inactiveRows: [
      {
        userId: '30000000-0000-0000-0000-000000000010',
        displayName: 'TEST_ONLY Devotee Quiet',
        email: 'quiet@test.invalid',
        centerId: c1.id,
        centerName: c1.name,
        batchId: b1.id,
        batchName: b1.name,
        joinedOn: thirtyDaysAgo,
        lastEntryDate: tenDaysAgo,
        lastSeenAt: `${tenDaysAgo}T20:05:00+05:30`,
      },
    ],
    todayFilledUserIds: devotees.filter((d) => d.filledDates.includes(today)).map((d) => d.userId),
    overview: {
      centerId: null,
      centerName: null,
      weekStart: currentWeek,
      today,
      updatedAt: `${today}T20:10:00+05:30`,
      filledCount: devotees.filter((d) => d.status === 'active' && d.filledDates.length > 0).length,
      totalCount: devotees.filter((d) => d.status === 'active').length,
      notFilledCount: devotees.filter((d) => d.status === 'active' && d.filledDates.length === 0).length,
      inactiveCount: 1,
      pendingCount: devotees.filter((d) => d.status === 'pending').length,
      pendingGuardianCount: 1,
      centerAverage: {
        eligibleCount: devotees.filter((d) => d.status === 'active' && !d.excludedFromAverages).length,
        averagePercentage: 78,
        minMembersRequired: 5,
        computedAt: `${today}T20:10:00+05:30`,
      },
      followUp: [
        {
          userId: '30000000-0000-0000-0000-000000000010',
          displayName: 'TEST_ONLY Devotee Quiet',
          centerName: c1.name,
          batchName: b1.name,
          status: 'active',
          lastEntryDate: tenDaysAgo,
          reason: 'Inactive 7+ days',
          supportCode: '30000010',
        },
      ],
      participation14d: [
        { date: today, filledCount: 2, totalCount: 3 },
      ],
      weakestPractice: { key: 'reading', label: 'Reading', averagePct: 62.5, devoteeCount: 5 },
    },
    runtimeConfig: {
      minAndroidVersion: '1.0.0',
      minAndroidCode: 1,
      apkDownloadUrl: '',
      maintenanceMessage: '',
      pauseReminders: false,
      pauseAnnouncements: false,
      pauseSignup: false,
    },
  };
}
