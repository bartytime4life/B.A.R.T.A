# Ask Qwen in Operations

Run Ollama on the same computer as the application server. Check `ollama list` for `qwen4:latest`. To use the smaller installed model, set `SUITE_QWEN_MODEL=qwen2.5-coder:latest` in the server environment before starting the app. Set it to `off` and restart to disable this assistant. The app never downloads a model. No API key is required.

Open **Ask Qwen**. Select page text before opening to prefill the optional excerpt, or paste it yourself. Remove private details and enter a question. Try “I ordered 10, received 8 and was billed for 10. What should I check?” Choose **Ask locally**. Each request is independent. Close the dialog to clear it.

## Explain a reconciliation check

In **Checks & feeds**, open a check and choose **Explain R07 with Qwen** (the code changes with the check). Review the editable coverage, finding count and evidence note. The dialog does not copy individual findings or the underlying transactions. Nothing goes to Ollama until you choose **Ask locally**.

- **Operations rule** gives the trigger and limits for R01–R18 and OPS01–OPS05. Operations supplies this text directly. For example, R07 flags units billed above the lower of units ordered and received. A price difference must exceed both 1% and $5 per unit. Partial billing can be valid.
- **Qwen** explains the potential consequence of overlooking a finding. A hypothetical risk does not mean the event happened. For a different question, keep one check code in the question to include its rule in the model guidance.
- **Coverage** describes the records evaluated. Zero findings with partial or unavailable evidence cannot establish a clean result. Read the note even on checked rules. For example, no cancelled returns means there were no cancellation examples to review.

## Repeat the local model check

With Chrome, Playwright and Ollama installed, use a synthetic Northline source review with all 23 checks evaluated and zero findings. Run from the Operations checkout in PowerShell.

```powershell
$env:CENTRAL_BACKUP_ON_START='0'
node scripts/qwen-northline.mjs 'C:\path\to\Northline\review.json'
```

This opt-in test submits 23 summaries through an isolated loopback app. It verifies the fields, rule codes and displayed responses, and prints the answers for human review. Compare each risk with the check and reject invented events, reversed conditions or claims that Operations blocks actions. Repeat with the other installed model by setting `SUITE_QWEN_MODEL` in the test shell. Normal tests use a simulated Ollama response.

## Privacy and troubleshooting

The assistant sends only the question (800 characters), optional excerpt (2,400 characters) and fixed guidance to the app server and its local Ollama service at 127.0.0.1:11434. On shared installations this is the server computer. Use trusted servers and HTTPS for remote access. Never paste credentials. No automatic database access, actions, chat history, remote inference fallback or record updates. Check answers against source documents. Existing local AI features with separate settings are independent.

If no answer appears, check the installed model, server memory and Ollama service. The first request can take several minutes. To verify offline behavior, stop Ollama on a test machine and confirm that normal app features remain available.
