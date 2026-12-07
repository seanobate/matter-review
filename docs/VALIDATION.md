# Validation and traceability

## Current review flow

All checks use fictional documents. For the shorter [walkthrough](../README.md#demo-walkthrough), signed-out Chrome ran MiniLM on the [public build](https://github.com/seanobate/matter-review/commit/191c05a) at widths of 1280, 390 and 320 pixels. These are browser viewports. All three passed. The pages fit at all three widths. The checks do not establish ease of use for office staff.

| Check | Observed result |
| --- | --- |
| Drop a fictional TXT and add filing choices | A PDF was refused without changing saved reviews. A TXT opened locally. New sender and category choices survived leaving the draft, returning and analyzing. |
| Filter, sort and search | The newest source date came first. A search with no matches offered reset. Searching Saved documents by sender found the custom-category review and combined with its field-status filter. |
| Open the month and date pickers | A marked calendar day opened the matching review. Returning restored the selected day. Correcting the first bill to October 13 changed the comparison to six days without moving its source. A selected follow-up due date survived completion. |
| Switch case, change mode and return to the list | PI-1086 hid the PI-1042 samples. The list showed Approved and Flagged after the walkthrough. Switching to Rules showed its own decisions. A Rules correction to October 11 left October 12 visible as the source date. |
| Show the extra fields, then hide them | The ID linked to its source and closing the list highlighted the date again. |
| Approve date & compare | October 12 was the only approved value. The follow-up opened with October 19 pending. Earlier source and Return to comparison highlighted the matching lines. |
| Flag for follow-up | The task opened directly. A blank note blocked completion. Choosing a demo assignee and completing with a note preserved the assignment and task on reload. October 19 stayed unapproved. |
| Review ID mismatch | PI-9999 appeared under PI-1042. The app flagged the missing provider and date and kept $85 pending after an approval attempt. |
| Compare and edit dates | The original pair showed 7 days apart. Editing October 19 to October 13 changed the count to 1. A non-ISO date hid the count. No change was approved. The Node test covers leap day, invalid dates and reversed order. |
| Read decision feedback | Approval, flag, completion and blocked-approval notifications appeared at each width. Escape dismissed them. The status or error stayed in the review. Local checks also covered reduced motion, keyboard focus and timer pause. |
| Override a case warning | Escape and **Keep blocked** both preserved the block. Confirming the named case unlocked decisions but left every suggestion pending. |
| Reopen saved work and start fresh | A simulated old assignment remained selectable. The practice tab retained its own example on reload and left the regular workspace unchanged. |
| Cancel the model download at the network layer | The explicit Rules option recovered the sample. Approval and comparison still worked. |

The [bill calendar](evidence/bill-calendar.png) shows the selected day in the public demo. The [date picker on a phone-sized viewport](evidence/date-picker.png) edits a suggestion before approval. The [browser check](../scripts/check-workspace.cjs) reproduces these paths with fictional inputs.

In separate local checks the live Apple model ran on two sample bills and three incomplete bills. All three incomplete reviews recovered the ID and flagged the two missing fields. The Node suite uses controlled responses for Mac extraction and runs the bundled MiniLM model. Codex assisted with the implementation and browser checks. The following sections include earlier tests and the controls used at the time.

## Requirement checks

| Requirement | Evaluation | Observed result |
| --- | --- | --- |
| FR01–FR04 intake, matter and category | Load the sample and inspect its metadata. Paste an incomplete bill with an unknown matter ID and try approving a value. | Intake metadata appeared. The bill category was suggested. Approval was blocked until the selected matter was confirmed. |
| FR05–FR06 fields and source | Extract the fictional bill and compare each candidate's source offsets with the document. | Five expected fields passed the fixture test. All offsets referenced the exact original text. |
| FR07 duplicates and exceptions | Analyze an existing document again. Compare two bills from the same provider. Analyze an incomplete bill. | The same review reopened. The date discrepancy appeared. Missing provider and date were flagged. |
| FR08 and NFR03–05 human authority | Approve the first treatment date. Check the second bill before acting on it. Confirm the matter before approving an ambiguous record. | The approved value entered the record. A different pending value stayed in the workbench until a human acted. |
| FR09 follow-up | Escalate the second bill's date, add an owner and note, complete the task, and reload. | The completed task and note survived the reload. |
| FR10 AI behavior and failure | Use modeled responses with missing sources, mismatched values, unsupported fields, invalid JSON, and an unavailable model. Run the live incomplete-bill fixture. | Invalid candidates were dropped and failures stopped extraction. The live model found the amount and supplied no provider or treatment date. |
| NFR01–02 privacy and access | Check fictional fixtures and confirm the local server binds to loopback. Open the public GitHub Pages demo without authentication. | Test data is fictional. The public demo opened directly and stored its own reviews in the test browser. |
| NFR06–08 usability and fallback | Run Rules mode and exercise the two fictional bills in on-device AI mode. Reload the completed follow-up. | The source quote highlighted correctly. Model results remained pending until a reviewer acted. The completed follow-up persisted. A formal latency study remains open. |
| NFR09–10 backup and audit | Test a valid older backup, duplicate IDs, and invalid source or task references. Inspect the human review history. | A compatible backup passed validation. Invalid backups were rejected. History records who, when, and the action. |

Run all 31 automated checks with `node --test tests/*.test.mjs`. The [README](../README.md) gives the browser workflow and commands for repeating it.

[Earlier on-device browser evidence](evidence/matter-review-on-device-demo.jpg) shows the second fictional bill, an escalated discrepancy, and a completed follow-up after reload.

The [public browser demo](https://seanobate.github.io/matter-review/) also passed source highlighting, approval, discrepancy detection, escalation, and persistence after reload. The earlier run used Rules mode.

The redesigned workbench was exercised in a fresh Chrome profile at 1280 px and 390 px. Opening the treatment-date row highlighted its original quote. In the follow-up bill, the earlier-source link opened the first bill and the return control restored the comparison. Phone navigation returned focus from the source reader to the expanded field. The same run covered editing, duplicate detection, a missing reviewer name, escalation, follow-up completion, and reload.

## Browser AI checks

The automated test loads the bundled quantized MiniLM weights and inference runtime from disk. It maps five unfamiliar headings to the expected fields, checks each value and source offset, leaves decisions pending, and rejects repeated source phrases. An incomplete bill still triggers the missing provider and treatment date warnings.

On December 6, 2026, a fresh signed-out Chrome profile exercised both sample bills at the public GitHub Pages URL. Each returned five pending fields. The second bill used “Date of service” and linked the discrepancy to the approved “Treatment date” in the first bill. In a separate fictional input, “Billing facility”, “Date patient received care” and “Total payable” mapped to Provider, Treatment date and Amount. Rules omitted those three fields. Broader accuracy remains unmeasured.

Blocking either the model download or WebAssembly produced a visible error. Explicitly choosing Rules completed analysis with the text intact. Cancellation and retry, the 4,000-character and 40-line limits, consent, matter confirmation, follow-up completion and reload were also checked. Browser AI requests were body-free GETs to the same origin.

[Public Browser AI comparison](evidence/matter-review-browser-ai.png) shows the new date highlighted in the source and the earlier approved date linked beneath it. A separate run using the Mac helper returned six source-verified suggestions from the longer repository bill, including its description as an Event.

## Earlier guided sample review

The revised layout passed keyboard checks at 1280 × 720, 390 × 844 and 320 × 650 pixels. Both bills stayed accessible from the opening screen. Approving the first date revealed **Compare follow-up bill**. Opening the earlier source and returning preserved the comparison. Escalation revealed **Open follow-up queue**. Completing the sample task required a note and the completed state survived reload.

## Loading feedback and motion

Codex assisted with download progress, review animations and slideshow transitions. The MiniLM regression test now checks the reported model byte count and confirms that later reviews reuse the loaded model. The bar measures the model file only. Setup and field matching have no measured percentage.

In Chrome, delaying the workspace script and model request exposed both loading screens. Canceling preserved the text for Rules. Checks at desktop and phone widths covered movement in the file illustration and source highlights, and verified that reduced motion disabled animation. In the slideshow, rapid navigation during a slow download displayed the most recently requested slide. A failed image offered the text, PDF and retry action.

## Mac matter ID regression

In an earlier Apple run the ID was absent from the suggestions even though [the incomplete bill](../samples/fictional-missing-fields.txt) contained `Matter: PI-1042`. Three new [regression tests](../tests/ai-extraction.test.mjs) supply controlled model responses for omitted, invented, mislabeled, repeated and conflicting IDs. All three initially failed, then passed with the local source check.

Live checks used Apple Foundation Models through the local app on December 6, 2026. Each bill started in an isolated Chrome session or a new review.

| Input | Observed behavior |
| --- | --- |
| Incomplete bill, three independent runs | PI-1042, Jordan Ellis and $85.00 were pending. The ID pointed to its original line. Provider and treatment date were still flagged as missing. |
| Built-in therapy and follow-up bills | The same matter ID appeared with dates October 12 and 19. The reviewer could compare the two sources after approving the first date. |
| PI-1086 in the bill with PI-1042 selected | The app displayed the source ID and blocked approval until the reviewer confirmed the matter. |
| Missing, repeated or conflicting IDs | No matter ID was proposed. Approval required confirmation. |
| Simulated earlier Mac review | Reanalysis created a separate review with the recovered ID. The earlier history and decisions were retained. |

One conflict test exposed a second error. Apple labeled an additional reference, PI-1086, as a claim number. The adapter now reserves standalone PI numbers for matter IDs and drops proposals with that value under other labels. This restriction can also omit a real claim number in the same format. These checks cover fictional fixtures only.
