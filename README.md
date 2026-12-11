# Paldeck Challenge

A fan-made quiz to name all 287 entries in the Palworld Palpedia, including 84 variants. Choose a 20 minute countdown, an untimed clock, or portrait practice. Timed and untimed runs offer three clue settings: Hidden keeps portraits hidden until a Pal is named, Silhouettes shows each Pal's shape, and Full pictures shows its portrait. Correct guesses reveal the full-color portrait, and you can change clues during a run. Correct names register as you type, while close misspellings show a correction button below the input. Base names that also begin a variant name register after a short pause, leaving time to finish the variant. Progress and the clue setting are saved locally in your browser.

Practice presents 12 Pal portraits at a time. Players type a name from memory, can request a first-letter and element hint, and see the correct answer after every attempt. Pals recalled without help are scheduled for review after 1, 3, 7, 14, then 30 days. Missed or hinted Pals stay due for another deck. A finished quiz also offers a button to practice its missing Pals first. Practice records and the current deck are stored in the browser.

## Run locally

```sh
npm start
```

Open <http://localhost:4173>. Run the checks with `npm test`.

## Data and credits

Pal names, numbers and elements follow [Mobalytics' Palpedia list](https://mobalytics.gg/gamebase/guides/palworld-all-pals), updated October 15, 2026. Portraits are stored in `images/pals/` because the source CDN blocks requests from other sites. The 73 frame-free replacements came from [AlbertoJALJ's extracted game icons](https://github.com/AlbertoJALJ/palworld/tree/claude/palworld-data-api-2jsthk/src/palworld_api/web/icons), matched by Palpedia number. Palworld and its artwork belong to Pocketpair. This is an unofficial fan project.

## Deployment

The GitHub Actions workflow publishes the static site to GitHub Pages when `main` is pushed. In the repository's **Settings → Pages**, set **Build and deployment → Source** to **GitHub Actions**. The expected site URL is `https://ddaniiiiell.github.io/PalworldQuiz/`.
