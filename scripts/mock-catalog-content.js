/*
Copyright 2026 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0.
*/

// Fixed instructional scopes, not random durations or inferred session schedules.
const LESSON_TYPES = Object.freeze({
  primer: { difficulty: 'Beginner', durationMinutes: 45, deliveryFormat: 'On-Demand', activity: 'Use a fictional workplace example to check understanding and explain the key decisions.' },
  foundation: { difficulty: 'Beginner', durationMinutes: 60, deliveryFormat: 'On-Demand', activity: 'Complete a guided fictional exercise and document the reasoning behind the result.' },
  lab: { difficulty: 'Intermediate', durationMinutes: 90, deliveryFormat: 'On-Demand', activity: 'Work through a hands-on fictional case and review the result against explicit acceptance criteria.' },
  workshop: { difficulty: 'Intermediate', durationMinutes: 120, deliveryFormat: 'VILT', activity: 'Develop a solution in a facilitated fictional group exercise and compare the trade-offs.' },
  clinic: { difficulty: 'Intermediate', durationMinutes: 90, deliveryFormat: 'Instructor-Led', activity: 'Review a fictional case with a demo facilitator and practice explaining an improved approach.' },
  advanced: { difficulty: 'Advanced', durationMinutes: 120, deliveryFormat: 'On-Demand', activity: 'Analyze competing approaches in a fictional scenario and justify a robust implementation plan.' },
  studio: { difficulty: 'Advanced', durationMinutes: 180, deliveryFormat: 'Blended', activity: 'Combine independent preparation with a facilitated fictional project review and a documented improvement.' }
})

// Row columns: stable key | title | instructional scope | focus skill | outcome | optional prerequisite keys.
const CURRICULUM = [
  {
    key: 'web',
    category: 'Technology',
    subcategory: 'Web Development',
    skill: 'Web application engineering',
    programTitle: 'JavaScript and React Interface Engineering',
    programDescription: 'A fictional six-course journey from JavaScript values and functions to interactive browser behavior, React components and tested state changes. Build a small interface in stages without claiming an official vendor qualification.',
    sequence: ['js-basics', 'js-functions', 'dom-events', 'react-components', 'react-state', 'web-testing'],
    lessons: `
js-basics|JavaScript Values and Control Flow|foundation|JavaScript fundamentals|Trace values, branching and iteration to explain how a small browser-side calculation behaves
js-functions|JavaScript Functions and Module Boundaries|foundation|JavaScript modules|Separate reusable functions from application wiring and define clear inputs, outputs and module responsibilities|js-basics
dom-events|DOM Events and Interface State|lab|DOM event handling|Connect accessible browser controls to explicit state changes while avoiding duplicated event handlers|js-functions
react-components|React Component Composition|lab|React components|Compose reusable React interfaces with props and clear ownership of rendering responsibilities|dom-events
react-state|React State and Effect Lifecycles|workshop|React state management|Model component state transitions and review when effects need cleanup or should be avoided|react-components
web-testing|Testing Interactive Web Behavior|clinic|Web behavior testing|Design tests for user-visible interactions, state boundaries and unsuccessful interface requests|react-state
semantic-html|Semantic HTML for Content Interfaces|primer|Semantic HTML|Choose document landmarks and content elements that communicate page structure without visual styling
responsive-css|Responsive CSS Grid and Flexbox|lab|Responsive CSS|Build layouts that reflow with content length and available space instead of relying on fixed card widths
javascript-async|Asynchronous JavaScript and Cancellation|lab|Asynchronous JavaScript|Coordinate promises, abort signals and result ordering so older requests cannot replace current content|js-functions
web-accessibility|Accessible Web Interaction Patterns|workshop|Accessible interactions|Review focus movement, control names and keyboard behavior across a small interactive learning interface
browser-debugging|Browser Debugging with Reproducible Cases|clinic|Browser debugging|Reduce an interface failure to a repeatable case and distinguish source, network and rendering symptoms
api-contracts|Frontend API Contract Design|lab|API consumption|Define request and response expectations and display explicit failures instead of success-shaped defaults
react-routing|React Routing and URL State|lab|Client routing|Represent shareable interface state in URLs and preserve unrelated query parameters during navigation|react-components
react-forms|React Forms and Validation Feedback|workshop|Accessible forms|Build form feedback that distinguishes required input, invalid values and unavailable server validation|react-state
state-boundaries|Choosing Local and Shared UI State|advanced|State architecture|Compare local component state with shared state and justify ownership for a multi-step interface
frontend-security|Safe Rendering of Untrusted Text|clinic|Safe DOM rendering|Distinguish text from markup and review how strict rendering contracts prevent unintended script execution
web-performance|Measuring Web Loading and Interaction|lab|Web performance|Use browser timing evidence to identify costly resources and measure the effect of a scoped optimization
component-testing|Component Tests and Dependency Boundaries|advanced|Component test design|Isolate network dependencies while verifying the observable behavior of reusable interface components|web-testing
web-observability|Observable Client Errors without Sensitive Logs|clinic|Client diagnostics|Design actionable client diagnostics that preserve failure categories without exposing private response bodies
build-workflows|Reliable Frontend Build Workflows|foundation|Build reproducibility|Explain dependency manifests, lockfiles and validation commands needed to reproduce a local web build
typescript-concepts|TypeScript Contracts for JavaScript Teams|primer|Type modeling|Describe optional values, discriminated states and function contracts without using unsafe blanket casts
design-integration|Translating Design Tokens into Components|workshop|Design implementation|Map typography, spacing and interaction tokens to reusable component responsibilities and review boundaries
offline-web|Offline Web States and Recovery|advanced|Resilient interfaces|Define honest offline and retry states while keeping stale content distinct from newly confirmed results
frontend-architecture|Maintaining a Component Architecture|studio|Frontend architecture|Review a fictional interface architecture for ownership, testability and incremental migration risks
`
  },
  {
    key: 'content-platforms',
    category: 'Technology',
    subcategory: 'Content Management and Experience Platforms',
    skill: 'Content platform practice',
    programTitle: 'Content Management and Experience Platform Foundations',
    programDescription: 'A fictional sequence covering content lifecycles, AEM authoring, content fragments and models before introducing Adobe Experience Platform concepts and XDM. Relationships describe demo curriculum only, not official product training.',
    sequence: ['content-lifecycle', 'aem-authoring', 'aem-fragments', 'aem-models', 'aep-foundations', 'aep-xdm'],
    lessons: `
content-lifecycle|Content Lifecycle and Editorial Ownership|foundation|Content lifecycle|Map drafting, review, publication and retirement responsibilities for a fictional content collection
aem-authoring|AEM Authoring Concepts and Content Structure|foundation|AEM authoring|Describe pages, reusable content and editorial responsibilities in an AEM-oriented authoring scenario|content-lifecycle
aem-fragments|AEM Content Fragment Design|lab|AEM content fragments|Design reusable content fragments around editorial needs rather than copying the shape of one page|aem-authoring
aem-models|AEM Content Models and Validation|workshop|AEM content models|Define field constraints and optional content so a fragment model supports consistent reuse and authoring|aem-fragments
aep-foundations|Adobe Experience Platform Core Concepts|primer|Adobe Experience Platform|Distinguish datasets, schemas, identities and audiences in a fictional experience-platform architecture
aep-xdm|XDM Schema Modeling for Demo Data|lab|XDM schema design|Model a fictional event dataset with explicit field meanings and review how schema changes affect consumers|aep-foundations
content-governance|Content Governance and Approval Boundaries|clinic|Content governance|Assign decision rights and review checkpoints for a shared content library without inventing access permissions
content-localization|Planning Localized Content Variants|workshop|Content localization|Separate translatable content from presentation and document fallback decisions for missing language variants
content-migration|Content Migration Mapping and Verification|advanced|Content migration|Map legacy fields to a target model and verify that migration preserves source meaning and identifiers
content-reuse|Reusable Content across Delivery Channels|lab|Content reuse|Identify stable content concepts and compare reuse requirements across web, email and application surfaces
headless-delivery|Headless Content Delivery Contracts|lab|Headless content|Define a content delivery contract that separates editorial structure from consumer-specific presentation
eds-concepts|Edge Delivery Services Block Contracts|foundation|EDS authoring contracts|Explain section, block, row and cell responsibilities in a fictional Edge Delivery Services implementation
authoring-quality|Authoring Quality Checks and Preview Review|clinic|Editorial quality|Create a repeatable preview checklist for headings, missing assets and optional content before publication
content-taxonomy|Designing an Editorial Taxonomy|workshop|Editorial taxonomy|Build a controlled topic vocabulary and distinguish authored categories from labels inferred from text
aep-ingestion|Experience Platform Data Ingestion Concepts|lab|AEP ingestion|Trace a fictional batch from source mapping to validation and identify how ingestion errors should be reported|aep-foundations
aep-identity|Identity Concepts and Namespace Boundaries|clinic|Identity modeling|Explain identity namespaces and linkage risks using fictional identifiers rather than personal customer data
aep-governance|Data Governance Labels and Usage Decisions|workshop|Data governance|Review a fictional data-use request and explain the difference between labeling information and granting access
aep-audiences|Audience Definition and Evaluation Concepts|lab|Audience modeling|Translate a fictional business question into explicit audience criteria and explain evaluation limitations
aep-destinations|Planning Audience Activation Contracts|advanced|Activation planning|Document destination requirements, consent assumptions and validation boundaries without creating live connections
content-analytics|Measuring Content Outcomes Responsibly|lab|Content analytics|Choose content measures that answer editorial questions without equating page views with learner achievement
content-operations|Operating a Shared Content Backlog|clinic|Content operations|Prioritize maintenance, ownership and quality issues in a fictional multi-team publishing backlog
digital-asset-metadata|Digital Asset Metadata and Findability|foundation|Asset metadata|Define descriptive asset metadata and review how ownership and usage rights affect asset selection
content-experimentation|Content Experiment Design and Guardrails|advanced|Content experimentation|Frame a content hypothesis and define measurement and rollback criteria without claiming unobserved results
platform-change-management|Reviewing Experience Platform Changes|studio|Platform change review|Evaluate a fictional platform change for schema compatibility, editorial impact and safe staged validation
`
  },
  {
    key: 'cloud-devops',
    category: 'Technology',
    subcategory: 'Cloud Engineering and DevOps',
    skill: 'Cloud and DevOps practice',
    programTitle: 'Cloud Infrastructure and Delivery Foundations',
    programDescription: 'A fictional cross-cloud program that connects infrastructure concepts, networking and identity with AWS, Azure and delivery pipelines. Exercises use diagrams and demo cases rather than accounts, booking links or deployed resources.',
    sequence: ['cloud-basics', 'cloud-networks', 'cloud-identity', 'aws-foundations', 'azure-foundations', 'delivery-pipelines'],
    lessons: `
cloud-basics|Cloud Architecture Building Blocks|foundation|Cloud architecture|Distinguish compute, storage and managed services and explain their roles in a fictional application architecture
cloud-networks|Cloud Networking and Connectivity|lab|Cloud networking|Draw network boundaries, address flows and connectivity requirements for a fictional private application|cloud-basics
cloud-identity|Cloud Identity and Least Privilege|clinic|Cloud identity|Review fictional service identities and explain how least privilege differs from broad administrative access
aws-foundations|AWS Service Selection Foundations|foundation|AWS fundamentals|Compare common AWS service categories against a fictional application's reliability and operating needs
azure-foundations|Azure Resource Organization Foundations|foundation|Azure fundamentals|Organize fictional Azure resources and explain subscription, resource-group and service boundaries
delivery-pipelines|Continuous Delivery Pipeline Design|workshop|DevOps pipelines|Define build, validation, release and rollback stages with explicit evidence gates for a demo application
infrastructure-code|Infrastructure as Code Review Practices|lab|Infrastructure as code|Review declarative infrastructure changes for reproducibility, unintended replacement and sensitive values
container-concepts|Container Images and Runtime Boundaries|foundation|Container fundamentals|Explain image layers, process isolation and configuration boundaries using a fictional service container
kubernetes-operations|Kubernetes Workload Operating Concepts|advanced|Kubernetes operations|Analyze deployment, readiness and resource-limit decisions for a fictional containerized workload
cloud-observability|Cloud Logs Metrics and Traces|lab|Cloud observability|Correlate fictional telemetry signals to distinguish application errors from infrastructure saturation
incident-response|Infrastructure Incident Triage|clinic|Incident response|Build an evidence-first incident timeline and identify safe actions without restarting unidentified services
cloud-cost|Cloud Cost Allocation and Trade-offs|workshop|Cloud cost analysis|Compare fictional capacity choices and explain allocation, utilization and ownership assumptions
resilient-services|Designing Resilient Cloud Services|advanced|Service resilience|Evaluate failure domains and recovery strategies without confusing architecture intent with measured availability
secrets-operations|Secret Handling in Delivery Workflows|clinic|Secret management|Identify where secrets can leak in builds and explain server-side configuration and rotation boundaries
cloud-storage|Cloud Storage Patterns and Lifecycle|lab|Storage architecture|Choose storage access and lifecycle patterns for a fictional dataset with explicit retention requirements
network-diagnostics|Network Troubleshooting with Evidence|lab|Network diagnostics|Separate DNS, connection, TLS and application-response failures using a fictional request trace
azure-monitoring|Azure Monitoring and Alert Design|workshop|Azure monitoring|Design actionable fictional alerts and distinguish service symptoms from ownership and escalation policy
aws-reliability|AWS Reliability Review Workshop|workshop|AWS reliability|Review a fictional AWS design for dependency failures, recovery assumptions and observable validation
platform-engineering|Internal Developer Platform Contracts|advanced|Platform engineering|Define a self-service platform boundary that preserves team ownership and avoids hidden privileged defaults
release-safety|Progressive Delivery and Rollback Evidence|lab|Release safety|Specify release checkpoints and rollback signals for a fictional service without inventing deployment success
devops-collaboration|DevOps Collaboration and Operational Handoffs|clinic|Operational collaboration|Document service ownership and handoff expectations across development, security and operations roles
cloud-capstone|Cloud Architecture Review Studio|studio|Cloud design review|Present a fictional cross-cloud design and defend networking, identity, reliability and operating trade-offs
`
  },
  {
    key: 'business-analysis',
    category: 'Business',
    subcategory: 'Business Analysis',
    skill: 'Business analysis practice',
    programTitle: 'Business Discovery and Requirements',
    programDescription: 'A fictional sequence from business-question framing and stakeholder discovery to requirements, user stories, process mapping and acceptance criteria. Participants work with invented business cases rather than real stakeholder information.',
    sequence: ['ba-questions', 'stakeholder-discovery', 'requirements', 'user-stories', 'process-mapping', 'acceptance-tests'],
    lessons: `
ba-questions|Framing Business Analysis Questions|foundation|Problem framing|Separate a business problem from a proposed solution and define what evidence would clarify the decision
stakeholder-discovery|Stakeholder Discovery Interviews|clinic|Stakeholder discovery|Plan neutral discovery questions and distinguish stated preferences from validated business requirements
requirements|Writing Testable Business Requirements|lab|Requirements analysis|Translate a fictional need into clear requirements with traceable assumptions and measurable acceptance boundaries
user-stories|User Stories and Outcome-focused Acceptance|workshop|User story design|Connect fictional user needs to outcomes and acceptance criteria without turning implementation tasks into goals|requirements
process-mapping|Mapping Current and Future Business Processes|lab|Process modeling|Describe handoffs, decisions and exceptions before comparing a fictional current process with a proposed improvement
acceptance-tests|Business Acceptance Scenarios|clinic|Acceptance criteria|Develop representative success, failure and edge scenarios that stakeholders can review consistently|user-stories
business-cases|Building an Evidence-based Business Case|workshop|Business case analysis|Compare fictional options using explicit costs, assumptions, risks and expected benefits
benefits-mapping|Benefits Mapping and Outcome Measures|lab|Benefits mapping|Link a proposed change to observable business outcomes without presenting estimates as realized benefits
decision-models|Business Decision Tables|lab|Decision modeling|Represent a fictional policy with explicit conditions and identify gaps, overlaps and contradictory rules
requirements-traceability|Requirements Traceability and Change Impact|advanced|Traceability|Trace requirements to evidence and assess how a requested change affects downstream acceptance
service-blueprints|Business Service Blueprinting|workshop|Service blueprinting|Connect visible customer interactions with internal operations and ownership in a fictional service journey
operating-models|Operating Model Roles and Boundaries|clinic|Operating model analysis|Clarify responsibilities and decision interfaces without inventing organizational authority
commercial-literacy|Commercial Fundamentals for Analysts|primer|Commercial literacy|Explain fictional revenue, cost and margin assumptions and distinguish financial estimates from facts
analysis-capstone|Business Analysis Review Studio|studio|Analysis synthesis|Present a fictional analysis package and defend the connection between evidence, requirements and intended outcomes
`
  },
  {
    key: 'business-analytics',
    category: 'Business',
    subcategory: 'Excel and Business Analytics',
    skill: 'Business analytics practice',
    programTitle: 'Excel Analysis and Business Storytelling',
    programDescription: 'A fictional progression through spreadsheet structure, Excel formulas, tables and pivot analysis before metric design and business storytelling. Data examples are invented and do not represent actual learner, employee or financial records.',
    sequence: ['spreadsheet-foundations', 'excel-formulas', 'excel-tables', 'excel-pivots', 'metrics-design', 'analytics-storytelling'],
    lessons: `
spreadsheet-foundations|Spreadsheet Structure and Data Hygiene|foundation|Spreadsheet fundamentals|Organize fictional tabular data with clear headers, consistent types and a separation between inputs and calculations
excel-formulas|Excel Formulas and Error Checking|lab|Excel formulas|Build auditable spreadsheet calculations and detect missing values, inconsistent ranges and silent formula errors
excel-tables|Excel Tables and Structured References|lab|Excel tables|Use structured references to maintain a fictional analysis as rows are added and source ranges change
excel-pivots|Excel Pivot Analysis for Business Questions|workshop|Excel pivot tables|Summarize fictional business data with pivot tables while preserving the distinction between totals and rates|excel-tables
metrics-design|Designing Useful Business Metrics|clinic|Metric definition|Define units, time windows and denominators before comparing fictional business performance measures
analytics-storytelling|Presenting an Evidence-led Analytics Story|workshop|Analytics storytelling|Explain a fictional analysis with clear limitations, relevant comparisons and a defensible decision recommendation
excel-lookups|Excel Lookup Patterns and Join Checks|lab|Excel lookups|Match fictional tables using explicit keys and inspect unmatched or duplicated records before reporting results
excel-visualization|Accessible Charts in Excel|clinic|Spreadsheet visualization|Choose chart encodings and labels that communicate fictional findings without relying only on color
forecast-literacy|Forecast Assumptions and Uncertainty|advanced|Forecast interpretation|Review a fictional forecast and distinguish observed values, modeled estimates and uncertainty ranges
dashboard-briefs|Writing a Business Dashboard Brief|workshop|Dashboard requirements|Specify audience questions, metric definitions and refresh expectations before designing a dashboard
analytics-quality|Quality Assurance for Business Reports|clinic|Analytics quality|Create a review checklist for completeness, reconciliation and misleading comparisons in a fictional report
experiment-literacy|Experiment Literacy for Business Teams|foundation|Experiment interpretation|Distinguish correlation, controlled comparisons and unsupported causal claims in fictional business examples
analytics-ethics|Responsible Use of Business Analytics|clinic|Responsible analytics|Assess whether fictional analysis choices could mislead audiences or expose information beyond the stated purpose
analytics-capstone|Business Analytics Decision Studio|studio|Decision communication|Combine a fictional spreadsheet analysis with uncertainty notes and a concise recommendation for a business review
`
  },
  {
    key: 'people-operations',
    category: 'Business',
    subcategory: 'Talent Development and HR Operations',
    skill: 'People operations practice',
    programTitle: 'Talent Development and People Analytics Foundations',
    programDescription: 'A fictional HR learning sequence covering service design, onboarding, talent needs, learning-program design, people metrics and privacy. Exercises use invented aggregate cases and make no claims about real employees or assessed skills.',
    sequence: ['hr-services', 'onboarding-design', 'talent-needs', 'learning-program-design', 'people-metrics', 'people-privacy'],
    lessons: `
hr-services|Mapping HR Service Operations|foundation|HR operations|Describe fictional employee-service requests, handoffs and ownership without exposing personal employee records
onboarding-design|Designing a Consistent Onboarding Experience|workshop|Onboarding design|Map the information and support a fictional new joiner needs before defining an onboarding checklist
talent-needs|Analyzing Talent Development Needs|clinic|Talent needs analysis|Distinguish a performance question from an assumed training need using a fictional team scenario
learning-program-design|Designing a Talent Learning Program|workshop|Learning program design|Connect fictional development needs to explicit learning objectives and an appropriate course sequence
people-metrics|People Analytics Measures and Denominators|lab|People analytics|Define meaningful aggregate people measures and explain how cohort size and missing data affect interpretation
people-privacy|Privacy-aware People Analytics|clinic|People data stewardship|Review a fictional aggregate analysis for unnecessary detail, re-identification risk and purpose limitations
hr-process-quality|HR Process Quality and Exception Handling|lab|HR process quality|Identify process exceptions and define observable service checks for a fictional HR operations workflow
facilitation-learning|Facilitating Adult Learning Discussions|clinic|Learning facilitation|Plan a fictional facilitated discussion that connects workplace practice with explicit learning outcomes
learning-evaluation|Evaluating a Learning Intervention|advanced|Learning evaluation|Separate attendance, completion, application and business outcomes in a fictional evaluation plan
skills-taxonomy|Designing a Development Skills Taxonomy|workshop|Skills taxonomy|Create an explicit fictional skill vocabulary without labeling self-declared interests as assessed proficiency
manager-enablement|Supporting Managers in Development Conversations|clinic|Manager enablement|Structure a fictional development conversation around evidence, choices and clearly owned next steps
hr-knowledge|Maintaining HR Knowledge Content|foundation|HR knowledge management|Organize fictional service guidance with ownership and review dates rather than duplicating inconsistent answers
people-analytics-quality|Quality Checks for Aggregate People Reports|lab|People reporting quality|Reconcile fictional aggregate counts and document missing populations before interpreting a people dashboard
talent-capstone|Talent Development Planning Studio|studio|Talent planning|Present a fictional development proposal with learning objectives, evaluation limits and privacy-aware measures
`
  },
  {
    key: 'leadership',
    category: 'Leadership',
    subcategory: 'Leadership and Team Development',
    skill: 'Leadership practice',
    programTitle: 'Leading Teams with Clear Decisions',
    programDescription: 'A fictional leadership sequence from the first-manager transition to coaching, feedback, delegation, team decisions and ethical judgment. Practice cases develop decision habits without asserting a learner has earned leadership proficiency.',
    sequence: ['first-manager', 'coaching', 'feedback', 'delegation', 'team-decisions', 'ethical-leadership'],
    lessons: `
first-manager|The First-manager Transition|foundation|Management foundations|Distinguish individual contribution from team leadership and define clear responsibilities in a fictional team
coaching|Coaching through Better Questions|clinic|Coaching conversations|Practice open questions and listening techniques without assuming the answer to a fictional colleague's challenge
feedback|Giving Specific and Actionable Feedback|workshop|Feedback conversations|Separate observations from interpretation and frame a fictional feedback conversation around observable behavior
delegation|Delegating Outcomes and Decision Boundaries|lab|Delegation|Define an outcome, support needs and decision boundaries for a fictional delegated assignment
team-decisions|Facilitating Transparent Team Decisions|workshop|Team decision-making|Choose a decision method and document ownership, evidence and dissent in a fictional team discussion
ethical-leadership|Ethical Judgment in Leadership Cases|clinic|Ethical leadership|Identify competing responsibilities and explain a reasoned response to a fictional leadership dilemma
conflict-resolution|Resolving Team Disagreement Constructively|clinic|Conflict resolution|Diagnose the source of a fictional disagreement and practice a conversation focused on shared work
psychological-safety|Creating Conditions for Speaking Up|workshop|Team inclusion|Review fictional team practices that affect participation and distinguish intent from observed impact
change-leadership|Leading a Team through Change|advanced|Change leadership|Plan communication and feedback loops for a fictional change without promising unmeasured adoption
leadership-measures|Interpreting Team Performance Evidence|lab|Team performance review|Discuss fictional team measures while accounting for context, uncertainty and unintended incentives
leadership-capstone|Leadership Decision Review Studio|studio|Leadership synthesis|Defend a fictional team-development plan using explicit evidence, responsibilities and ethical trade-offs
`
  },
  {
    key: 'workfront-collaboration',
    category: 'Leadership',
    subcategory: 'Workfront and Project Collaboration',
    skill: 'Collaborative work management',
    programTitle: 'Workfront Collaboration and Proofing',
    programDescription: 'A fictional work-management sequence covering collaboration agreements, Workfront workspaces and intake, proofing, review handoffs and reporting. It creates no real project access, reviewer assignments or live approval records.',
    sequence: ['collaboration-basics', 'workfront-workspaces', 'workfront-intake', 'workfront-proofing', 'review-handoffs', 'workfront-reports'],
    lessons: `
collaboration-basics|Team Collaboration Agreements|foundation|Collaboration agreements|Define fictional team expectations for ownership, response channels and escalation before choosing a work tool
workfront-workspaces|Workfront Workspace and Work-item Concepts|foundation|Workfront fundamentals|Explain fictional project, task and request boundaries without assuming permissions or live workspace access
workfront-intake|Designing Workfront Request Intake|lab|Workfront intake|Translate a fictional work request into explicit intake fields, ownership and review criteria
workfront-proofing|Workfront Proofing and Review Decisions|workshop|Workfront proofing|Plan a fictional proof review with clear version references and a distinction between comments and approval
review-handoffs|Managing Review Handoffs and Rework|clinic|Review coordination|Trace a fictional creative review handoff and identify missing context that causes avoidable rework
workfront-reports|Interpreting Workfront Reporting Concepts|lab|Workfront reporting|Define useful fictional work-status measures without equating task presence with verified completion
collaborative-planning|Cross-team Work Planning|workshop|Cross-team planning|Coordinate fictional dependencies and decision owners without inventing confirmed resource availability
proof-feedback|Writing Useful Creative Proof Feedback|clinic|Proof feedback|Give specific fictional review feedback tied to acceptance criteria rather than personal preference
work-visibility|Work Visibility and Information Boundaries|advanced|Work transparency|Balance fictional reporting needs with access and information-sharing boundaries across teams
workfront-quality|Workfront Workflow Quality Review|lab|Workflow quality|Review a fictional work-management process for ambiguous status, duplicated intake and unowned decisions
collaboration-capstone|Creative Collaboration Review Studio|studio|Collaboration design|Present a fictional intake-to-proof workflow and justify its ownership, evidence and reporting choices
`
  },
  {
    key: 'professional-foundations',
    category: 'Leadership',
    subcategory: 'Workplace and Professional Development',
    skill: 'Professional development practice',
    programTitle: 'New Joiner Workplace Foundations',
    programDescription: 'A fictional onboarding sequence introducing workplace context, communication, listening, time planning, useful meetings and professional development. It supplies learning content only, not a completed onboarding record or earned milestone.',
    sequence: ['workplace-onboarding', 'communication', 'listening', 'time-planning', 'meeting-practice', 'career-development'],
    lessons: `
workplace-onboarding|Finding Your Way in a New Workplace|primer|Workplace onboarding|Identify the questions and support channels a fictional new joiner needs to understand responsibilities and ways of working
communication|Clear Workplace Communication|foundation|Workplace communication|Structure a fictional workplace message around purpose, context, requested action and a clear audience
listening|Active Listening and Clarifying Questions|clinic|Active listening|Practice checking understanding in a fictional discussion before offering advice or assigning intent
time-planning|Planning Work and Managing Attention|lab|Personal work planning|Prioritize fictional tasks using effort, dependencies and available time rather than arbitrary urgency labels
meeting-practice|Making Meetings Useful and Inclusive|workshop|Meeting facilitation|Design a fictional meeting with an outcome, preparation needs and an accessible decision record
career-development|Planning Evidence-led Professional Development|clinic|Development planning|Frame a fictional development plan without inventing assessed skills, achievements or guaranteed career outcomes
digital-workplace|Foundational Digital Workplace Tools|foundation|Digital workplace literacy|Explain files, collaboration spaces and access boundaries using a fictional team workspace
information-literacy|Evaluating Information at Work|primer|Information literacy|Compare fictional information sources and identify assumptions that need verification before a decision
personal-data-care|Handling Workplace Information Responsibly|clinic|Information stewardship|Recognize sensitive fictional workplace information and choose an appropriate sharing and retention boundary
resilient-work-habits|Building Sustainable Work Habits|workshop|Work habits|Review fictional work patterns and plan practical boundaries without making health or productivity guarantees
professional-capstone|Professional Practice Reflection Studio|studio|Reflective practice|Analyze a fictional onboarding case and propose clearer communication, planning and support-seeking actions
`
  },
  {
    key: 'python-statistics',
    category: 'Data & AI',
    subcategory: 'Python and Statistics',
    skill: 'Analytical programming',
    programTitle: 'Python Analysis and Statistical Reasoning',
    programDescription: 'A fictional analytical sequence through Python fundamentals, collections and functions, dataframe preparation, descriptive statistics and testable statistical questions. Exercises use invented datasets and do not represent measured learner outcomes.',
    sequence: ['python-basics', 'python-collections', 'python-functions', 'dataframes', 'summary-statistics', 'statistical-questions'],
    lessons: `
python-basics|Python Values and Program Flow|foundation|Python fundamentals|Trace a small fictional Python program and explain types, branching and iteration before changing its behavior
python-collections|Python Collections and Data Transformation|lab|Python collections|Transform fictional records with lists and dictionaries while preserving explicit keys and missing-value meaning|python-basics
python-functions|Python Functions and Reusable Analysis|lab|Python functions|Separate a fictional analysis into testable functions with explicit inputs, outputs and error expectations|python-collections
dataframes|Dataframe Cleaning and Type Checks|lab|Dataframe preparation|Inspect fictional tabular data for missing values, duplicated keys and inconsistent types before summarizing it|python-functions
summary-statistics|Descriptive Statistics and Distribution Shape|foundation|Descriptive statistics|Compare center, spread and distribution shape in fictional data without reducing every question to an average
statistical-questions|Framing Testable Statistical Questions|workshop|Statistical reasoning|Translate a fictional analytical question into explicit populations, measurements and uncertainty assumptions
probability|Probability Models and Assumptions|foundation|Probability reasoning|Choose a simple probability model for a fictional process and explain where its assumptions may fail
sampling|Sampling Bias and Representativeness|clinic|Sampling design|Review how fictional data was collected and distinguish sample size from representativeness
confidence-intervals|Interpreting Confidence Intervals|lab|Uncertainty interpretation|Explain confidence intervals in a fictional comparison without presenting an interval as a guaranteed outcome
hypothesis-tests|Hypothesis Tests and Practical Relevance|advanced|Hypothesis testing|Separate statistical evidence from practical importance and describe limitations in a fictional hypothesis test
regression-basics|Regression Assumptions and Diagnostics|lab|Regression analysis|Fit and inspect a fictional regression example while checking assumptions and avoiding unsupported causal claims
python-visualization|Python Visualization for Analytical Review|lab|Python visualization|Choose plots that reveal missingness, distributions and unusual values in a fictional analysis dataset
notebook-quality|Reproducible Analysis Notebooks|clinic|Notebook reproducibility|Organize a fictional notebook so inputs, transformations and conclusions can be rerun and reviewed
analysis-testing|Testing Analytical Transformations|advanced|Analysis testing|Write focused checks for a fictional transformation and distinguish source-data errors from code defects
statistics-ethics|Responsible Statistical Communication|clinic|Statistical communication|Review a fictional statistical statement for omitted uncertainty, misleading baselines and overclaimed conclusions
python-performance|Profiling Python Data Workloads|advanced|Python performance|Measure a fictional data-processing bottleneck and compare changes using equivalent inputs and outputs
time-series|Time-series Structure and Leakage|workshop|Time-series analysis|Design a fictional temporal comparison that respects ordering and avoids using future information
python-capstone|Python Analysis Review Studio|studio|Analytical synthesis|Present a reproducible fictional analysis with code checks, statistical assumptions and a defensible interpretation
`
  },
  {
    key: 'sql-engineering',
    category: 'Data & AI',
    subcategory: 'SQL and Data Engineering',
    skill: 'Data engineering practice',
    programTitle: 'SQL Querying and Reliable Data Pipelines',
    programDescription: 'A fictional sequence from relational models through SQL filtering, joins and aggregation to explicit pipeline stages and data-quality checks. Program membership is authored here and does not imply learner enrollment or completion.',
    sequence: ['relational-models', 'sql-select', 'sql-joins', 'sql-aggregation', 'data-pipelines', 'data-quality'],
    lessons: `
relational-models|Relational Data Models and Keys|foundation|Relational modeling|Identify entities and stable keys in a fictional dataset and distinguish relationships from repeated text labels
sql-select|SQL Filtering and Null Semantics|lab|SQL querying|Query fictional tables with explicit filtering and explain how null differs from zero or an empty string
sql-joins|SQL Joins and Cardinality Checks|lab|SQL joins|Join fictional tables while testing key uniqueness and identifying unintended row multiplication|sql-select
sql-aggregation|SQL Aggregation and Business Grain|workshop|SQL aggregation|Define the grain of a fictional report before grouping records and reconciling counts with source data|sql-joins
data-pipelines|Designing Deterministic Data Pipelines|workshop|Data pipelines|Describe explicit extraction, validation and transformation steps for a reproducible fictional pipeline
data-quality|Data Quality Rules and Reconciliation|clinic|Data quality|Create actionable checks for fictional data completeness, key integrity and source-to-output reconciliation
sql-windows|SQL Window Functions in Context|lab|SQL window functions|Compare row-level and grouped calculations using fictional rankings, running totals and time-ordered records|sql-aggregation
data-contracts|Data Contracts between Producing Teams|clinic|Data contracts|Define schema, ownership and failure expectations for a fictional producer-consumer data exchange
schema-evolution|Safe Schema Evolution for Pipelines|advanced|Schema evolution|Assess how a fictional schema change affects existing consumers and plan explicit compatibility checks
idempotent-loads|Idempotent Loads and Duplicate Prevention|lab|Idempotent processing|Design a fictional repeatable load that does not create new records each time the same input is processed
batch-stream|Choosing Batch and Streaming Boundaries|advanced|Processing architecture|Compare fictional latency and operating requirements before choosing batch or event-driven processing
data-lineage|Documenting Data Lineage and Ownership|foundation|Data lineage|Trace fictional fields from source to report and record who owns their meaning and quality
pipeline-observability|Observability for Data Workflows|lab|Pipeline observability|Define signals that distinguish late, incomplete and failed fictional data jobs from successful empty inputs
warehouse-models|Analytics Warehouse Modeling|workshop|Warehouse modeling|Model fictional business facts and dimensions with an explicit grain and consistent shared definitions
data-access|Data Access Boundaries for Analysts|clinic|Data access design|Review a fictional analysis request and separate the ability to query data from permission to share it
sql-performance|Reading SQL Query Plans|advanced|SQL performance|Interpret a fictional query plan and compare optimization choices without changing required query semantics
data-tests|Testing Pipeline Edge Cases|lab|Pipeline testing|Test missing inputs, duplicate keys and schema changes without silently repairing invalid fictional records
data-engineering-capstone|Data Engineering Reliability Studio|studio|Pipeline reliability|Defend a fictional pipeline design using deterministic loads, quality checks and observable failure handling
`
  },
  {
    key: 'machine-learning',
    category: 'Data & AI',
    subcategory: 'Machine Learning and Applied AI',
    skill: 'Applied machine learning',
    programTitle: 'Responsible Machine Learning Lifecycle',
    programDescription: 'A fictional lifecycle program covering problem framing, feature preparation, supervised models, validation, explanation and monitoring. It distinguishes model estimates from facts and does not create real predictions about any learner.',
    sequence: ['ml-framing', 'feature-preparation', 'supervised-models', 'model-validation', 'model-explainability', 'ml-monitoring'],
    lessons: `
ml-framing|Framing a Machine Learning Problem|foundation|ML problem framing|Decide whether a fictional problem needs prediction and define an appropriate baseline and evaluation question
feature-preparation|Feature Preparation and Leakage Checks|lab|Feature engineering|Prepare fictional training features while identifying values that reveal future outcomes or encode invalid assumptions
supervised-models|Comparing Supervised Model Families|lab|Supervised learning|Compare simple fictional classification and regression approaches against a transparent non-model baseline
model-validation|Validation Splits and Evaluation Metrics|workshop|Model evaluation|Design a fictional validation strategy that respects temporal or grouped data and matches the actual decision|supervised-models
model-explainability|Explaining Model Behavior and Limits|clinic|Model explanation|Explain a fictional model result without confusing an explanation method with proof of causation
ml-monitoring|Monitoring Models after Release|workshop|Model monitoring|Define fictional data and outcome checks that can reveal drift, operating failures or unsuitable use
classification-tradeoffs|Classification Thresholds and Error Costs|lab|Classification decisions|Compare fictional false-positive and false-negative costs before recommending a classification threshold
clustering|Clustering and Interpretation Boundaries|lab|Unsupervised learning|Explore fictional clusters while distinguishing mathematical similarity from verified real-world categories
fairness-review|Reviewing Model Fairness Assumptions|clinic|Model fairness review|Identify relevant fictional groups, measurement limits and competing fairness definitions before claiming parity
ml-reproducibility|Reproducible Training Experiments|advanced|ML reproducibility|Record fictional data versions, parameters and evaluation settings so a comparison can be repeated reliably
model-serving|Model Serving Contracts and Failure Modes|advanced|Model serving|Define an inference contract and explicit failure responses for a fictional model-backed application
generative-ai|Generative AI Capabilities and Limitations|primer|AI literacy|Distinguish generated suggestions from verified facts and recognize when a fictional task needs stronger validation
prompt-boundaries|Separating Instructions from Untrusted Inputs|workshop|AI input boundaries|Review a fictional AI request for untrusted instructions and constrain the allowed output to an explicit contract
ai-evaluation|Evaluating AI Output against Requirements|lab|AI evaluation|Build a fictional evaluation set with exact output constraints rather than accepting a plausible first answer
human-review|Designing Human Review for AI Systems|clinic|Human oversight|Assign review responsibilities and escalation points for fictional AI decisions with uncertain or incomplete evidence
ml-capstone|Machine Learning Governance Studio|studio|ML lifecycle review|Present a fictional model lifecycle with reproducibility, evaluation, monitoring and responsible-use constraints
`
  },
  {
    key: 'ux-research',
    category: 'Design & UX',
    subcategory: 'UX Research and Usability',
    skill: 'User experience research',
    programTitle: 'UX Discovery and Usability Evidence',
    programDescription: 'A fictional research sequence covering UX questions, research plans, interviews, usability sessions, synthesis and journey mapping. It uses invented study cases and does not claim that real participants or research outcomes exist.',
    sequence: ['ux-framing', 'research-planning', 'interview-design', 'usability-testing', 'research-synthesis', 'journey-mapping'],
    lessons: `
ux-framing|Framing UX Questions and Assumptions|foundation|UX problem framing|Separate a fictional usability question from a preferred visual solution and identify assumptions needing evidence
research-planning|Planning a Focused UX Study|lab|UX research planning|Choose a fictional research method that fits the question, access constraints and intended decision
interview-design|Writing Neutral UX Interview Guides|clinic|Research interviewing|Create questions that explore a fictional workflow without leading participants toward an expected answer
usability-testing|Task-based Usability Evaluation|workshop|Usability testing|Design fictional tasks and observation notes that distinguish task success from moderator interpretation
research-synthesis|Synthesizing Research Evidence|lab|Research synthesis|Group fictional observations while preserving exceptions and separating evidence from design recommendations
journey-mapping|Evidence-led UX Journey Maps|workshop|UX journey mapping|Map a fictional experience with explicit evidence gaps rather than inventing user emotions or behavior
information-architecture|Information Architecture and Findability|lab|Information architecture|Organize a fictional content collection and define checks for whether people can locate relevant information
research-accessibility|Including Accessibility in Research Plans|clinic|Inclusive research|Review a fictional study plan for participation barriers, accessible materials and supported interaction methods
prototype-evaluation|Choosing Prototype Fidelity for Evaluation|advanced|Prototype evaluation|Match a fictional prototype's fidelity to the uncertainty being tested and explain what its results cannot show
ux-research-capstone|UX Research Decision Studio|studio|Research communication|Present a fictional study proposal and synthesis with traceable evidence, limitations and design implications
`
  },
  {
    key: 'figma-systems',
    category: 'Design & UX',
    subcategory: 'Figma and Design Systems',
    skill: 'Interface design systems',
    programTitle: 'Figma Components and Design-system Handoffs',
    programDescription: 'A fictional design-system sequence connecting Figma organization, responsive layout, components, tokens, prototypes and developer handoff. No external design files, brand assets or official component libraries are supplied or implied.',
    sequence: ['figma-basics', 'figma-layout', 'figma-components', 'design-tokens', 'interaction-prototypes', 'design-handoff'],
    lessons: `
figma-basics|Organizing a Figma Design File|foundation|Figma fundamentals|Structure a fictional design file with clear pages, naming and reusable references before polishing individual screens
figma-layout|Figma Auto Layout and Responsive Intent|lab|Figma auto layout|Express a fictional interface's content-driven resizing and spacing intent without relying on fixed viewport widths
figma-components|Figma Component Variants and States|lab|Figma components|Define fictional component variants that distinguish content, interaction states and optional elements
design-tokens|Design Tokens across Design and Code|workshop|Design tokens|Map fictional semantic color, type and spacing decisions to a maintainable token vocabulary|figma-components
interaction-prototypes|Prototyping Keyboard and Error Flows|clinic|Interaction prototyping|Describe fictional focus, loading and error behavior rather than presenting only the happy-path screen
design-handoff|Developer Handoff with Explicit Contracts|workshop|Design handoff|Document content rules and component behavior so a fictional implementation does not invent missing requirements
component-governance|Governing a Shared Component Library|advanced|Component governance|Define review and change practices for a fictional component library while preserving existing consumers
visual-hierarchy|Visual Hierarchy for Dense Learning Pages|clinic|Visual hierarchy|Prioritize fictional learning content through typography, alignment and whitespace rather than decorative competition
design-systems-capstone|Design-system Consistency Studio|studio|Design-system review|Review a fictional multi-block interface for coherent tokens, content states and implementation boundaries
`
  },
  {
    key: 'accessibility',
    category: 'Design & UX',
    subcategory: 'Digital Accessibility',
    skill: 'Accessible design practice',
    programTitle: 'Accessible Interfaces from Structure to Review',
    programDescription: 'A fictional accessibility sequence covering inclusive foundations, semantic content, keyboard operation, contrast, forms and review. Exercises describe testable design requirements without claiming certification or production conformance.',
    sequence: ['accessibility-foundations', 'semantic-content', 'keyboard-patterns', 'color-contrast', 'accessible-forms', 'a11y-review'],
    lessons: `
accessibility-foundations|Accessibility Foundations for Product Teams|foundation|Accessibility literacy|Explain accessibility as a design and engineering responsibility using fictional interaction barriers
semantic-content|Semantic Content and Heading Structure|lab|Semantic structure|Organize a fictional page with meaningful headings and landmarks that remain logical when blocks are reordered
keyboard-patterns|Keyboard Navigation and Visible Focus|workshop|Keyboard accessibility|Review a fictional interface for reachable controls, predictable focus order and unobscured focus indicators
color-contrast|Color Contrast and Non-color Status Cues|lab|Accessible contrast|Calculate fictional foreground-background contrast and pair status colors with meaningful visible text
accessible-forms|Accessible Forms and Validation Messages|clinic|Accessible form feedback|Connect labels and useful validation messages to fictional form controls without relying on placeholder text
a11y-review|Planning an Accessibility Review|workshop|Accessibility review|Combine fictional automated findings with keyboard, zoom and screen-reader checks and document remaining limits
accessible-media|Image Alternatives and Meaningful Media|foundation|Alternative text|Choose informative or decorative treatment for fictional media without inventing image content or redundant descriptions
reflow-motion|Reflow Text Spacing and Reduced Motion|lab|Adaptive presentation|Evaluate a fictional layout under zoom, increased text spacing and reduced-motion preferences
accessibility-capstone|Accessible Learning Interface Studio|studio|Accessibility acceptance|Present an evidence-based review plan for a fictional learning page including empty, loading and error states
`
  },
  {
    key: 'marketing-strategy',
    category: 'Marketing',
    subcategory: 'Marketing Strategy and Campaign Management',
    skill: 'Marketing strategy practice',
    programTitle: 'Marketing Strategy to Campaign Measurement',
    programDescription: 'A fictional marketing sequence connecting audience research, positioning, channels, content, campaign briefs and measurement. It does not create real customer segments, campaign launches, external resources or measured business results.',
    sequence: ['audience-research', 'positioning', 'channel-planning', 'content-strategy', 'campaign-briefs', 'marketing-measurement'],
    lessons: `
audience-research|Audience Research for Marketing Decisions|foundation|Marketing audience research|Frame a fictional audience question and separate supported observations from assumptions about customer needs
positioning|Positioning and Value Proposition Design|workshop|Market positioning|Develop a fictional value proposition with explicit audience context and evidence needed to validate it
channel-planning|Choosing Marketing Channels Responsibly|lab|Channel planning|Compare fictional channels using audience fit, operational constraints and measurable campaign objectives
content-strategy|Content Strategy across a Campaign|workshop|Marketing content strategy|Map fictional content roles across a campaign without inventing assets, endorsements or customer claims
campaign-briefs|Writing a Clear Campaign Brief|clinic|Campaign management|Define fictional campaign scope, audiences, responsibilities and approval criteria before execution
marketing-measurement|Marketing Measurement and Attribution Limits|lab|Marketing measurement|Interpret fictional campaign measures while distinguishing attributed activity from verified causal impact
brand-consistency|Reviewing Brand Consistency in Content|clinic|Brand governance|Evaluate a fictional content set against supplied conventions rather than introducing a new visual identity
campaign-operations|Campaign Operations and Quality Gates|lab|Campaign operations|Design fictional campaign checks for audience criteria, content readiness and observable failure handling
experimentation-marketing|Marketing Experiment Planning|advanced|Marketing experimentation|Specify a fictional marketing hypothesis, comparison and decision rule before interpreting a result
marketing-capstone|Campaign Strategy Review Studio|studio|Campaign planning|Defend a fictional campaign plan using audience evidence, clear ownership and honest measurement assumptions
`
  },
  {
    key: 'experience-cloud',
    category: 'Marketing',
    subcategory: 'Adobe Experience Cloud Concepts',
    skill: 'Experience management concepts',
    programTitle: 'Experience Cloud Journey Planning',
    programDescription: 'A fictional conceptual sequence across Adobe Experience Cloud, experience-platform context, journeys, content supply, consent and measurement. This is demo curriculum, not official Adobe instruction or access to any live product environment.',
    sequence: ['experience-cloud-overview', 'aep-marketing-context', 'journey-orchestration', 'content-supply', 'consent-design', 'experience-measurement'],
    lessons: `
experience-cloud-overview|Adobe Experience Cloud Capability Map|primer|Adobe Experience Cloud|Distinguish fictional experience-management needs from product capability categories without making official training claims
aep-marketing-context|Experience Platform Context for Marketers|foundation|Experience Platform literacy|Explain how fictional schemas, profiles and audiences support marketing questions without exposing real customer data
journey-orchestration|Customer Journey Orchestration Concepts|workshop|Customer journey design|Map fictional journey entry conditions, decisions and exits while distinguishing planned behavior from observed events
content-supply|Content Supply Chain Collaboration|clinic|Content supply planning|Coordinate fictional briefing, production, review and delivery responsibilities across a marketing content workflow
consent-design|Consent and Preference-aware Journey Design|workshop|Consent-aware marketing|Represent fictional consent and preference constraints explicitly rather than treating availability as permission
experience-measurement|Connecting Experience Measures to Questions|lab|Experience analytics|Choose fictional journey and content measures that answer business questions without implying unsupported attribution
personalization-boundaries|Personalization with Explicit Data Boundaries|advanced|Responsible personalization|Review a fictional personalization design for data provenance, minimal inputs and honest unavailable states
experience-qa|Quality Assurance for Cross-channel Experiences|lab|Experience quality assurance|Define fictional cross-channel acceptance scenarios including missing content, conflicting states and failed dependencies
experience-cloud-capstone|Experience Management Architecture Studio|studio|Experience planning|Present a fictional experience-management proposal with clear capability boundaries, consent assumptions and validation
`
  },
  {
    key: 'marketo-journeys',
    category: 'Marketing',
    subcategory: 'Marketo Journeys and Campaigns',
    skill: 'Marketing automation concepts',
    programTitle: 'Marketo Lifecycle and Campaign Concepts',
    programDescription: 'A fictional sequence introducing Marketo concepts, lifecycle stages, segmentation, nurture, campaigns and reporting. It contains no real leads, booking links, message delivery or official product certification claims.',
    sequence: ['marketo-overview', 'marketo-lifecycle', 'marketo-segmentation', 'marketo-nurture', 'marketo-campaigns', 'marketo-reporting'],
    lessons: `
marketo-overview|Marketo Automation Concepts and Boundaries|foundation|Marketo fundamentals|Describe fictional marketing automation responsibilities without assuming product access or real customer records
marketo-lifecycle|Defining a Marketing Lifecycle|workshop|Lifecycle modeling|Define fictional lifecycle stages and transition criteria with explicit ownership and measurement limits
marketo-segmentation|Marketo Segmentation Concepts|lab|Marketing segmentation|Express fictional segment rules and inspect overlaps and missing data without inventing customer attributes
marketo-nurture|Planning Nurture Content and Decisions|workshop|Nurture design|Plan fictional nurture branches and content needs while keeping planned sequences separate from sent communications
marketo-campaigns|Campaign Logic and Quality Review|clinic|Campaign logic|Review fictional campaign triggers, filters and exception cases before considering a real execution workflow
marketo-reporting|Interpreting Marketing Automation Reports|lab|Automation reporting|Explain fictional campaign counts and conversion definitions without treating delivery metrics as verified business outcomes
journey-failure-states|Journey Failure and Recovery Scenarios|advanced|Journey resilience|Model fictional missing-data and failed-action scenarios instead of silently substituting another campaign path
campaign-governance|Governance for Reusable Campaign Templates|clinic|Campaign governance|Define ownership and review boundaries for fictional reusable campaigns without copying production assets
marketo-capstone|Marketing Lifecycle Review Studio|studio|Automation design review|Present a fictional lifecycle and campaign proposal with traceable criteria, content dependencies and reporting limits
`
  },
  {
    key: 'agile-scrum',
    category: 'Project Management',
    subcategory: 'Agile and Scrum',
    skill: 'Agile delivery practice',
    programTitle: 'Agile and Scrum Team Foundations',
    programDescription: 'A fictional team sequence covering Agile values, Scrum responsibilities, backlog refinement, sprint planning, coordination and retrospectives. It creates no real sprint schedules, team memberships or professional certification claims.',
    sequence: ['agile-values', 'scrum-roles', 'product-backlog', 'sprint-planning', 'daily-coordination', 'retrospectives'],
    lessons: `
agile-values|Agile Values and Evidence-led Adaptation|foundation|Agile fundamentals|Explain iterative delivery through fictional feedback and uncertainty rather than treating ceremonies as the objective
scrum-roles|Scrum Responsibilities and Team Agreements|foundation|Scrum fundamentals|Distinguish fictional product, facilitation and delivery responsibilities without assigning actual team roles
product-backlog|Refining a Product Backlog|workshop|Backlog refinement|Make fictional backlog items understandable and compare their value, uncertainty and readiness for planning
sprint-planning|Planning a Sprint with Explicit Assumptions|workshop|Sprint planning|Form a fictional sprint goal and discuss capacity and dependencies without inventing confirmed schedules
daily-coordination|Daily Coordination around Delivery Risks|clinic|Team coordination|Use a fictional team scenario to surface blockers and decisions instead of reporting activity without context
retrospectives|Retrospectives that Lead to Experiments|clinic|Retrospective facilitation|Turn fictional observations into small improvement experiments with owners and observable review points
agile-estimation|Estimation under Uncertainty|lab|Agile estimation|Compare fictional work estimates while making uncertainty and team context explicit
flow-metrics|Flow Metrics and Misleading Comparisons|lab|Flow analysis|Interpret fictional cycle-time and work-in-progress measures without ranking individuals from incomplete evidence
scaling-collaboration|Coordinating Multiple Agile Teams|advanced|Multi-team coordination|Map fictional cross-team dependencies and define decision interfaces without adding unnecessary coordination layers
agile-capstone|Agile Delivery Improvement Studio|studio|Agile improvement|Present a fictional improvement proposal grounded in team evidence, delivery risks and an explicit learning loop
`
  },
  {
    key: 'delivery-risk',
    category: 'Project Management',
    subcategory: 'Project Delivery and Risk',
    skill: 'Project delivery practice',
    programTitle: 'Project Delivery and Risk Planning',
    programDescription: 'A fictional planning sequence connecting a project charter, work decomposition, estimates, risk identification, response and delivery controls. It does not fabricate actual project dates, budgets, assignments or completed milestones.',
    sequence: ['delivery-charter', 'work-breakdown', 'delivery-estimation', 'risk-identification', 'risk-response', 'delivery-controls'],
    lessons: `
delivery-charter|Writing an Outcome-focused Project Charter|foundation|Project chartering|Define fictional project intent, scope boundaries and decision ownership before planning detailed work
work-breakdown|Decomposing Deliverables and Dependencies|lab|Work breakdown|Break fictional deliverables into reviewable work and distinguish dependencies from a preferred sequence
delivery-estimation|Estimating Delivery with Assumptions|workshop|Delivery estimation|Build a fictional estimate with explicit scope, uncertainty and resource assumptions rather than precise unsupported dates
risk-identification|Identifying Project Risks and Triggers|clinic|Risk identification|Separate a fictional future risk from a current issue and define an observable trigger for review
risk-response|Choosing Practical Risk Responses|workshop|Risk response planning|Compare fictional mitigation, avoidance and contingency options with clear owners and decision points
delivery-controls|Delivery Controls and Evidence Reviews|lab|Delivery governance|Specify fictional checkpoints that test outcomes and dependencies rather than declaring completion from task presence
dependency-management|Managing Cross-project Dependencies|clinic|Dependency management|Document fictional dependency agreements and identify how missing evidence affects a delivery decision
delivery-change|Assessing Scope and Delivery Changes|advanced|Change control|Evaluate a fictional change against agreed outcomes, assumptions and downstream acceptance obligations
delivery-capstone|Project Delivery Review Studio|studio|Delivery review|Defend a fictional delivery plan with risk responses, dependency evidence and clear escalation boundaries
`
  },
  {
    key: 'stakeholder-management',
    category: 'Project Management',
    subcategory: 'Stakeholders and Project Communication',
    skill: 'Stakeholder collaboration',
    programTitle: 'Stakeholder Alignment and Change Communication',
    programDescription: 'A fictional stakeholder sequence from mapping and engagement planning to facilitation, negotiation, decision records and change communication. Exercises use role descriptions, not real identities or claims of organizational authority.',
    sequence: ['stakeholder-mapping', 'engagement-planning', 'facilitation', 'negotiation', 'decision-records', 'change-communication'],
    lessons: `
stakeholder-mapping|Mapping Stakeholder Needs and Influence|foundation|Stakeholder mapping|Identify fictional stakeholder concerns and decision interfaces without collecting real personal information
engagement-planning|Planning Purposeful Stakeholder Engagement|workshop|Engagement planning|Choose fictional engagement methods that fit the decision and information needs rather than defaulting to more meetings
facilitation|Facilitating a Difficult Project Discussion|clinic|Project facilitation|Structure a fictional discussion so competing concerns, evidence and unresolved decisions remain visible
negotiation|Negotiating Scope and Delivery Trade-offs|workshop|Project negotiation|Compare fictional delivery options and negotiate explicit trade-offs without promising unsupported outcomes
decision-records|Maintaining Useful Project Decision Records|lab|Decision documentation|Record a fictional decision with its owner, context, assumptions and reasons for rejecting alternatives
change-communication|Communicating Project Changes Clearly|clinic|Change communication|Explain a fictional project change in terms of affected work, required actions and opportunities for clarification
stakeholder-feedback|Closing the Stakeholder Feedback Loop|lab|Feedback coordination|Track fictional feedback to explicit decisions and distinguish acknowledgement from agreement
escalation-design|Designing Responsible Escalation Paths|advanced|Escalation planning|Define fictional escalation criteria and decision boundaries without bypassing responsible owners
stakeholder-capstone|Stakeholder Alignment Review Studio|studio|Alignment review|Present a fictional engagement and communication plan with transparent decisions, trade-offs and follow-up responsibilities
`
  }
]

module.exports = { CURRICULUM, LESSON_TYPES }
