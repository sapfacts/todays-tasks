"use strict";
// Prompt templates inserted into a task's notes. {task}, {link} and {date} are filled from the task;
// anything in [square brackets] is for you to fill in before pasting into an AI assistant.
window.PROMPTS = [
  /* ---------------- Developer ---------------- */
  { group: "Developer", id: "dev-feature", label: "Implement a feature", text:
`You are a senior software engineer. Help me implement: {task}

Context
- Language / framework: [e.g. TypeScript + React, C# .NET 8, Python 3.12 + FastAPI]
- Where it fits: [module, service or file]
- Related ticket / link: {link}

Requirements
1. [What it must do]
2. [Inputs, outputs, edge cases]
3. [Constraints: performance, compatibility, libraries allowed]

Please give me:
- A short plan of the changes
- The code, file by file, following existing conventions
- Unit tests for the main paths and edge cases
- Anything I should check before merging (migrations, config, security)` },

  { group: "Developer", id: "dev-debug", label: "Debug an error", text:
`You are an expert debugger. Help me find the root cause of this problem: {task}

What happens: [actual behaviour]
What should happen: [expected behaviour]
Error message / stack trace:
\`\`\`
[paste here]
\`\`\`
Relevant code:
\`\`\`
[paste here]
\`\`\`
Environment: [OS, runtime/version, recent changes, how to reproduce]

Walk me through the most likely causes in order, how to confirm each one, and the fix. Don't guess at code you can't see - ask for it.` },

  { group: "Developer", id: "dev-review", label: "Code review", text:
`Act as a strict but constructive code reviewer. Review the following change for: {task}

\`\`\`
[paste diff or code]
\`\`\`

Check for: correctness and edge cases, security (input validation, injection, secrets, auth), error handling and logging, performance, readability and naming, test coverage, and consistency with [style guide / conventions].
Return findings as a list ordered by severity (blocker, major, minor, nit), each with the line, the problem and a suggested fix.` },

  { group: "Developer", id: "dev-tests", label: "Write unit tests", text:
`Write unit tests for the code below using [test framework, e.g. Jest / xUnit / pytest].
Task: {task}

\`\`\`
[paste code under test]
\`\`\`

Cover: the happy path, boundary values, invalid input, error paths and any async/timing behaviour. Mock [external dependencies]. Use clear Arrange-Act-Assert structure and descriptive test names. List any behaviour that looks like a bug instead of writing a test that locks it in.` },

  { group: "Developer", id: "dev-refactor", label: "Refactor code", text:
`Refactor this code to improve [readability / testability / performance / separation of concerns] without changing behaviour.
Task: {task}

\`\`\`
[paste code]
\`\`\`

Constraints: keep the public interface the same unless I agree, [language version], no new dependencies unless justified.
Explain each change and why it helps, then show the full refactored code and any tests that should be updated.` },

  { group: "Developer", id: "dev-explain", label: "Explain code", text:
`Explain what this code does, step by step, for a developer new to the codebase.
Task: {task}

\`\`\`
[paste code]
\`\`\`

Include: the overall purpose, data flow, important functions and side effects, assumptions it makes, and anything risky or surprising.` },

  { group: "Developer", id: "dev-perf", label: "Optimise performance", text:
`Help me speed up: {task}

Current behaviour: [timings, data sizes, profiler output]
Target: [e.g. p95 under 200 ms, handle 10k rows]
Code / query:
\`\`\`
[paste here]
\`\`\`

Identify the bottlenecks, propose fixes ranked by impact vs effort, show the optimised code, and tell me how to measure the improvement.` },

  { group: "Developer", id: "dev-sql", label: "Write a SQL query", text:
`Write a [PostgreSQL / SQL Server / MySQL] query for: {task}

Tables (with key columns):
- [table_a(id, ..., created_at)]
- [table_b(id, table_a_id, ...)]

Expected output columns: [list]
Filters / rules: [date range, status, deduplication]

Use parameters instead of literal values, explain the joins, and suggest indexes if the tables are large.` },

  { group: "Developer", id: "dev-docs", label: "Write documentation", text:
`Write developer documentation for: {task}
Link: {link}

Audience: [new team members / API consumers]
Include: overview, setup and prerequisites, configuration (environment variables, no secrets), usage examples, common errors and fixes, and how to run the tests.
Format as Markdown with headings and code blocks.` },

  { group: "Developer", id: "dev-pr", label: "PR description & commit message", text:
`Write a pull request description and a commit message for this change: {task}

Diff / summary of changes:
\`\`\`
[paste here]
\`\`\`

PR description sections: Why, What changed, How to test, Risks and rollback, Screenshots (if UI).
Commit message: imperative subject under 72 characters, then a body explaining why.` },

  /* ---------------- Solution Architect ---------------- */
  { group: "Solution Architect", id: "sa-design", label: "Solution design", text:
`You are an experienced solution architect. Propose a solution design for: {task}
Reference: {link}

Business goal: [problem and expected outcome]
Users and volumes: [who, how many, peak load, growth]
Existing landscape: [systems, cloud provider, identity, data stores]
Constraints: [budget, timeline, compliance e.g. GDPR / ISO 27001 / SOC 2, skills, tech standards]

Deliver:
1. Context and key requirements (functional and non-functional)
2. High-level architecture (components, responsibilities, data flow) - describe it so I can draw a diagram, or give Mermaid
3. Technology choices with justification
4. Security, availability, scalability and observability approach
5. Risks, assumptions and open questions
6. A phased delivery plan` },

  { group: "Solution Architect", id: "sa-review", label: "Architecture review", text:
`Review this architecture against the well-architected pillars (operational excellence, security, reliability, performance efficiency, cost optimisation, sustainability).
Subject: {task}

Architecture description / diagram notes:
[paste here]

For each pillar give: what's good, gaps and risks (rated high/medium/low), and concrete recommendations. Finish with the top 5 actions in priority order.` },

  { group: "Solution Architect", id: "sa-options", label: "Options & trade-off analysis", text:
`Compare options for: {task}

Options:
A. [option]
B. [option]
C. [option]

Evaluation criteria and weights: [e.g. cost 25%, time to market 20%, scalability 20%, operability 15%, vendor lock-in 10%, team skills 10%]

Give a scored comparison table, the key trade-offs in plain language, a recommendation with the conditions under which you'd change it, and the risks of the recommended option with mitigations.` },

  { group: "Solution Architect", id: "sa-adr", label: "Architecture Decision Record (ADR)", text:
`Write an Architecture Decision Record for: {task}

Use this structure:
- Title and ADR number: [ADR-000X]
- Status: [Proposed / Accepted / Superseded]
- Context: [forces, constraints, requirements driving the decision]
- Decision: [what we will do]
- Options considered: [with pros and cons]
- Consequences: positive, negative, and follow-up work
- Compliance / security considerations
Keep it concise enough to read in five minutes.` },

  { group: "Solution Architect", id: "sa-nfr", label: "Non-functional requirements", text:
`Draft measurable non-functional requirements for: {task}

System summary: [what it does, users, criticality]
Cover: availability (SLA/SLO, RTO/RPO), performance (latency, throughput), scalability, security (authN/Z, encryption in transit and at rest, audit logging, data classification), privacy and compliance, observability, maintainability, accessibility, and cost limits.
Write each as a testable statement with a target value and how it will be verified.` },

  { group: "Solution Architect", id: "sa-threat", label: "Threat model / security review", text:
`Perform a STRIDE threat model for: {task}

Components and data flows: [list services, data stores, external integrations, trust boundaries]
Data handled: [types and sensitivity - personal data, payment, credentials]

For each threat: description, affected component, likelihood and impact, existing controls, and recommended mitigations. Include identity and secrets management, input validation, logging without sensitive data, and dependency risks.` },

  { group: "Solution Architect", id: "sa-integration", label: "Integration design (APIs & events)", text:
`Design the integration for: {task}

Systems involved: [source -> target, ownership]
Data exchanged: [entities, volumes, frequency, latency needs]

Recommend sync API vs async messaging vs batch, and give: interface contracts (endpoints or event schemas), error handling, retries and idempotency, versioning, security (OAuth2 scopes, mTLS), monitoring, and a sequence of calls I can turn into a sequence diagram.` },

  { group: "Solution Architect", id: "sa-migration", label: "Migration plan", text:
`Create a migration plan for: {task}

Current state: [systems, data size, dependencies]
Target state: [platform / architecture]
Constraints: [downtime allowed, deadline, team size, compliance]

Include: migration strategy (rehost/replatform/refactor etc.) per component, phases and waves, data migration and validation approach, cutover and rollback plan, testing, risks with mitigations, and a rough timeline.` },

  { group: "Solution Architect", id: "sa-cost", label: "Cloud cost estimate", text:
`Estimate the monthly cloud cost for: {task}

Provider and region: [Azure / AWS / GCP, region]
Workload: [compute, storage, database, traffic, environments (dev/test/prod)]

Break the estimate down per service with assumptions, show low / expected / high scenarios, and suggest optimisations (reserved capacity, autoscaling, storage tiers, right-sizing). Flag what I should verify in the provider's pricing calculator.` },

  { group: "Solution Architect", id: "sa-exec", label: "Executive summary for stakeholders", text:
`Turn the following technical material into a one-page executive summary for [audience: CIO / business sponsor / steering committee].
Topic: {task}

Material:
[paste notes]

Structure: the problem in business terms, the recommended approach, benefits, cost and timeline, key risks, and the decision needed from them. Plain language, no jargon, at most 300 words.` },

  /* ---------------- Developer (more) ---------------- */
  { group: "Developer", id: "dev-api", label: "Design a REST API endpoint", text:
`Design a REST API for: {task}

Resource(s): [e.g. orders, customers]
Consumers: [web app, mobile, partners]
Rules: [validation, permissions, idempotency needs]

Give me: endpoints with methods and paths, request/response JSON examples, status codes and error format (RFC 9457 problem details), pagination/filtering/sorting, authentication and authorisation (scopes/roles), versioning, rate limiting, and an OpenAPI 3.1 snippet for the main endpoint.` },

  { group: "Developer", id: "dev-secure", label: "Secure code review (OWASP)", text:
`Review this code for security vulnerabilities, using the OWASP Top 10 and ASVS as a checklist.
Context: {task}

\`\`\`
[paste code]
\`\`\`

Look for: injection (SQL, command, LDAP), broken access control, auth/session flaws, unsafe deserialisation, SSRF, XSS, secrets in code, weak crypto, missing input validation, sensitive data in logs, and vulnerable dependencies.
For each finding: severity, the vulnerable line, how it could be exploited, and the corrected code.` },

  { group: "Developer", id: "dev-regex", label: "Write a regular expression", text:
`Write a regular expression for: {task}
Flavour: [JavaScript / .NET / Python / PCRE]

Should match:
- [example 1]
- [example 2]
Should NOT match:
- [example 3]
- [example 4]

Explain each part of the pattern, list edge cases, and give a short code snippet that uses it. Avoid catastrophic backtracking.` },

  { group: "Developer", id: "dev-upgrade", label: "Upgrade a framework / library", text:
`Help me upgrade [library/framework] from version [X] to [Y] for: {task}

Project details: [language, build tool, key dependencies]
Current usage: [features we rely on]

List the breaking changes that affect us, the step-by-step upgrade plan, code changes with before/after examples, config changes, deprecated APIs to replace, and how to test and roll back safely.` },

  { group: "Developer", id: "dev-docker", label: "Write a Dockerfile", text:
`Write a production-ready Dockerfile for: {task}

App: [language/runtime and version, build command, start command, port]
Requirements: [environment variables (no secrets in the image), health check, file uploads, etc.]

Use a multi-stage build, a small pinned base image, a non-root user, a proper .dockerignore, layer caching for dependencies, and a HEALTHCHECK. Explain each section and how to build and run it locally.` },

  { group: "Developer", id: "dev-cicd", label: "CI/CD pipeline", text:
`Create a CI/CD pipeline for: {task}
Platform: [GitHub Actions / Azure DevOps / GitLab CI / Jenkins]

Stages: install and cache dependencies, lint, unit tests with coverage, build, security scans (dependencies, SAST, secrets), build and push image, deploy to [dev/test/prod] with approval gates.
Secrets must come from the platform's secret store. Give me the full YAML and explain each job.` },

  { group: "Developer", id: "dev-script", label: "Automation script (PowerShell / Bash)", text:
`Write a [PowerShell / Bash / Python] script to: {task}

Inputs: [parameters, files, environment]
Steps: [what it must do]
Output: [files, report, exit codes]

Requirements: parameter validation, clear error handling, a --dry-run / -WhatIf option for anything destructive, logging without sensitive data, and comments. Show example usage.` },

  { group: "Developer", id: "dev-schema", label: "Design a database schema", text:
`Design a relational database schema for: {task}
Database: [PostgreSQL / SQL Server / MySQL]

Entities and rules: [list entities, relationships, cardinality, business rules]
Expected volumes: [rows per table, growth]

Give me: tables with columns and types, primary/foreign keys, constraints, indexes for the main queries, an ER diagram in Mermaid, the CREATE TABLE DDL, and notes on handling personal data (minimisation, encryption, retention).` },

  { group: "Developer", id: "dev-convert", label: "Convert code to another language", text:
`Convert this code from [source language] to [target language] for: {task}

\`\`\`
[paste code]
\`\`\`

Keep the behaviour identical, use idiomatic [target language] style and standard libraries, handle errors the [target language] way, and point out any behaviour that can't be translated directly. Include tests that prove both versions behave the same.` },

  { group: "Developer", id: "dev-breakdown", label: "Break down & estimate a story", text:
`Break this work into development tasks and estimate it: {task}
Link: {link}

Context: [team size, tech stack, definition of done]

Give me: clarifying questions first, then a task list (each under one day) with estimates in hours, dependencies, risks and unknowns, acceptance criteria in Given/When/Then form, and test cases to cover.` },

  { group: "Developer", id: "dev-logging", label: "Add logging & observability", text:
`Add structured logging, metrics and tracing to: {task}

\`\`\`
[paste code or describe the service]
\`\`\`
Stack: [e.g. OpenTelemetry, Serilog, Application Insights, Datadog]

Show where to log and at what level, the fields to include (correlation IDs, but never personal data, tokens or passwords), key metrics and their names, trace spans, and example alerts with thresholds.` },

  { group: "Developer", id: "dev-git", label: "Git help", text:
`I need help with Git: {task}

Current situation: [what you did, output of \`git status\` / \`git log --oneline -n 10\`]
Goal: [what you want to end up with]

Give me the exact commands step by step, explain what each one does, warn me before anything that rewrites shared history, and show how to undo it if something goes wrong.` },

  { group: "Developer", id: "dev-a11y", label: "Accessibility review (WCAG)", text:
`Review this UI for accessibility against WCAG 2.2 AA: {task}

\`\`\`
[paste HTML/JSX or describe the screen]
\`\`\`

Check: semantic structure, keyboard navigation and focus order, labels and ARIA usage, colour contrast, text alternatives, error messages in forms, motion and timing. For each issue: the WCAG criterion, impact, and the fixed code.` },

  /* ---------------- Solution Architect (more) ---------------- */
  { group: "Solution Architect", id: "sa-c4", label: "C4 architecture diagrams", text:
`Create C4 model diagrams for: {task}

System description: [purpose, users, external systems, main containers]

Produce: a System Context diagram and a Container diagram in Mermaid (C4 syntax) or PlantUML, with a short description of each element, its technology and responsibilities, and the key relationships and protocols. Note any assumptions.` },

  { group: "Solution Architect", id: "sa-dr", label: "Disaster recovery & business continuity", text:
`Design a disaster recovery approach for: {task}

Business requirements: RTO [e.g. 4 h], RPO [e.g. 15 min], criticality [tier]
Current setup: [regions, data stores, dependencies]

Compare DR strategies (backup/restore, pilot light, warm standby, active-active) with cost and complexity, recommend one, and give the failover and failback runbook, data replication approach, testing schedule and roles.` },

  { group: "Solution Architect", id: "sa-data", label: "Data architecture", text:
`Propose a data architecture for: {task}

Sources: [systems, formats, volumes, frequency]
Consumers: [reports, ML, APIs, partners]
Constraints: [latency, data residency, GDPR, retention]

Cover: ingestion (batch/stream), storage layers (e.g. bronze/silver/gold), data model, governance and lineage, data quality checks, security and access control (classification, masking), and the recommended technologies with reasons.` },

  { group: "Solution Architect", id: "sa-iam", label: "Identity & access design", text:
`Design identity and access management for: {task}

Users: [employees, partners, customers, services]
Identity provider: [Entra ID / Okta / Keycloak / other]
Applications: [web, mobile, APIs, legacy]

Cover: authentication flows (OIDC/OAuth 2.0/SAML), MFA and conditional access, role/attribute-based authorisation, service-to-service identity (managed identities, workload identity), secrets management, joiner-mover-leaver process, and audit logging.` },

  { group: "Solution Architect", id: "sa-buildbuy", label: "Build vs buy vs SaaS", text:
`Help me decide build vs buy vs SaaS for: {task}

Need: [capabilities required]
Candidates: [products or "build in-house"]
Context: [budget, team skills, timeline, integration needs, compliance]

Compare total cost of ownership over 3 years, time to value, fit to requirements, integration effort, vendor lock-in and exit strategy, security and compliance, and operational burden. End with a recommendation and the conditions that would change it.` },

  { group: "Solution Architect", id: "sa-rfp", label: "Vendor evaluation / RFP questions", text:
`Prepare a vendor evaluation for: {task}

Write: RFP/RFI questions grouped by functional fit, architecture and integration (APIs, events, SSO), security and compliance (SOC 2, ISO 27001, GDPR, data residency, pen tests), operations (SLA, support, monitoring), commercial terms and exit/data portability.
Then give a weighted scoring matrix template and red flags to watch for in answers.` },

  { group: "Solution Architect", id: "sa-microservices", label: "Microservices / domain decomposition", text:
`Help me decompose this system into services: {task}

Current system: [monolith description, modules, data]
Drivers: [scaling, team autonomy, release speed]

Use domain-driven design: identify bounded contexts, propose services and their data ownership, communication style (sync vs events), how to handle cross-service transactions (sagas/outbox), and a strangler-fig migration order. Also say when NOT to split.` },

  { group: "Solution Architect", id: "sa-events", label: "Event-driven architecture", text:
`Design an event-driven solution for: {task}

Events and producers: [what happens and where]
Consumers: [who reacts and how fast]
Platform: [Kafka / Event Hubs / Service Bus / SNS+SQS / other]

Cover: event types and schema (with versioning and a schema registry), topics/queues layout, ordering and partitioning, delivery guarantees, idempotent consumers, dead-letter handling, replay, monitoring, and security.` },

  { group: "Solution Architect", id: "sa-capacity", label: "Capacity & scalability plan", text:
`Create a capacity and scalability plan for: {task}

Current load: [users, requests/sec, data size]
Expected growth: [e.g. 3x in 12 months, seasonal peaks]
Architecture: [components]

Identify bottlenecks per component, estimate required capacity, recommend scaling strategies (horizontal, caching, queueing, read replicas, partitioning), load test scenarios with targets, and cost impact.` },

  { group: "Solution Architect", id: "sa-landing", label: "Cloud landing zone", text:
`Design a cloud landing zone for: {task}
Provider: [Azure / AWS / GCP]

Cover: account/subscription structure, management groups/OUs, networking (hub-spoke, private endpoints, ingress/egress), identity and RBAC, policy guardrails, logging and security monitoring, cost management and tagging, and CI/CD for infrastructure as code. Align with the provider's Well-Architected / CAF guidance.` },

  { group: "Solution Architect", id: "sa-compliance", label: "Compliance mapping (GDPR / ISO / SOC 2)", text:
`Map this solution's controls to compliance requirements: {task}

Frameworks: [GDPR, ISO 27001, SOC 2, PCI DSS, HIPAA]
Solution summary: [components, data types, locations]

For each relevant requirement: the control we have, gaps, and actions. Include data protection (lawful basis, minimisation, retention, data subject rights, DPIA need), encryption, access control, logging, vendor management and incident response.` },

  { group: "Solution Architect", id: "sa-techdebt", label: "Technical debt assessment", text:
`Assess the technical debt in: {task}

System details: [age, stack, known pain points, incident history, deployment frequency]

Categorise the debt (architecture, code, infrastructure, security, documentation, testing), rate each item by business impact and effort, and propose a prioritised remediation roadmap with quick wins first, plus metrics to track progress.` },

  { group: "Solution Architect", id: "sa-roadmap", label: "Technology roadmap", text:
`Create a 12–18 month technology roadmap for: {task}

Business goals: [goals]
Current state: [key systems and constraints]
Initiatives under consideration: [list]

Group work into themes and quarters, show dependencies and milestones, resourcing assumptions, risks, and how each item ties back to a business goal. Present it as a table I can paste into slides.` },

  { group: "Solution Architect", id: "sa-risk", label: "Risk register", text:
`Build a risk register for: {task}

Project context: [scope, timeline, technology, vendors]

For each risk: ID, description, category (technical, security, delivery, vendor, people, compliance), likelihood and impact (1–5), score, owner, mitigation, contingency and trigger. Include at least 12 risks and highlight the top 5.` },

  /* ---------------- Developer · SAP (from your timesheet) ---------------- */
  { group: "Developer", id: "dev-sap-abap", label: "SAP ABAP development (clean core)", text:
`You are a senior SAP ABAP developer. Help me build: {task}

System: [S/4HANA Private Cloud / Public Cloud / ECC 6.0], release [e.g. 2023 FPS02]
Object type: [report / class / function module / enhancement / RAP BO / CDS view]
Functional spec / ticket: {link}
Business rule: [what it must do]
Tables / APIs involved: [e.g. VBAK/VBAP or I_SalesOrder]

Please give me:
- A technical design (objects to create, naming in the customer namespace Z/Y)
- The code using modern ABAP (inline declarations, new Open SQL, ABAP 7.5x+ syntax), released APIs where possible
- Authority checks, error handling and messages
- A unit test class (ABAP Unit with test doubles) and ATC / code-inspector points to check
- Transport notes: objects, dependencies and the order to move them` },

  { group: "Developer", id: "dev-sap-cds", label: "SAP CDS view / VDM", text:
`Help me create a CDS view for: {task}

Data needed: [fields and their meaning]
Source tables or existing views: [e.g. I_Product, I_BillOfMaterial, Z tables]
Consumers: [Fiori app / OData service / analytics query / RAP BO / extract]
Volume: [rows, filters typically used]

Give me: the view stack (basic → composite → consumption, following VDM naming), the CDS DDL with associations instead of joins where sensible, annotations (@AccessControl, @ObjectModel, @UI or @Analytics as needed), a DCL access-control role, parameters and filters, and performance tips (pushdown, avoiding calculated fields on large tables).` },

  { group: "Developer", id: "dev-sap-rap", label: "SAP RAP business object / Fiori app", text:
`Help me build a RAP business object and Fiori elements app for: {task}

Entity and fields: [list]
Operations: [create / update / delete / actions / determinations / validations]
Managed or unmanaged: [managed / unmanaged with existing BAPI]
Draft needed: [yes/no]

Give me: the table, interface and projection CDS views, behaviour definition and implementation, validations and determinations, a service definition and binding (OData V4), UI annotations for list report and object page, authorisation (instance and global), and how to test it in the Fiori preview.` },

  { group: "Developer", id: "dev-sap-badi", label: "SAP enhancement / BAdI / user exit", text:
`I need to change standard SAP behaviour: {task}

Transaction / app / process: [e.g. VA01, ME21N, Manage Purchase Orders]
What should happen: [rule]
When: [on save, on check, on field change, at output]
System: [S/4 Private / Public Cloud / ECC]

Find the right extension point in this order: key-user extensibility / Custom Fields and Logic (cloud BAdI), released BAdIs, classic BAdIs, enhancement spots, then user exits. For the best option give: how to locate it (SE18/SE19/CMOD, BAdI definition name if known), the implementation code, filter values, how to switch it off, and side effects to test.` },

  { group: "Developer", id: "dev-sap-idoc", label: "SAP IDoc / EDI troubleshooting", text:
`Help me fix an IDoc / EDI problem: {task}

Message type / basic type: [e.g. ORDERS05, DESADV, INVOIC02]
Direction: [inbound / outbound]
Status and error: [e.g. status 51 - paste message text]
Partner profile / port: [details]
Middleware: [CPI / PI/PO / EDI provider]

Walk me through: reading the status records (WE02/WE05), checking partner profiles (WE20) and process code, common causes for this status, debugging the inbound function module, reprocessing (BD87) safely, and a permanent fix. Include a short checklist for the support team.` },

  { group: "Developer", id: "dev-sap-cpi", label: "SAP Integration Suite (CPI) iFlow", text:
`Design and build a CPI integration flow for: {task}

Source → target: [e.g. Salesforce → S/4HANA sales quote, S/4 → label printer]
Trigger: [event / schedule / API call]
Adapters: [HTTPS, OData, SOAP, IDoc, SFTP, AS2, REST]
Payload: [JSON / XML / CSV] and sample:
[paste sample]

Give me: the iFlow steps, message mapping (or Groovy script) with field mapping table, authentication for both ends (OAuth, certificates, communication arrangement), error handling with retries and alerting, logging without exposing personal data, and test cases including failure scenarios.` },

  { group: "Developer", id: "dev-sap-api", label: "SAP API / OData integration", text:
`Help me integrate with SAP using APIs for: {task}

System: [S/4 Public Cloud / Private Cloud / ByDesign]
Business object: [e.g. Bill of Material, Sales Quotation, Production Order Confirmation]
Caller: [Salesforce, MuleSoft, custom app, Power Automate]

Find the right released API on the SAP Business Accelerator Hub, then give: the communication scenario/arrangement and user setup, the endpoint and HTTP methods, sample request and response, CSRF token handling, batch ($batch) or deep insert if needed, paging and filtering, error messages and how to read them, and a Postman test collection outline.` },

  { group: "Developer", id: "dev-sap-form", label: "SAP form / label output (Adobe, NiceLabel)", text:
`Help me build a print output for: {task}

Output: [e.g. handling-unit label, transfer order form, invoice, packing list]
Technology: [Adobe Forms / Smart Forms / Output Management (BRF+) / NiceLabel / Bartender]
Trigger: [output type / condition record / manual print]
Layout: [fields, barcode type (Code128, QR, GS1), page size]

Give me: the data retrieval (interface or CDS view), form/label design steps, barcode settings, output determination setup, printer/queue configuration, how to reprint, and test cases (multi-page, special characters, missing data).` },

  { group: "Developer", id: "dev-sap-workflow", label: "SAP approval workflow", text:
`Help me build an approval workflow for: {task}

Document: [purchase order / purchase requisition / supplier invoice / sales quote]
Approval rules: [amount thresholds, cost centre, plant, material group]
Approvers: [roles or responsibility management]
System: [S/4 flexible workflow / classic SAP Business Workflow / BTP Process Automation]

Give me: the recommended tool and why, start conditions, step sequence and agent determination, deadlines and substitutions, notifications (Fiori inbox / email), what happens on rejection or change after approval, the configuration or code needed, and a test matrix of approval paths.` },

  { group: "Developer", id: "dev-sap-dump", label: "Debug an SAP short dump / error", text:
`Help me find the cause of this SAP error: {task}

Where: [transaction / app / background job / interface]
Error or dump (ST22 summary): [paste runtime error, exception, program, line]
Recent changes: [transports, notes, config]
Can it be reproduced: [steps]

Explain what the error means, the most likely causes in order, exactly where to set breakpoints (including in update tasks or background jobs via SM50/JDBG), what to check in SM21/SLG1/ST22, whether an SAP Note may already fix it (and what to search for), and the fix.` },

  { group: "Developer", id: "dev-sap-note", label: "Apply an SAP Note safely", text:
`I need to apply an SAP Note for: {task}

Note number and title: [e.g. 1234567 - ...]
System and support package: [release, SP]
Reason: [symptom being fixed]

Give me a checklist: check validity and prerequisites, download with SNOTE and review the corrections, manual pre/post-implementation steps, objects affected and possible clashes with our modifications, the transport, how to test the fix and regression areas, and how to document it for the change ticket.` },

  { group: "Developer", id: "dev-sap-migration", label: "SAP data load / migration program", text:
`Help me load data into SAP: {task}

Data: [object - e.g. historical sales, BOMs, material characteristics, open orders]
Source: [legacy system / Excel / CSV / database]
Volume: [rows]
Tool options: [Migration Cockpit, custom ABAP upload, LSMW (ECC), API, BAPI]

Give me: the recommended tool, the field mapping template, validation rules and a pre-load data quality report, the load program or steps (with test run / simulate mode), error log and reprocessing, reconciliation counts and totals after the load, and how to make it re-runnable for mock loads and cutover.` },

  { group: "Developer", id: "dev-sap-custcode", label: "ECC → S/4 custom code remediation", text:
`Help me remediate custom code for the S/4HANA move: {task}

Object(s): [program / class / enhancement names]
ATC / simplification findings: [paste findings]
Target: [S/4 Private Cloud release / Public Cloud]

For each finding explain: what changed in S/4 (e.g. MATNR length, VBUK/VBUP removal, MSEG → MATDOC, customer/vendor → Business Partner, credit management), the fix with before/after code, whether the object can be retired or replaced by standard, and how to test it.` },

  { group: "Developer", id: "dev-sap-ts", label: "Write a technical specification (FRICEW)", text:
`Write a technical specification for this FRICEW object: {task}
Functional spec / ticket: {link}

Object type: [Form / Report / Interface / Conversion / Enhancement / Workflow]
Business requirement summary: [paste or summarise]

Sections: overview and scope, assumptions, design (objects, data flow, selection logic, pseudo-code), tables/CDS/APIs used, enhancements or configuration, error handling and logging, security/authorisations, performance, unit test cases (input, expected result), transport list, and open questions for the functional consultant.` },

  { group: "Developer", id: "dev-sap-testscript", label: "SAP unit / SIT / UAT test scripts", text:
`Write test scripts for: {task}

Process / object: [e.g. pick and pack of finished goods, PO approval workflow, BOM interface]
Test level: [unit / SIT / UAT / regression]
Org data: [company code, plant, sales org - test values only]

Produce a table: test ID, scenario, preconditions and test data, steps (transaction/app and actions), expected result, and pass/fail column. Cover happy path, negative cases, boundary values, authorisations and integration touchpoints, and list the master data that must exist first.` },

  /* ---------------- Solution Architect · SAP (from your timesheet) ---------------- */
  { group: "Solution Architect", id: "sa-sap-s4conv", label: "ECC → S/4HANA conversion approach", text:
`Help me plan the move from ECC to S/4HANA for: {task}

Current landscape: [ECC version, DB, modules in use, custom code volume, interfaces]
Target: [RISE Private Cloud / Public Cloud / on-premise]
Drivers and constraints: [timeline, 2027 end of maintenance, budget, business change appetite]

Compare greenfield, brownfield (system conversion) and selective data transition for this situation, then give: the recommended approach, phases (prepare/explore/realise/deploy), readiness check and simplification items to address, custom code and interface strategy, data volume clean-up, testing and mock conversions, cutover and downtime approach, and key risks.` },

  { group: "Solution Architect", id: "sa-sap-cleancore", label: "Clean core & extensibility decision", text:
`Decide how to extend SAP for: {task}

Requirement: [what the business needs]
System: [S/4 Public Cloud / Private Cloud / ByDesign]

Assess options in clean-core order: standard configuration, key-user extensibility (custom fields, custom logic, custom CDS views), developer extensibility (on-stack ABAP Cloud / RAP), side-by-side on SAP BTP (CAP, Build Apps, Process Automation), and classic extensions (last resort). For each: fit, upgrade-safety, effort, skills, licensing and ongoing support. Recommend one with reasons.` },

  { group: "Solution Architect", id: "sa-sap-frice", label: "FRICEW / RICEFW inventory & estimates", text:
`Build a FRICEW inventory and estimate for: {task}

Inputs: [list of gaps / requirements, or paste workshop notes]
System: [S/4 / ByD / ECC]

For each object: ID, type (Form, Report, Interface, Conversion, Enhancement, Workflow), description, complexity (low/medium/high/very high) with the reason, standard or SAP-delivered alternative to check first, design + build + unit test hours, dependencies, and owner. Then summarise totals by type and complexity, assumptions, and risks to the estimate.` },

  { group: "Solution Architect", id: "sa-sap-integ", label: "SAP ↔ third-party integration architecture", text:
`Design the integration between SAP and another system: {task}

Systems: [e.g. S/4HANA ↔ Salesforce, Shopify, MES, label printing, Concur, Ariba, bank]
Middleware: [SAP Integration Suite / MuleSoft / Boomi / direct]
Business flows: [quote, order, BOM, pricing, invoices, master data]

Give me: a flow inventory (direction, trigger, frequency, volume, sync/async), system of record per data object, the API/IDoc/event to use on the SAP side, error handling and monitoring ownership, security (auth, network, certificates), and an interface spec template for each flow.` },

  { group: "Solution Architect", id: "sa-sap-cutover", label: "SAP go-live cutover plan", text:
`Create a cutover plan for: {task}
Go-live date: {date}

Scope: [systems, company codes/plants, interfaces]
Downtime window: [hours]
Data to migrate: [objects]

Produce a cutover runbook table: task ID, task, owner role, start/end, duration, dependency, and validation. Cover pre-cutover (freeze, transports, config, master data), technical cutover, data loads and reconciliation, interface switch-over, business validation, go/no-go criteria and checkpoints, rollback plan, and hypercare (support rota, issue triage, daily calls).` },

  { group: "Solution Architect", id: "sa-sap-ams", label: "AMS ticket analysis & root cause", text:
`Analyse this support ticket and propose a solution: {task}
Ticket: {link}

Symptom reported: [what the user sees]
Process area: [e.g. COGS variance, picking, GR/IR clearing, depreciation, production confirmation]
Data examples: [document numbers - no personal data]
Recent changes: [transports, config, notes]

Give me: questions to clarify with the user, likely root causes (config, master data, custom code, standard behaviour), how to prove each one, the recommended fix (configuration, code, data correction, or user training), estimated effort, test scenarios, and a short reply to the business in plain language.` },

  { group: "Solution Architect", id: "sa-sap-fitgap", label: "Fit-to-standard / gap analysis", text:
`Run a fit-to-standard analysis for: {task}

Business process: [e.g. order to cash, procure to pay, plan to produce]
Requirements: [list from workshops]
System and scope items / best-practice processes: [if known]

For each requirement: fit with standard (yes / with configuration / gap), the SAP best-practice process or app that covers it, the gap reason, options to close the gap (process change, key-user extension, development, partner solution), and recommendation. End with the gaps worth building and the ones to challenge with the business.` },

  /* ---------------- Dev Lead ---------------- */
  { group: "Dev Lead", id: "lead-standup", label: "Daily stand-up summary", text:
`Turn these stand-up notes into a crisp summary: {task}
Date: {date}

Notes per developer (role or initials only):
[paste: yesterday / today / blockers]

Output: a 5-line team summary, a blockers table (blocker, owner, needed from, by when), items at risk of missing the sprint, and follow-ups I should do as dev lead today. Keep it short enough to paste into Teams/Slack.` },

  { group: "Dev Lead", id: "lead-sprint", label: "Sprint planning", text:
`Help me plan the next sprint for: {task}

Sprint length and dates: [e.g. 2 weeks from {date}]
Team capacity: [developers, days off, % on support]
Velocity (last 3 sprints): [points or hours]
Candidate backlog items with estimates: [paste]
Must-haves / deadlines: [list]

Give me: a proposed sprint goal, the items to commit (within ~80% of capacity), stretch items, who could take what based on skills, dependencies and risks, and what to tell the product owner about anything that does not fit.` },

  { group: "Dev Lead", id: "lead-refine", label: "Backlog refinement & acceptance criteria", text:
`Help me refine this backlog item: {task}
Link: {link}

Current description: [paste]
System / area: [e.g. S/4 sales, CPI interface, Fiori app]

Rewrite it as a clear user story, add acceptance criteria in Given/When/Then form, list questions for the business or functional consultant, technical notes and dependencies, a suggested split if it is too big, and a story-point or hours estimate range with assumptions. Check it against the Definition of Ready.` },

  { group: "Dev Lead", id: "lead-estimate", label: "Estimate a piece of work", text:
`Help me produce a defensible estimate for: {task}

Scope: [description or spec link: {link}]
Team: [skills and seniority]
Known unknowns: [unclear requirements, new technology, integrations]

Break it into tasks (design, build, unit test, code review, SIT support, documentation, transport/deployment), estimate each as best / likely / worst case, give a three-point (PERT) total, a contingency recommendation with reasons, assumptions and exclusions, and a short message to the project manager explaining the number.` },

  { group: "Dev Lead", id: "lead-standards", label: "Coding standards & review checklist", text:
`Create coding standards and a code review checklist for: {task}

Technology: [e.g. ABAP Cloud / RAP / CDS, CPI Groovy, TypeScript, C#]
Team size and experience: [details]
Tools: [ATC, SonarQube, ESLint, abapGit, pull requests]

Cover: naming conventions, structure and modularisation, error handling and logging, performance rules, security (authority checks, injection, secrets), testing expectations, documentation, and transport/branch rules. Then a one-page reviewer checklist with must-fix vs nice-to-have, and how to roll it out without slowing the team.` },

  { group: "Dev Lead", id: "lead-dod", label: "Definition of Done / Ready", text:
`Draft a Definition of Ready and a Definition of Done for: {task}

Team context: [agile/scrum, SAP project phase, environments DEV → QA → PRD]
Quality gates we must meet: [code review, ATC clean, unit tests, functional sign-off, documentation]

Write both as short checklists a developer can tick off, explain why each item matters in one line, and suggest how to enforce them (board columns, PR templates, transport approval).` },

  { group: "Dev Lead", id: "lead-release", label: "Release / transport plan", text:
`Plan the release of: {task}
Target date: {date}

Changes included: [transports / PRs / features]
Landscape: [DEV → QA → PRD, or branches and environments]
Dependencies: [config transports, other teams, interfaces, SAP Notes]

Give me: the import/deploy sequence, pre-checks (dependencies, object locks, missing transports), approvals needed (CAB / change ticket), smoke tests after import, rollback approach, communication to users and support, and a release notes template.` },

  { group: "Dev Lead", id: "lead-triage", label: "Defect triage", text:
`Help me triage these defects: {task}

Defect list: [paste ID, title, area, reporter role, date, current status]
Phase: [SIT / UAT / hypercare / support]
Team availability: [developers and focus areas]

For each defect: severity and priority with a reason, likely area (code, config, data, test error, not a defect), suggested owner by skill, and next action. Then give the top 5 to fix first, any patterns suggesting a deeper root cause, and a short summary for the daily defect call.` },

  { group: "Dev Lead", id: "lead-status", label: "Weekly status report to PM", text:
`Write a weekly development status report for: {task}
Week ending: {date}

Progress: [objects/stories completed, in progress, not started]
Metrics: [burn-down, defects open/closed, hours vs estimate]
Risks/issues: [list]
Decisions needed: [list]

Format: overall RAG with one-line reason, progress against plan as a small table (by object type or epic), key achievements, risks and issues with mitigations, decisions/help needed from the PM, and next week's focus. Under 250 words.` },

  { group: "Dev Lead", id: "lead-risk", label: "Raise a risk / escalate an issue", text:
`Help me escalate this risk or issue clearly: {task}

What is happening: [facts]
Impact: [dates, cost, scope, quality]
What I have tried: [actions]
What I need: [decision, resource, priority call] and by when

Write a short escalation message (email or Teams) with: one-line headline, facts, impact, options with pros/cons, my recommendation, and the decision needed with a deadline. Keep it calm and factual.` },

  { group: "Dev Lead", id: "lead-onboard", label: "Onboard a new developer", text:
`Create an onboarding plan for a new developer joining: {task}

Role and skills: [e.g. mid-level ABAP developer, new to RAP]
Project: [system, landscape, tools, ways of working]
Start date: {date}

Give me: access checklist (systems, roles, VPN, tools, repos/transport access), first-week schedule with buddy sessions, a reading list (architecture, standards, specs), a small starter task, 30/60/90-day goals, and check-in questions for the end of week 1.` },

  { group: "Dev Lead", id: "lead-mentor", label: "1:1 / mentoring session", text:
`Help me prepare a 1:1 with a developer on my team: {task}

Context: [goals, recent work, strengths, areas to grow - no personal or health details]
Anything difficult to discuss: [e.g. missed estimates, code quality, workload]

Give me: an agenda, open questions to ask, specific and kind feedback using the situation-behaviour-impact format, a growth suggestion with a concrete next step (stretch task, training, pairing), and how to follow up.` },

  { group: "Dev Lead", id: "lead-allocation", label: "Work allocation & capacity", text:
`Help me allocate work across the team: {task}

Developers (role or initials) with skills and availability: [list]
Work items with estimates, priority and due dates: [list]
Constraints: [support duty, holidays, client time zones]

Propose an allocation table, flag overloads and single points of failure, suggest pairing for knowledge transfer, and list what will slip if capacity does not change.` },

  { group: "Dev Lead", id: "lead-retro", label: "Sprint retrospective", text:
`Plan and summarise a retrospective for: {task}
Date: {date}

Sprint facts: [goal met?, velocity, defects, incidents, notable events]
Team input (anonymised): [went well / didn't go well / ideas]

Suggest a 45-minute retro format, then group the input into themes, pick the 2-3 most valuable improvement actions with owners and how we will measure them, and write a short summary to share with the team.` },

  { group: "Dev Lead", id: "lead-handover", label: "Handover to support (AMS)", text:
`Create a handover pack from the project team to support for: {task}

Objects / features delivered: [list or link: {link}]
Go-live date: [date]
Support team: [internal / AMS partner]

Include: system and object overview, how each interface/job/workflow works and where to monitor it, known issues and workarounds, common errors with fixes, run-books for restarts and reprocessing, contacts by role, and a knowledge-transfer session plan with sign-off criteria.` },

  { group: "Dev Lead", id: "lead-interview", label: "Technical interview questions", text:
`Prepare a technical interview for: {task}

Role and level: [e.g. senior SAP ABAP / integration developer]
Key skills needed: [list]
Interview length: [minutes]

Give me: a structure, 10 questions from basic to advanced with what a strong answer includes, one practical exercise or code-review task, behavioural questions about teamwork and ownership, red flags, and a simple scoring rubric. Keep questions fair and job-related.` },

  { group: "Dev Lead", id: "lead-hypercare", label: "Go-live / hypercare plan", text:
`Plan the development team's go-live and hypercare support for: {task}
Go-live: {date}

Scope: [systems, interfaces, jobs]
Team and time zones: [roles]
Hypercare length: [e.g. 4 weeks]

Give me: a support rota, monitoring checklist (interfaces, IDocs, background jobs, dumps, queues) with frequency, triage and escalation path, daily stand-up agenda, criteria to exit hypercare, and a template for the daily hypercare report.` },

  /* ---------------- General ---------------- */
  { group: "General", id: "gen-status", label: "Status update", text:
`Write a concise status update about: {task}
Date: {date}

Audience: [manager / team / stakeholders]
Progress: [what was done]
Next: [what's planned]
Blockers / risks: [anything needing help]

Format: RAG status (green/amber/red) with one line why, then three short sections: Done, Next, Help needed. Under 150 words.` },

  { group: "General", id: "gen-meeting", label: "Meeting notes → actions", text:
`Turn these meeting notes into a clean summary: {task}
Date: {date}

Notes:
[paste raw notes]

Output: purpose, key decisions, action items as a table (action, owner, due date), open questions, and a two-sentence summary I can paste into an email.` },

  { group: "General", id: "gen-email", label: "Professional email", text:
`Write a professional email about: {task}

To: [recipient and relationship]
Goal: [what I want them to do or know]
Key points: [bullets]
Tone: [friendly / formal / firm]

Keep it short with a clear subject line and a specific ask. Give me two versions: one brief, one more detailed.` },

  { group: "General", id: "gen-learn", label: "Learn a new topic", text:
`I want to learn: {task}

My background: [what I already know]
Goal: [e.g. pass a certification, use it at work in 2 weeks]
Time available: [hours per week]

Explain the core concepts simply with an analogy, then give a step-by-step learning plan with hands-on exercises, a small practice project, common mistakes, and how I'll know I've got it.` },
];
