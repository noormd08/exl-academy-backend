/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

const course = (track, key) => `course:demo-v2-${track}-${key}`
const program = track => `learningProgram:demo-v2-${track}`

// New fictional date/session evidence, not edits to the four undated baseline snapshots.
const LEGACY_TIMELINES = [
  { learnerId: 'DEMO_USER_001', loId: 'course:17048545', enrolledOn: '2026-09-02', startedOn: '2026-09-03', progressOn: '2026-09-03', minutes: [30] },
  { learnerId: 'DEMO_USER_001', loId: 'course:17048547', enrolledOn: '2026-09-04', startedOn: '2026-09-05', completedOn: '2026-09-05', minutes: [40, 35] },
  { learnerId: 'DEMO_USER_001', loId: 'learningProgram:170593', enrolledOn: '2026-09-02', minutes: [] },
  { learnerId: 'DEMO_USER_003', loId: 'course:16059668', enrolledOn: '2026-09-10', startedOn: '2026-09-11', completedOn: '2026-09-11', minutes: [45, 40] }
]

// Course tuples are explicit [catalog ID, progress percent, recorded session minutes].
const LEARNER_ACTIVITY_SEEDS = [
  {
    learnerId: 'DEMO_USER_001',
    baseDay: '2026-10-01',
    sessionsAvailable: true,
    programId: program('web'),
    courses: [
      [course('web', 'js-basics'), 100, [35, 25]],
      [course('web', 'js-functions'), 100, [35, 30]],
      [course('web', 'dom-events'), 100, [40, 35]],
      [course('web', 'react-components'), 45, [25, 20]],
      [course('web', 'react-state'), 0, []],
      [course('web', 'web-testing'), 0, []]
    ],
    goals: [
      { key: 'react-practice', title: 'Build testable React interfaces', description: 'Practice component composition and explain interface state changes using the seeded React learning work.', relatedLoIds: [course('web', 'react-components')], skill: 'React components', status: 'ACTIVE' },
      { key: 'aem-continuation', title: 'Continue AEM content-fragment practice', description: 'Continue the existing fictional AEM activity without rewriting its recorded progress or claiming a finished learning path.', relatedLoIds: ['course:17048545'], skill: 'AEM', status: 'ACTIVE' },
      { key: 'platform-literacy', title: 'Build Experience Platform literacy', description: 'Target the available Experience Platform foundation content as future learning, not an implied enrollment.', relatedLoIds: [course('content-platforms', 'aep-foundations')], skill: 'Adobe Experience Platform', status: 'ACTIVE' }
    ],
    completionCourseId: course('web', 'js-basics'),
    assessments: [{ key: 'react-practice-review', goalKey: 'react-practice', score: 78, dayOffset: 16 }],
    award: { key: 'web-interaction', loId: course('web', 'dom-events'), title: 'Demo award: Web interaction practice', description: 'An explicitly seeded fictional award supported by completion of the DOM interaction course, not a React qualification.', certificate: false }
  },
  {
    learnerId: 'DEMO_USER_002',
    baseDay: '2026-10-04',
    sessionsAvailable: true,
    programId: program('marketo-journeys'),
    courses: [
      [course('marketo-journeys', 'marketo-overview'), 100, [30, 25]],
      [course('marketo-journeys', 'marketo-lifecycle'), 100, [50, 45]],
      [course('marketo-journeys', 'marketo-segmentation'), 100, [40, 35]],
      [course('marketo-journeys', 'marketo-nurture'), 100, [50, 40]],
      [course('marketo-journeys', 'marketo-campaigns'), 65, [35, 20]],
      [course('marketo-journeys', 'marketo-reporting'), 0, []],
      [course('business-analysis', 'ba-questions'), 100, [35, 25]],
      [course('business-analytics', 'excel-formulas'), 30, [25]]
    ],
    goals: [
      { key: 'segmentation', title: 'Apply lifecycle and segmentation concepts', description: 'Connect the fictional Marketo sequence with explicit business-analysis questions and clear campaign criteria.', relatedLoIds: [program('marketo-journeys')], skill: 'Marketing segmentation', status: 'ACTIVE' },
      { key: 'spreadsheet-analysis', title: 'Improve spreadsheet analysis', description: 'Practice auditable Excel formulas to support an evidence-led business analysis rather than assume analytical proficiency.', relatedLoIds: [course('business-analytics', 'excel-formulas')], skill: 'Excel formulas', status: 'ACTIVE' }
    ],
    completionCourseId: course('marketo-journeys', 'marketo-overview'),
    assessments: [{ key: 'segmentation-review', goalKey: 'segmentation', score: 84, dayOffset: 20 }]
  },
  {
    learnerId: 'DEMO_USER_003',
    baseDay: '2026-11-05',
    sessionsAvailable: true,
    programId: program('workfront-collaboration'),
    courses: [
      [course('workfront-collaboration', 'collaboration-basics'), 0, []],
      [course('workfront-collaboration', 'workfront-workspaces'), 0, []],
      [course('workfront-collaboration', 'workfront-intake'), 0, []],
      [course('workfront-collaboration', 'workfront-proofing'), 0, []],
      [course('workfront-collaboration', 'review-handoffs'), 0, []],
      [course('workfront-collaboration', 'workfront-reports'), 0, []],
      [course('leadership', 'first-manager'), 100, [35, 25]]
    ],
    goals: [
      { key: 'proofing-process', title: 'Develop a clearer proofing process', description: 'Prepare for the explicitly enrolled Workfront collaboration program without treating the older completed course as its membership evidence.', relatedLoIds: [program('workfront-collaboration')], skill: 'Workfront proofing', status: 'ACTIVE' },
      { key: 'leadership-foundations', title: 'Complete management foundations practice', description: 'Acknowledge the seeded first-manager course completion as a limited learning goal, not a verified leadership qualification.', relatedLoIds: [course('leadership', 'first-manager')], skill: 'Management foundations', status: 'COMPLETED' }
    ],
    completionCourseId: course('leadership', 'first-manager'),
    assessments: [{ key: 'management-review', goalKey: 'leadership-foundations', score: 88, dayOffset: 16 }],
    award: { key: 'workfront-completion', loId: 'course:16059668', title: 'Demo award: Workfront completion', description: 'A separately seeded fictional award backed by the preserved Workfront completion and new synthetic timeline evidence.', certificate: false }
  },
  {
    learnerId: 'DEMO_USER_004',
    baseDay: '2026-10-10',
    sessionsAvailable: true,
    programId: program('python-statistics'),
    courses: [
      [course('python-statistics', 'python-basics'), 100, [35, 25]],
      [course('python-statistics', 'python-collections'), 100, [40, 35]],
      [course('python-statistics', 'python-functions'), 100, [45, 40]],
      [course('python-statistics', 'dataframes'), 100, [45, 35]],
      [course('python-statistics', 'summary-statistics'), 100, [30, 25]],
      [course('python-statistics', 'statistical-questions'), 100, [50, 40]],
      [course('sql-engineering', 'sql-select'), 55, [25, 20]],
      [course('machine-learning', 'ml-framing'), 0, []]
    ],
    goals: [
      { key: 'python-analysis', title: 'Complete the Python analysis sequence', description: 'Record completion of the explicit six-course Python and statistics program with each required course supporting the goal.', relatedLoIds: [program('python-statistics')], skill: 'Python fundamentals', status: 'COMPLETED' },
      { key: 'sql-querying', title: 'Practice reliable SQL queries', description: 'Continue explicit SQL practice with attention to filtering and missing-value meaning before claiming stronger capability.', relatedLoIds: [course('sql-engineering', 'sql-select')], skill: 'SQL querying', status: 'ACTIVE' },
      { key: 'ml-framing', title: 'Build machine-learning problem framing', description: 'Prepare a grounded learning target around the seeded introductory machine-learning course, without creating predictions about a person.', relatedLoIds: [course('machine-learning', 'ml-framing')], skill: 'ML problem framing', status: 'ACTIVE' }
    ],
    completionCourseId: course('python-statistics', 'python-basics'),
    assessments: [
      { key: 'python-initial', goalKey: 'python-analysis', score: 62, dayOffset: 9 },
      { key: 'python-review', goalKey: 'python-analysis', score: 91, dayOffset: 20 },
      { key: 'sql-review', goalKey: 'sql-querying', score: 73, dayOffset: 21 }
    ],
    award: { key: 'python-sequence', loId: program('python-statistics'), title: 'Demo award: Python analysis sequence', description: 'An explicit fictional program-completion award supported by all six required course completions, not an external certification.', certificate: true }
  },
  {
    learnerId: 'DEMO_USER_005',
    baseDay: '2026-10-15',
    sessionsAvailable: true,
    programId: program('figma-systems'),
    courses: [
      [course('figma-systems', 'figma-basics'), 100, [30, 25]],
      [course('figma-systems', 'figma-layout'), 100, [40, 35]],
      [course('figma-systems', 'figma-components'), 50, [35]],
      [course('figma-systems', 'design-tokens'), 0, []],
      [course('figma-systems', 'interaction-prototypes'), 0, []],
      [course('figma-systems', 'design-handoff'), 0, []],
      [course('ux-research', 'ux-framing'), 100, [30, 25]],
      [course('accessibility', 'accessibility-foundations'), 25, [20]]
    ],
    goals: [
      { key: 'figma-components', title: 'Develop reusable Figma component practice', description: 'Continue the explicit Figma and design-system sequence while keeping component practice distinct from a certified design assessment.', relatedLoIds: [program('figma-systems')], skill: 'Figma components', status: 'ACTIVE' },
      { key: 'accessibility', title: 'Strengthen accessibility foundations', description: 'Practice the explicitly started accessibility course and use fictional assessment evidence only where provided.', relatedLoIds: [course('accessibility', 'accessibility-foundations')], skill: 'Accessibility literacy', status: 'ACTIVE' }
    ],
    completionCourseId: course('figma-systems', 'figma-basics'),
    assessments: [
      { key: 'figma-review', goalKey: 'figma-components', score: 76, dayOffset: 18 },
      { key: 'accessibility-review', goalKey: 'accessibility', score: 55, dayOffset: 19 }
    ]
  },
  {
    learnerId: 'DEMO_USER_006',
    baseDay: '2026-11-01',
    sessionsAvailable: true,
    programId: program('experience-cloud'),
    courses: [
      [course('experience-cloud', 'experience-cloud-overview'), 100, [20, 25]],
      [course('experience-cloud', 'aep-marketing-context'), 100, [30, 25]],
      [course('experience-cloud', 'journey-orchestration'), 35, [30]],
      [course('experience-cloud', 'content-supply'), 0, []],
      [course('experience-cloud', 'consent-design'), 0, []],
      [course('experience-cloud', 'experience-measurement'), 0, []],
      [course('marketing-strategy', 'audience-research'), 100, [35, 25]],
      [course('marketing-strategy', 'campaign-briefs'), 45, [25]]
    ],
    goals: [
      { key: 'experience-journeys', title: 'Connect Experience Cloud and journey concepts', description: 'Use the fictional Experience Cloud program to connect marketing context with explicit customer-journey design practice.', relatedLoIds: [program('experience-cloud')], skill: 'Customer journey design', status: 'ACTIVE' },
      { key: 'campaign-briefs', title: 'Write clearer campaign briefs', description: 'Continue the recorded campaign-management activity without claiming a real campaign was launched or measured.', relatedLoIds: [course('marketing-strategy', 'campaign-briefs')], skill: 'Campaign management', status: 'ACTIVE' }
    ],
    completionCourseId: course('experience-cloud', 'experience-cloud-overview'),
    assessments: [{ key: 'journey-review', goalKey: 'experience-journeys', score: 69, dayOffset: 20 }]
  },
  {
    learnerId: 'DEMO_USER_007',
    baseDay: '2026-09-03',
    sessionsAvailable: true,
    programId: program('agile-scrum'),
    courses: [
      [course('agile-scrum', 'agile-values'), 100, [35, 25]],
      [course('agile-scrum', 'scrum-roles'), 100, [30, 25]],
      [course('agile-scrum', 'product-backlog'), 100, [50, 45]],
      [course('agile-scrum', 'sprint-planning'), 100, [50, 45]],
      [course('agile-scrum', 'daily-coordination'), 100, [40, 30]],
      [course('agile-scrum', 'retrospectives'), 100, [40, 30]],
      [course('delivery-risk', 'risk-identification'), 100, [45, 30]],
      [course('stakeholder-management', 'stakeholder-mapping'), 100, [30, 25]]
    ],
    goals: [
      { key: 'agile-sequence', title: 'Complete the Agile team foundations sequence', description: 'Recognize the explicit six-course program completion without presenting it as a Scrum certification or professional credential.', relatedLoIds: [program('agile-scrum')], skill: 'Scrum fundamentals', status: 'COMPLETED' },
      { key: 'stakeholder-alignment', title: 'Complete stakeholder mapping practice', description: 'Acknowledge the seeded stakeholder-mapping course evidence as a limited learning objective for project collaboration.', relatedLoIds: [course('stakeholder-management', 'stakeholder-mapping')], skill: 'Stakeholder mapping', status: 'COMPLETED' }
    ],
    completionCourseId: course('agile-scrum', 'agile-values'),
    assessments: [],
    award: { key: 'agile-sequence', loId: program('agile-scrum'), title: 'Demo award: Agile team foundations', description: 'A selected fictional award supported by the complete seeded program; it is not an official Scrum or project-management certification.', certificate: true }
  },
  {
    learnerId: 'DEMO_USER_008',
    baseDay: '2026-09-10',
    sessionsAvailable: false,
    programId: program('people-operations'),
    courses: [
      [course('people-operations', 'hr-services'), 100, null],
      [course('people-operations', 'onboarding-design'), 0, null],
      [course('people-operations', 'talent-needs'), 0, null],
      [course('people-operations', 'learning-program-design'), 0, null],
      [course('people-operations', 'people-metrics'), 0, null],
      [course('people-operations', 'people-privacy'), 0, null]
    ],
    goals: [
      { key: 'talent-needs', title: 'Review talent-development learning needs', description: 'Keep a paused development intention visible without inventing recent study time for the older seeded activity.', relatedLoIds: [program('people-operations')], skill: 'Talent needs analysis', status: 'PAUSED' },
      { key: 'people-analytics', title: 'Build people-analytics foundations', description: 'Target the explicitly enrolled people-metrics course while keeping proficiency and session time unavailable.', relatedLoIds: [course('people-operations', 'people-metrics')], skill: 'People analytics', status: 'ACTIVE' }
    ],
    completionCourseId: course('people-operations', 'hr-services'),
    assessments: []
  },
  {
    learnerId: 'DEMO_USER_009',
    baseDay: '2026-11-04',
    sessionsAvailable: true,
    programId: program('cloud-devops'),
    courses: [
      [course('cloud-devops', 'cloud-basics'), 100, [35, 25]],
      [course('cloud-devops', 'cloud-networks'), 100, [45, 35]],
      [course('cloud-devops', 'cloud-identity'), 100, [40, 30]],
      [course('cloud-devops', 'aws-foundations'), 60, [25, 20]],
      [course('cloud-devops', 'azure-foundations'), 0, []],
      [course('cloud-devops', 'delivery-pipelines'), 0, []],
      [course('cloud-devops', 'infrastructure-code'), 35, [20]]
    ],
    goals: [
      { key: 'cloud-foundations', title: 'Build cross-cloud infrastructure foundations', description: 'Continue the explicit AWS and Azure program sequence with recorded progress rather than inferred cloud proficiency.', relatedLoIds: [program('cloud-devops')], skill: 'AWS fundamentals', status: 'ACTIVE' },
      { key: 'infrastructure-code', title: 'Practice infrastructure-as-code review', description: 'Develop the explicitly started infrastructure review activity without deploying resources or assuming privileged access.', relatedLoIds: [course('cloud-devops', 'infrastructure-code')], skill: 'Infrastructure as code', status: 'ACTIVE' },
      { key: 'azure-literacy', title: 'Develop Azure resource literacy', description: 'Keep the enrolled Azure foundation course as a learning target, not a completed skill or credential.', relatedLoIds: [course('cloud-devops', 'azure-foundations')], skill: 'Azure fundamentals', status: 'ACTIVE' }
    ],
    completionCourseId: course('cloud-devops', 'cloud-basics'),
    assessments: [{ key: 'aws-review', goalKey: 'cloud-foundations', score: 80, dayOffset: 21 }]
  },
  {
    learnerId: 'DEMO_USER_010',
    baseDay: '2026-11-23',
    sessionsAvailable: true,
    courses: [
      [course('professional-foundations', 'workplace-onboarding'), 20, [15]],
      [course('cloud-devops', 'cloud-basics'), 0, []]
    ],
    goals: [
      { key: 'workplace-foundations', title: 'Build workplace onboarding confidence', description: 'Begin the small seeded onboarding activity and use its explicit session record rather than a fabricated onboarding achievement.', relatedLoIds: [course('professional-foundations', 'workplace-onboarding')], skill: 'Workplace onboarding', status: 'ACTIVE' },
      { key: 'technology-foundations', title: 'Explore foundational cloud concepts', description: 'Keep introductory technology learning as an enrolled target without creating a program membership or assessment.', relatedLoIds: [course('cloud-devops', 'cloud-basics')], skill: 'Cloud architecture', status: 'ACTIVE' }
    ],
    assessments: []
  }
]

module.exports = { LEARNER_ACTIVITY_SEEDS, LEGACY_TIMELINES }
