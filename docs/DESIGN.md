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

During the initial walkthrough, the project owner found that typing a name and moving through separate screens took too many steps. Codex helped shorten the path between checking a date and assigning a follow-up. Evaluation by injury office staff remains open.

The case selector is visible above every view. Reviewer and model settings have their own menu. **Demo Reviewer** is a prefilled label for the history. It grants no permissions. The four main destinations are **Review**, **Saved**, **Follow-ups** and **Approved**. Built-in examples can start analysis immediately in Browser AI or Rules. New or edited text requires confirmation that it is fictional before AI analysis.

The shortcuts combine a decision with navigation. Each has a specific limit.

| Action | Result and limit |
| --- | --- |
| **Approve date & compare** | On the first therapy bill, approve the date and open the second bill. Other fields stay pending. Both dates appear in the comparison. **Earlier source** opens the first bill and **Return to comparison** brings back the second. |
| **Flag for follow-up** | Record the escalation and open the task. A reviewer may choose a name from the assignee list or leave it unassigned. The due date is optional. |
| **Mark completed** | Require a note and offer **View approved record**. Completing the task does not approve the flagged date. |
| **Review ID mismatch** | Open an incomplete bill marked PI-9999 under PI-1042. Approval of even a correctly quoted amount is blocked. **Confirm selected case** opens a dialog. Only the explicit case-specific confirmation records an override. All field decisions stay unchanged. |

In the two-bill example, the green panel links to the approved date and the gold panel shows the date under review. The day count appears for a single comparison with two valid ISO calendar dates. Editing the suggestion updates the count without committing a decision. Multiple prior differences use a list. A gap by itself cannot establish how many visits occurred.

Codex helped implement the color cues, notifications and case override. A phone check showed an early popup covering the due-date label. The placement check now avoids labels and interactive controls. Text and icons accompany color. Brief status notifications pause on hover or keyboard focus, and Escape dismisses them. If space is too tight, the popup can be suppressed visually. Field decisions and unresolved case warnings remain visible. The override dialog defaults to **Keep blocked**.

On wide screens the highlighted document sits beside the suggested fields. On phones the quoted line stays close to the editable value. The two unedited bills open at the treatment date. The wrong-ID example opens at the amount so the reviewer can test the approval check. The saved order of the fields stays the same.

| Reference | Choice in Matter Review |
| --- | --- |
| [Google Document AI Workbench](https://codelabs.developers.google.com/codelabs/docai-custom?hl=en#6) | Pair a field with its exact passage in the original document. Keep a return path when the reviewer opens a conflicting earlier source. |
| [GOV.UK summary list](https://design-system.service.gov.uk/components/summary-list/) | Keep the label, value, written status, and actions for a field together. Each action has a field-specific accessible name. |
| [USWDS file input](https://designsystem.digital.gov/components/file-input/) | Use a labeled native file chooser and put the accepted file type and size next to it. |

After feedback from the project owner, Codex helped replace an illustrated welcome screen with a list of the sample bills. The sample rows use the same matter, engine and normalized-text lookup as reopening a document. The same list also shows medical bills saved for the selected case. It shows the source date separately from the review status and displays the corrected value if a reviewer changed it. The date status does not apply to other fields. Switching to PI-1086 hides both sample bills and the wrong-ID exercise.

The app bundles selected Bootstrap component styles, Bootstrap Icons and Public Sans. The new select, button and list styles use a CSS cascade layer so workspace styles take precedence. These assets work offline with the local server. [Asset sources and licenses](../dist/assets/SOURCES.md)

## Free public inference

A visitor can run the same field review without an account, API credits, or an Apple model. MiniLM is a sentence encoder. The worker compares each short English heading with the reference phrases in `dist/browser-fields.mjs`. It uses the highest cosine similarity for each supported field and an extra group of administrative headings to ignore. The winning field needs a similarity of at least 0.55 and a margin of 0.06 over the runner-up. These similarity cutoffs are prototype settings. Their predictive accuracy is uncalibrated. A preliminary run mislabeled “Insured name” as a claim number and “Physician name” as a client. The examples now distinguish doctor names from client names and exclude several administrative headings. This small evaluation cannot establish accuracy on office records.

The line parser copies the value and original quote. Document category, matter checks and discrepancy rules remain deterministic. Both model paths share `dist/model-validation.mjs` for unique quote, value and allowed-field checks. Review history and saved documents identify the extraction method. Running the same document in another mode creates a separate review. Nothing enters the approved record automatically.

The worker fetches static model files only when requested and stays available for the next document in that tab. A failed load, cancellation, or timeout stops the run and offers an explicit Rules action. The original text stays available. Codex assisted with model integration, the rejection examples, and replaying the normal and failure cases. [Model sources and licenses](../dist/ai/SOURCES.md)


## Bill dates and document intake

Codex helped implement and test the month calendar, field date picker, reusable filing choices and in-app Back control. The month calendar reads the original treatment value only when the quoted passage and its offset still match the document. A valid ISO date is required for month placement. A reviewer correction, an intake timestamp or a task due date cannot move a bill to another day. Multiple dated entries can point to one document. The field picker writes only to the editable input until the reviewer explicitly acts.

The sender and category catalog belongs to the local workspace. The stored filing choice and detected category are separate. A custom category on a detected medical bill preserves bill checks and calendar eligibility. Native selects retain keyboard and platform behavior, including a platform option menu on browsers without customizable selects. Back restores the view and the active case's in-memory draft. A case switch or reload clears the return path.
