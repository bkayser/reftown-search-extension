// Decides which page a request runs on, whichever page it was typed on.
//
// ask(page, settled) resolves to the model's answer for that page. Unless settled, the answer
// names the page the request belongs on. If that is the other one, the request is read again
// with that page's fields, settled, so it can't be sent back.
export async function route(ask, from) {
  const first = await ask(from, false);
  const page = first.page ?? from;
  return { page, answer: page === from ? first : await ask(page, true) };
}
