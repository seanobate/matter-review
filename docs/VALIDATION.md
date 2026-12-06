# Validation and traceability

The checks use fictional documents. The browser run used Node.js and Apple Foundation Models on an Apple silicon Mac with macOS 27. The model tests cover parsing and rejection with a test double. Live checks also exercised the normal bill, conflicting date, and incomplete bill.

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

Run all 16 automated checks with `node --test tests/*.test.mjs`. The [README](../README.md) gives the browser workflow and commands for repeating it.

[On-device browser evidence](evidence/matter-review-on-device-demo.jpg) shows the second fictional bill, an escalated discrepancy, and a completed follow-up after reload.

The [public browser demo](https://seanobate.github.io/matter-review/) also passed source highlighting, approval, discrepancy detection, escalation, and persistence after reload. The earlier run used Rules mode.

The redesigned workbench was exercised in a fresh Chrome profile at 1280 px and 390 px. Opening the treatment-date row highlighted its original quote. In the follow-up bill, the earlier-source link opened the first bill and the return control restored the comparison. Phone navigation returned focus from the source reader to the expanded field. The same run covered editing, duplicate detection, a missing reviewer name, escalation, follow-up completion, and reload.

## Browser AI checks

The automated test loads the bundled quantized MiniLM weights and inference runtime from disk. It maps five unfamiliar headings to the expected fields, checks each value and source offset, leaves decisions pending, and rejects repeated source phrases. An incomplete bill still triggers the missing provider and treatment date warnings.

On December 6, 2026, a fresh signed-out Chrome profile exercised both sample bills at the public GitHub Pages URL. Each returned five pending fields. The second bill used “Date of service” and linked the discrepancy to the approved “Treatment date” in the first bill. In a separate fictional input, “Billing facility”, “Date patient received care” and “Total payable” mapped to Provider, Treatment date and Amount. Rules omitted those three fields. Broader accuracy remains unmeasured.

Blocking either the model download or WebAssembly produced a visible error. Explicitly choosing Rules completed analysis with the text intact. Cancellation and retry, the 4,000-character and 40-line limits, consent, matter confirmation, follow-up completion and reload were also checked. Browser AI requests were body-free GETs to the same origin.

[Public Browser AI comparison](evidence/matter-review-browser-ai.png) shows the new date highlighted in the source and the earlier approved date linked beneath it. A separate run using the Mac helper returned six source-verified suggestions from the longer repository bill, including its description as an Event.

## Guided sample review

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
