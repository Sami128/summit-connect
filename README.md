# Summit Connect

**Retail Communication & Acknowledgment Platform**

Summit Connect connects managers and associates through targeted announcements, read receipts, critical-update acknowledgments, response reports, and announcement-grounded AI assistance. It was built using Claude Code for the MangoApps Associate Product Manager, AI Builder take-home assignment.

[Live demo](https://summit-connect.sami-ahmady.workers.dev/) · [Portfolio](https://sami128.github.io/#summit-connect) · [Demo video](https://youtu.be/edODn5hYD7s)

The demo represents a fictional retail organization with five stores and 200 synthetic manager and associate profiles. Role/name selection is a demonstration convenience, not verification of a real employee's identity.

## Problem

Summit Retail Group runs five stores across Washington with about 200 employees, most of them on the sales floor and rarely on email. Managers share updates by text, printed notices and meetings, so important safety and policy updates get missed, and managers like Rachel can't tell who has seen them. Associates like Alex already get too many messages and don't want another app asking them to confirm everything. Solving this means getting the right update to the right people, making critical ones stand out, and giving managers proof of who has read them.

## Approach

I treated this as a prioritization problem: show one complete loop working end to end. A manager sends a targeted update, the right associates see it on their phones, critical updates get confirmed, and the manager sees who is still pending. Only critical updates can ask for confirmation, which gives Rachel her proof without adding noise for Alex. I built a responsive web app with Next.js, React and TypeScript, using Claude Code as my AI coding partner, because it works on any phone with no install and runs locally with no setup. I ruled out a group chat (more noise), email or SMS blasts (no read tracking) and a native app (too slow for a first version). For Michael's "eventually" request, an AI assistant answers questions from the announcement's own text, and feedback to managers is left for later.

## Architecture

Summit Connect is a web app with three layers. The front end is a React interface with separate manager and associate workspaces, and it refreshes every four seconds so both sides stay in sync. The back end is a set of Next.js API routes that handle sign-in, sending updates, and saving read and confirmation receipts. It enforces the rules on the server: associates only get updates addressed to them, and only critical updates can ask for confirmation. Data lives in a storage layer that runs on a local file for development and a shared Cloudflare D1 database for the live demo, seeded with 200 synthetic employees across five stores. The AI assistant retrieves the relevant announcement and topic text and sends it to OpenAI, falling back to a source-based answer if the AI is unavailable.

<p align="center"><img src="docs/architecture.svg" alt="Architecture: managers and associates use a React front end, which calls Next.js API routes, which use data storage and an AI assistant" width="560"></p>

## Results

The result is a working application, not a mockup. Anyone can open the live demo and run the full loop as a manager or an associate.

| Evidence | What it shows |
| --- | --- |
| Working application | [Live demo](https://summit-connect.sami-ahmady.workers.dev) open to anyone with no login, and full source on [GitHub](https://github.com/Sami128/summit-connect) |
| Complete workflow | A manager sends a targeted update, associates read and confirm it, and the manager sees named read, confirmed and pending lists with timestamps |
| Phone experience | The same link opens as an app-style layout on a phone: its own welcome screen, bottom navigation and a floating action button |
| Automated tests | 121 tests pass on the original app and 15 on the hosted edition, covering audience rules, confirmations, saving data and AI failure handling |
| Reliability | Tests confirm that simultaneous saves don't lose data, repeated confirmations keep their original timestamps, and the assistant still answers when the AI provider is down |
| Speed | The live demo responded in about 0.3 seconds in three quick checks, and manager and associate views sync within four seconds |

**On a phone:** welcome, an associate's updates, confirming a critical update, and the manager's home.

<p align="center">
  <img src="docs/04-phone-welcome.png" alt="Phone welcome screen with role choice" width="185">
  <img src="docs/06-phone-associate-updates.png" alt="Associate's updates on a phone with bottom navigation" width="185">
  <img src="docs/07-phone-confirm-update.png" alt="Critical update open on a phone with the confirm button" width="185">
  <img src="docs/08-phone-manager-home.png" alt="Manager home on a phone" width="185">
</p>

**On a desktop:** the manager's overview, and one announcement's response tracking.

![Manager overview with read and confirmation rates](docs/02-desktop-manager-overview.png)

![Response tracking: who has read, confirmed or is still pending](docs/03-desktop-response-tracking.png)

The data is synthetic and the prototype has had no real users, so there are no adoption numbers, and the AI assistant's answer accuracy has not been formally measured. The live demo currently runs without an AI provider key, so its assistant gives labeled source-based answers.

## Learning

- **A phone needs its own design, not a smaller desktop.** My first version was responsive: the desktop layout shrank to fit and the menu hid behind a button. That isn't how people use phones, and most associates will only ever open this on one. I rebuilt the phone view to work like an app, with its own welcome screen, navigation at the bottom and the main action as a floating button. The desktop layout stays the same.
- **Decide where it will run before deciding how it stores data.** The first version saved data to a file. That worked on my computer but not on the hosting platform, so I had to add a shared database for the live demo. I now maintain two editions of the app, and every change has to be made twice.
- **A read receipt is not understanding.** The app proves that someone opened and confirmed an update. It can't prove they understood it, and I state that limit instead of overclaiming.
- **What I would do next.** Add the one request I left out, feedback from associates to managers. Replace the name picker with real sign-in. Test with real store teams, and measure how accurate the AI assistant's answers are.

## What's included

| Folder | Edition | Main technology |
| --- | --- | --- |
| [summit-retail](summit-retail/) | Original application; easiest local starting point | Next.js, React, TypeScript, Tailwind CSS; local storage or optional Supabase |
| [summit-retail-site](summit-retail-site/) | Source of the hosted edition | Vinext, React, Cloudflare Workers, D1 |

Both editions include the application UI, server/API routes, AI integration, synthetic seed data, database schemas, tests, configuration templates, and their own setup documentation. Existing third-party license notices are preserved.

## Run the original app locally

Use Node.js 22 or newer (the original project's `.nvmrc` selects Node.js 24).

```sh
git clone https://github.com/Sami128/summit-connect.git
cd summit-connect/summit-retail
npm ci
npm run dev
```

Open `http://localhost:3000`. No API key, email, or password is required for local demonstration. The app creates its synthetic data locally on first use.

To enable generated AI answers, copy `.env.example` to `.env.local` and configure **your own** provider key. OpenAI uses the Responses API with retrieval-augmented generation (RAG), bounded conversation history, and structured output. Without a configured provider, the app returns labeled source-based answers.

For the Cloudflare/D1 edition, follow [its local Worker setup](summit-retail-site/README.md#run-a-local-worker-preview). Its hosting configuration preserves the `DB` binding but omits the original deployment's project ID. Publishing through Sites requires a project belonging to your own account; standalone local preview does not require that project ID.

## Credentials and local files

This repository intentionally excludes actual API keys, `.env.local`, `.dev.vars`, session-signing secrets, local runtime databases, Git history from the working deployment, installed dependencies, and build artifacts. The screenshots in `docs/` were captured from the running app with its synthetic data. Only blank environment templates are included. API integration source remains so reviewers can inspect and run the application with their own configuration.

Native push notifications, email delivery, offline synchronization, and HR system integration are outside the current implementation.
