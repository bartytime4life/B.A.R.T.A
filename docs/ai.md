# AI features

Some apps have a small assistant that explains or words things. It runs on your own computer through [Ollama](https://ollama.com), and nothing answers until you install Ollama and a model.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/graphics/ai-boundary-dark.svg">
  <img alt="What the assistant can see. A person asks a question in an app. The app sends it with a short text to Ollama on the same computer. The answer is only text. Cloud models are refused and no record changes." src="images/graphics/ai-boundary-light.svg" width="100%">
</picture>

## Three buttons

| Button | Where | What it reads |
| --- | --- | --- |
| **Ask AI** | Sales, Product Support | Facts the app takes from the order or case. You see them under **What it will read** and can change them first |
| **Ask Qwen** | Accounting, Purchasing, Shipping, Demand Desk, Operations, Workflow, Maintenance, Central | Only your question and the text you paste |
| **Ask local model** | Maintenance | The machine's name, the symptoms, its last five readings and up to five finished jobs. Off unless `CMMS_MODEL` is set |

In Operations, a check also has a button that fills in its explanation for Ask Qwen. Payroll, Employee Portal, Compliance & Safety, Training and the launcher have no assistant.

**Ask B.A.R.T.A.** in Accounting's journal is different. It is a list of seven ready-made questions, such as "Which invoices are overdue?", and the app works out each answer from the open books. No model is involved. It isn't in the published Build 212 yet.

## What it can't do

- **It can't change, send, approve or post anything.** The answer is only text.
- **It can't use a cloud model.** The apps talk only to `127.0.0.1:11434` and refuse models that run elsewhere.
- **It doesn't do the arithmetic.** In Ask AI, the app works out dates and totals first, and the model puts them into words.
- **It keeps nothing.** The apps don't store the question or the answer.

## Limits in numbers

| | Ask AI | Ask Qwen |
| --- | --- | --- |
| Question | Up to 800 characters | Up to 800 characters |
| Text it reads | Up to 12,000 characters | Up to 2,400 characters |
| Models it looks for | `qwen4:latest`, then `gpt-oss:20b`, then `qwen2.5-coder:latest` | `qwen4:latest`, or `qwen2.5-coder:latest` |
| At the same time | One question | One question |

`qwen4:latest` is a download of about 37 GB. `gpt-oss:20b` is smaller and needs about 16 GB of memory. The apps never download a model themselves.

**Choose or switch off:** set `SUITE_QWEN_MODEL` to a model's name, or to `off`, for the Windows account that runs the apps. Then restart them.

## How far it has been tested

The limits above are tested with a stand-in for the model. Accounting's guide reports one made-up question answered by a real `qwen4`. **Nobody has measured how good the answers are,** in any app. Try it on records you know, and check every answer against the record.

**Next:** [use it, step by step](../wiki/Ask-the-Assistant.md).
