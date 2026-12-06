# Design decisions and AI assistance

## Scenario and alternatives

The course's Injury Law Office scenario describes a recurring review job across bills, medical records, insurer letters, and client communications. The paralegal or intake reviewer must connect documents to the correct existing matter, check dates and amounts, and explain what they changed. The instructor's scenario establishes a plausible workflow. Outside interviews and time-saving measurements remain open.

Manual checklists preserve human control but duplicate work. A general-purpose chat can summarize a document but leaves source verification and approval tracking to the reviewer. Matter Review combines extraction and source comparison on one screen, with an explicit transition from pending suggestion to approved detail. A conflict can become an assigned follow-up tied to its source document.

## Changes after prototyping

| Observation | Decision and effect |
| --- | --- |
| The Mac model omitted the matter ID on an incomplete bill. | Read the ID from the source in the local adapter. Use a new Mac analysis version so the same bill can be analyzed again without overwriting past decisions. |
| A review restored after a reload could become detached from the saved review list. | Resolve the active review to the stored document ID. Decisions made after reload update the same record. |
| Matching a field name across all documents produced unnecessary warnings. | Compare treatment data with the same provider and document category within a matter. Label differences as possible discrepancies. |
| A missing field could consume the next line when a regular expression accepted any whitespace. | Restrict field separators to horizontal whitespace and flag missing expected fields. |
| Potential model outputs can look authoritative and contain incorrect details. | Use guided generation with a fixed schema and verify the quote and value against the original text. Return only pending candidates without model access to actions or the record. |
| A cloud API required available credit. The project must have zero API cost. | Run guided extraction through Apple Foundation Models on a compatible Mac. Provide browser-based MiniLM inference for visitors and keep an explicit Rules option. |

## Material AI assistance

Codex helped implement and test the Mac ID check in [the local adapter](../server/ai-extraction.mjs). A stronger prompt would still leave matching dependent on model output. The adapter instead reads one colon-labeled Case or Matter line, optionally qualified by ID, Number, No., No or #. The value must be uppercase PI- followed by four digits, and there must be only one PI number in the text. The adapter discards generated matter IDs and passes the source line through the same quote and position checks as every other candidate. Neither the selected matter nor the filename supplies an ID. Valid IDs for other matters are displayed as written and block approval pending confirmation. A bare, repeated or unrecognized ID can require an extra manual check even when it belongs to the right matter.

Codex helped turn the requirements into implementation slices, draft and revise the client and local API, propose representative fixtures and tests, diagnose persistence and extraction defects, and organize the project artifacts. The runtime AI path is separate. Its output is verified against the document and presented as a suggestion.

A broad case-management system, a free-form AI summary, and automatic approval were excluded from the implementation. Browser checks and tests provided the evidence for the narrower workflow. Before submission, the student should rerun the demo, review the implementation and materials, and be prepared to explain the design and its limits.

## Document review interface

The opening screen puts both sample bills in one case file and groups paste and file intake below it. The navigation shows saved document and follow-up counts for the selected matter.

In the earlier layout the reviewer had to find the date among five fields and return to the menu for the next bill. The two built-in bills now open at the treatment date. An approved first date reveals a shortcut to the comparison. An escalated field links to the follow-up queue. On wide screens the highlighted document sits beside the fields. On phones the sample date includes its source line above the editable value. Unedited samples get this treatment without changing the stored order or making any decision for the reviewer.

| Reference | Choice in Matter Review |
| --- | --- |
| [Google Document AI Workbench](https://codelabs.developers.google.com/codelabs/docai-custom?hl=en#6) | Pair a field with its exact passage in the original document. Keep a return path when the reviewer opens a conflicting earlier source. |
| [GOV.UK summary list](https://design-system.service.gov.uk/components/summary-list/) | Keep the label, value, written status, and actions for a field together. Each action has a field-specific accessible name. |
| [USWDS file input](https://designsystem.digital.gov/components/file-input/) | Use a labeled native file chooser and put the accepted file type and size next to it. |

The app includes Bootstrap breadcrumbs and status badges, Bootstrap Icons, and the Public Sans font. The assets are bundled with the project so the local demo can run offline. [Asset sources and licenses](../dist/assets/SOURCES.md)

## Free public inference

A visitor can run the same field review without an account, API credits, or an Apple model. MiniLM is a sentence encoder. The worker compares each short English heading with the reference phrases in `dist/browser-fields.mjs`. It uses the highest cosine similarity for each supported field and an extra group of administrative headings to ignore. The winning field needs a similarity of at least 0.55 and a margin of 0.06 over the runner-up. These similarity cutoffs are prototype settings. Their predictive accuracy is uncalibrated. A preliminary run mislabeled “Insured name” as a claim number and “Physician name” as a client. The examples now distinguish doctor names from client names and exclude several administrative headings. This small evaluation cannot establish accuracy on office records.

The line parser copies the value and original quote. Document category, matter checks and discrepancy rules remain deterministic. Both model paths share `dist/model-validation.mjs` for unique quote, value and allowed-field checks. Review history and saved documents identify the extraction method. Running the same document in another mode creates a separate review. Nothing enters the approved record automatically.

The worker fetches static model files only when requested and stays available for the next document in that tab. A failed load, cancellation, or timeout stops the run and offers an explicit Rules action. The original text stays available. Codex assisted with model integration, the rejection examples, and replaying the normal and failure cases. [Model sources and licenses](../dist/ai/SOURCES.md)
