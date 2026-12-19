// Collections edit form: decide what a save reply may do (idea 70).
// Every opening of the form gets a new session token (a counter). A save reply may only close the
// session it was sent from: if the user cancelled and reopened, even the same category, the new form
// and its draft must stay open. Step clicks carry no token and never close anything.
// The reply also must not discard typing: the save records the draft it sent, and the reply only closes
// the form if the draft is still that value (save 96, type 98 before the reply: 98 stays).
export function draftKey(have, total) {
  return JSON.stringify([String(have ?? ''), String(total ?? '')]);
}
// Each save also gets an increasing save id; only the reply to the LATEST save may close the form, so
// an older reply (save 96, save 97, type 96 again, replies in reverse order) never closes it.
export function shouldCloseForm(openSession, sentSession, currentDraft, sentDraft, latestSaveId, sentSaveId) {
  return sentSession !== null && sentSession !== undefined && openSession === sentSession && currentDraft === sentDraft && latestSaveId === sentSaveId;
}
