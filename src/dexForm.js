// Collections edit form: decide what a save reply may do (idea 70).
// A reply may only close the form it was sent from. If the user has since opened another
// category's form, that form (and its draft) must stay open.
export function shouldCloseForm(openId, sentId) {
  return sentId !== null && sentId !== undefined && openId === sentId;
}
