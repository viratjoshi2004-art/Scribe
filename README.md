# Scribe

Scribe is a React book discovery app that helps readers search for books, save their favorites, and organize their reading journey.

## Features

- **Open Library search** - Search the Open Library catalog and browse up to 24 matching books with cover art, authors, and publication years.
- **Local reading lists** - Save books to Want to Read, Currently Reading, or Completed lists. Scribe stores books and reviews in `localStorage`, keeping them available between visits in the same browser.
- **Automated keyword filtering** - Block unsafe or spam-related words in saved book reviews with the built-in content filter.
- **GitHub Actions CI/CD** - Automatically lint and build the app for pushes and pull requests to `main` with GitHub Actions.

## Run locally

1. Install dependencies:

   ```bash
   npm install
   ```

2. Start the development server:

   ```bash
   npm run dev
   ```

3. Open the local URL printed by Vite in your browser.

## Available scripts

- `npm run dev` - Start the Vite development server.
- `npm run lint` - Run Oxlint.
- `npm run build` - Create a production build.
- `npm run preview` - Preview the production build locally.
