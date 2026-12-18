# Spectrum

[Open Spectrum](https://spectrum-screening.vercel.app/)

A noncommercial film discovery experiment. Compare short sections of official trailers at your own pace. After 5–12 choices the app locks four predictions on a separate set of films. Compare the results with the audience prediction, explore a personal ranking of 669 films and revisit a recommendation after watching.

## Run locally

Use Node 22.18+ or 24, then run `npm install` and `npm run dev`. Use `npm test` to check the recommendation and session logic. Build with `npm run build` and serve the dist directory over HTTPS. No database or API keys are required.

## Playback and privacy

The browser streams movie previews directly from Apple. No trailer files, posters or individual viewing histories are hosted in this repository. Open the Apple TV links to see the promoted films. Availability varies by network and country. If a training video fails, Spectrum tries a different pair without recording a preference. Test pairs remain locked. Skip an unavailable test and it is excluded from scoring.

Press A or B to choose immediately. The first excerpt runs from 7 to 15 seconds, followed by B. You can play the full trailer, switch, replay and reveal titles. Some material may be unsuitable for younger viewers.

Local storage holds the screening and viewing notes. You can erase them separately. Browser requests for artwork, movie previews and links go to the corresponding providers. Notes and scores stay on your device unless you share an export.

## Model and limitations

A pairwise logistic model updates on each choice. Film measurements, story keywords and audience preferences are blended. The question selector estimates how each possible answer could change top recommendations. The blind test uses eight distinct titles reserved from the training pool. Once finished, the ranking also uses test preferences. Four trials cannot establish general accuracy. Trailer preference may differ from enjoyment of the film.

## Credits and terms

The aggregate audience features in src/data/audience.json and src/data/discovery.json are transformations of MovieLens 32M. These data remain subject to the [GroupLens terms](public/MovieLens-README.txt), including research use, acknowledgement, redistribution under the same conditions and prior permission for commercial use. No endorsement is implied. F. Maxwell Harper and Joseph A. Konstan (2015), [The MovieLens Datasets: History and Context](https://doi.org/10.1145/2827872).

Apple provides the linked promotional previews and artwork. Rights remain with their respective owners. [Mona Sans licence](public/MonaSans-LICENSE.txt).
