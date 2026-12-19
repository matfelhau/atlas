// Collections edit form: decide what a save reply may do (idea 70).
// Every opening of the form gets a new session token (a counter). A save reply may only close the
// session it was sent from: if the user cancelled and reopened, even the same category, the new form
// and its draft must stay open. Step clicks carry no token and never close anything.
export function shouldCloseForm(openSession, sentSession) {
  return sentSession !== null && sentSession !== undefined && openSession === sentSession;
}
