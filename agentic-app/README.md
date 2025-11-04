# Handwriting Intake Agent

An autonomous web agent that reads handwritten documents, extracts structured rows, and appends them to an interactive intake table. Built with Next.js 16 (App Router), Tailwind CSS, and on-device OCR powered by Tesseract.js, the experience runs entirely in the browser and is ready to deploy on Vercel.

## Features

- Drag-and-drop uploader with live preview for handwritten scans and photos
- Client-side OCR using Tesseract.js with progress feedback
- Heuristic agent that infers column labels, groups related lines, and forms structured rows
- Persistent intake table with localStorage syncing, row removal, and CSV export
- Extraction history cards showing the raw transcription captured for recent uploads

## Prerequisites

- Node.js 18 or higher
- npm 9+ (bundled with Node.js) – or an alternative Node package manager

## Getting Started

1. Install dependencies:

   ```bash
   npm install
   ```

2. Run the development server:

   ```bash
   npm run dev
   ```

3. Visit [http://localhost:3000](http://localhost:3000) and drag in a handwritten image. Rows appear in the intake table once processing completes.

## Production Build

```bash
npm run build
npm run start
```

## Environment Variables

The core workflow runs fully in the browser without external APIs. If you want to augment the agent with server-side models, add your own API integrations inside `src/lib/handwriting-agent.ts`.

## Deployment

This project is configured for seamless deployment on Vercel. Run the following command from the project root:

```bash
vercel deploy --prod --yes --token $VERCEL_TOKEN --name agentic-ba13d18e
```

After deployment, verify the production URL:

```bash
curl https://agentic-ba13d18e.vercel.app
```

## Project Structure

```
agentic-app/
├── public/                    # Static assets
├── src/
│   ├── app/
│   │   ├── layout.tsx         # Root layout and metadata
│   │   └── page.tsx           # Main UI with uploader, table, and history
│   └── lib/
│       ├── handwriting-agent.ts  # OCR parsing and column inference logic
│       └── storage.ts            # Local storage helpers
└── package.json
```

## License

MIT © 2025
