# Ask AI

Ask a question about an order, or about all open orders, and get an answer from a model on your own computer.

- **One order:** open it and choose **Ask AI about this order**. Choose **Draft a customer update** or **What is holding this up?**, or type your own question. Then choose **Ask**.
- **All open orders:** choose **Ask AI** at the top of Orders or Insights, for example to see which orders are late.

For one order, prices, the delivery address and internal notes are left out. For the list, finished and cancelled orders are left out. To use an answer, choose **Copy answer**.

## Set it up

The assistant uses [Ollama](https://ollama.com) on the computer that runs Sales. It uses the first of these models that it finds there:

1. `qwen4:latest`, a download of about 37 GB
2. `gpt-oss:20b`, which is smaller and needs about 16 GB of memory
3. `qwen2.5-coder:latest`

Sales never downloads a model. To choose one yourself, set `SUITE_QWEN_MODEL` to its name for the account that runs the app, then restart the app. Set it to `off` to turn the assistant off. The other apps with Ask Qwen use the same setting, and they don't support `gpt-oss:20b` yet.

The window says whether the model is ready. The first answer after a start can take a few minutes, because the model has to load. It answers one question at a time.

## What it can see and do

- It reads only the text under **What it will read**, your question and a few fixed rules. You can change that text before you ask.
- That text goes to the computer that runs the app, and to Ollama on that same computer. A model that runs in the cloud is refused.
- The app works out the dates, the numbers and what is late. The model only puts them into words.
- It can't save, send, approve or change anything. The app keeps no copy of the question or the answer.
- It can be wrong. Check an answer against the records before you use it.

These checks use a stand-in for the model. How well a real model answers, and how fast, depends on your computer. Try it on a few records you know first.
