# Ask Qwen

An optional helper that answers questions about the text you give it. The AI runs on your own PC, and nothing you ask goes to anyone else. It can't open your records, and it can't change them.

![The Ask Qwen box over the Checks page. The excerpt says that AV-0004 and GR-6003 disagree, 22 arrived and 24 posted. The question is: What could explain this difference, and what do I check first?](images/screen-ask-qwen.png)

You don't need it for anything else in the app. Until someone sets it up, the button only says that there's no local answer.

- [Set it up](#set-it-up)
- [Ask something](#ask-something)
- [What it sees](#what-it-sees)
- [What it can't do](#what-it-cant-do)
- [What the messages mean](#what-the-messages-mean)
- [Turn it off, or remove it](#turn-it-off-or-remove-it)

## Set it up

You do this once, on the PC that runs the apps. The AI comes in two parts: [Ollama](https://ollama.com/download), a free program that runs it, and a model, which is the AI itself. The app downloads neither of them for you.

**1. Choose a model.** The app works with these two.

| Name&nbsp;of&nbsp;the&nbsp;model | Download | Good to know |
| --- | --- | --- |
| `qwen2.5-coder` | 4.7 GB | Fits many office PCs. It was made for programming, so read its answers with extra care |
| `qwen4` | 37 GB | The newer one, and what the app looks for first. It's too large for an ordinary office PC |

Those were the sizes on December 24, 2026. As a rule of thumb, the PC needs more free memory than the size of the download.

**2. Install Ollama.** It needs Windows 10 version 22H2 or later, and no administrator.

**3. Fetch the model.** Open PowerShell and run one of these lines:

```powershell
ollama pull qwen2.5-coder
```

```powershell
ollama pull qwen4
```

**4. Tell the app, if you took the smaller one.** Press **Start**, type **environment**, open **Edit environment variables for your account**, and add `SUITE_QWEN_MODEL` with the value `qwen2.5-coder:latest`. Close the app and start it again.

**5. Try it.** Choose **Ask Qwen**, then **Use example**, then **Ask locally**. The first answer can take a few minutes, because the model has to be loaded.

The same button is in Purchasing Manager, the Production Demand Desk, Accounting, Sales, Operations, Workflow and Central Storage Backup. They all use this one model and this one setting.

## Ask something

1. Select some text on the page, if your question is about it.
2. Choose **Ask Qwen**, at the bottom right. What you selected is already under **Excerpt**.
3. Type your question and choose **Ask locally**. **Ctrl+Enter** does the same.
4. Compare the answer with the records before you act on it.

| Select | Ask |
| --- | --- |
| A line on the [Checks](checks.md) page | What could explain this difference, and what do I check first? |
| An arrival with damaged units | Write two polite sentences to the vendor about the damage. |
| Nothing | Of 24 expected units, 20 arrived and 2 were damaged. Summarize the counts. |

Each question stands alone, so put everything it needs into the box. **✕** closes the box and clears it, answer included. Copy an answer first if you want to keep it.

## What it sees

- **Only the two boxes.** It gets the excerpt, the question and a short fixed instruction. It doesn't see the page behind the box, your database or the shared folder.
- **On this PC.** The app hands your question to Ollama on the same computer. If you ask from a phone, the question goes to your PC over your own [secure address](suite.md#phones-and-other-computers), and is answered there.
- **No cloud models.** Ollama can also run models on other computers. The app refuses those.
- **No memory.** The app keeps neither the question nor the answer.

Even so, leave out passwords, and any customer details that the question doesn't need. Ollama is a separate program with its own terms, and it uses the internet to fetch models and its own updates.

## What it can't do

> [!WARNING]
> **It can be wrong, and sound sure of it.** Never use its answer as a count, an address or a reason to pay someone. The records decide.

- It can't look anything up. If a fact isn't in the box, it doesn't know it.
- It can't save, post, ship, cancel or send anything.
- It takes up to 800 characters for the question and 2,400 for the excerpt.
- It answers one question at a time, for everyone together, and gives up after three minutes.
- It isn't on the Help page.

## What the messages mean

| It says | Do this |
| --- | --- |
| **No local answer. Check Ollama and … on the app server, then retry** | Open Ollama from the Start menu. Then run `ollama list` in PowerShell. The model has to be in that list, under the name in the message. If it's there, the PC may need more memory for it, or a shorter question |
| **Local Qwen is disabled or the model is unsupported** | `SUITE_QWEN_MODEL` is `off`, or it names a model that isn't in the table above |
| **Only a locally installed Qwen model is allowed** | The model under that name runs on other computers. Fetch it again with `ollama pull` |
| **Qwen is answering another question. Try again shortly** | Someone else is asking. Wait a moment |
| **Sign in to use Qwen** | Sign in to the app first |
| **Could not reach the app server. Try again** | The app was closed, or it's restarting |
| **Selection shortened to 2,400 characters** | It took the first part of what you selected. Select less if the end matters |
| **Answer shortened** | The answer reached its limit. Ask for less at once |

## Turn it off, or remove it

**Turn it off.** Set `SUITE_QWEN_MODEL` to `off`, then close each app and start it again. The button stays, but nothing is sent to Ollama.

**Remove it.** Take Ollama off under **Settings → Apps** in Windows. Then look for a folder called `.ollama` in your user folder, and delete it if it's still there. That's where the models are, and they're large.

Nothing else in the apps changes.

---

For whoever runs the server: [QWEN.md](../QWEN.md) has the technical details. Next: [Security and privacy](security.md) · [Settings in Windows](settings.md#settings-in-windows) · [Checks](checks.md)
