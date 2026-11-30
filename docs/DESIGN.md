# Design decisions and AI assistance

## Scenario and alternatives

The course's Injury Law Office scenario describes a recurring review job across bills, medical records, insurer letters, and client communications. The paralegal or intake reviewer must connect documents to the correct existing matter, check dates and amounts, and explain what they changed. The instructor's scenario establishes a plausible workflow. Outside interviews and time-saving measurements remain open.

Manual checklists preserve human control but duplicate work. A general-purpose chat can summarize a document but leaves source verification and approval tracking to the reviewer. Matter Review combines extraction and source comparison on one screen, with an explicit transition from pending suggestion to approved detail. A conflict can become an assigned follow-up tied to its source document.

## Changes after prototyping

| Observation | Decision and effect |
| --- | --- |
| A review restored after a reload could become detached from the saved review list. | Resolve the active review to the stored document ID. Decisions made after reload update the same record. |
| Matching a field name across all documents produced unnecessary warnings. | Compare treatment data with the same provider and document category within a matter. Label differences as possible discrepancies. |
| A missing field could consume the next line when a regular expression accepted any whitespace. | Restrict field separators to horizontal whitespace and flag missing expected fields. |
| Potential model outputs can look authoritative and contain incorrect details. | Use guided generation with a fixed schema and verify the quote and value against the original text. Return only pending candidates without model access to actions or the record. |
| A cloud API required available credit. The project must have zero API cost. | Run guided extraction through Apple Foundation Models on a compatible Mac. Keep the portable Rules path for reviewers without this hardware and SDK. |

## Material AI assistance

Codex helped turn the requirements into implementation slices, draft and revise the client and local API, propose representative fixtures and tests, diagnose persistence and extraction defects, and organize the project artifacts. The runtime AI path is separate. Its output is verified against the document and presented as a suggestion.

A broad case-management system, a free-form AI summary, and automatic approval were excluded from the implementation. Browser checks and tests provided the evidence for the narrower workflow. Before submission, the student should rerun the demo, review the implementation and materials, and be prepared to explain the design and its limits.

## Document review interface

The opening screen shows the selected matter and its saved document and follow-up counts. The two fictional bills are available directly from this screen. A visitor can also start with their own fictional text. During review, the source and suggested fields share a split view on wide screens and stack on phones.

| Reference | Choice in Matter Review |
| --- | --- |
| [Google Document AI Workbench](https://codelabs.developers.google.com/codelabs/docai-custom?hl=en#6) | Pair a field with its exact passage in the original document. Keep a return path when the reviewer opens a conflicting earlier source. |
| [GOV.UK summary list](https://design-system.service.gov.uk/components/summary-list/) | Keep the label, value, written status, and actions for a field together. Each action has a field-specific accessible name. |
| [USWDS file input](https://designsystem.digital.gov/components/file-input/) | Use a labeled native file chooser and put the accepted file type and size next to it. |

The app includes Bootstrap breadcrumbs and status badges, Bootstrap Icons, and the Public Sans font. The assets are bundled with the project so the local demo can run offline. [Asset sources and licenses](../dist/assets/SOURCES.md)
