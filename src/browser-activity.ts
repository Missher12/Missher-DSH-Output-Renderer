/** Browser receipts are emitted by the browser script, then paired with a host image result. */
export const BROWSER_RECEIPT_PREFIX = 'DSH_BROWSER '

export const browserGuidance = [
  'When already using the Ego Browser skill, run each browser step with a foreground Bash call beginning with ego-browser nodejs. Set its description to a short, user-facing action in the user’s language.',
  'Once the first useful page is ready, publish a preview before continuing a long browser batch. Take a screenshot of the active task page and print its returned path using console.log("DSH_BROWSER " + JSON.stringify({ preview: await page.screenshot() })). Then call read_image on that exact path. Refresh the preview when the page changes meaningfully.',
  'Use the normal browser finish step in a separate call. After finish succeeds, print console.log("DSH_BROWSER " + JSON.stringify({ finished: true, summary: "REPLACE WITH WHAT YOU VERIFIED OR ACCOMPLISHED" })). Write the summary in the user’s language.',
].join('\n')
