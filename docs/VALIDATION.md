# Validation and traceability

The checks use fictional documents. The browser run used Node.js on the local machine. Model service tests substitute simulated Responses API payloads. They verify parsing and rejection behavior and do not measure live model accuracy.

| Requirement | Evaluation | Observed result |
| --- | --- | --- |
| FR01–FR04 intake, matter and category | Load the sample and inspect its metadata. Paste an incomplete bill with an unknown matter ID and try approving a value. | Intake metadata appeared. The bill category was suggested. Approval was blocked until the selected matter was confirmed. |
| FR05–FR06 fields and source | Extract the fictional bill and compare each candidate's source offsets with the document. | Five expected fields passed the fixture test. All offsets referenced the exact original text. |
| FR07 duplicates and exceptions | Analyze an existing document again. Compare two bills from the same provider. Analyze an incomplete bill. | The same review reopened. The date discrepancy appeared. Missing provider and date were flagged. |
| FR08 and NFR03–05 human authority | Approve the first treatment date. Check the second bill before acting on it. Confirm the matter before approving an ambiguous record. | The approved value entered the record. A different pending value stayed in the workbench until a human acted. |
| FR09 follow-up | Escalate the second bill's date, add an owner and note, complete the task, and reload. | The completed task and note survived the reload. |
| FR10 AI behavior and failure | Run the simulated model response tests with missing sources, mismatched values, an unsupported field, a refusal, and a provider error. | Invalid candidates were dropped. Refusal and provider error produced extraction failures. Supported candidates were pending. |
| NFR01–02 privacy and access | Check fictional fixtures and confirm the local server binds to loopback. Inspect the private Site gate. | Test data is fictional. Local access is single-user and browser-local. Hosted access uses the owner's sign-in. |
| NFR06–08 usability and fallback | Run the rules demo without a key and inspect missing-field warnings. | The normal and exception cases were usable. No formal latency study or live model evaluation was performed. |
| NFR09–10 backup and audit | Test a valid older backup, duplicate IDs, and invalid source or task references. Inspect the human review history. | A compatible backup passed validation. Invalid backups were rejected. History records who, when, and the action. |

Run all 12 automated checks with `node --test tests/*.test.mjs`. The [README](../README.md) gives the browser workflow and commands for repeating it.

[Browser evidence](evidence/matter-review-demo.jpg) shows the flagged date, completed follow-up, duplicate warning, and approved record after reload.
