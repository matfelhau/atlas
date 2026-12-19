// Season board to-do form: decide what a save reply may do (spec 69), same idea as src/dexForm.js.
// Each add gets an increasing save id. Only the reply to the LATEST add may clear the form, and only if
// the text field and the missable checkbox still hold what was sent. Anything typed or ticked after the
// save stays.
export function shouldClearTodoForm(latestSaveId, sentSaveId, current, sent) {
  return latestSaveId === sentSaveId
    && current.text === sent.text
    && !!current.missable === !!sent.missable;
}
