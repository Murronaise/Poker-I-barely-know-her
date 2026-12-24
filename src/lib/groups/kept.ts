// What's kept on the phone, one group apart from the next. Toby's group keeps
// the names things have always had, so nothing already saved is lost.

import { codeHere } from "./here";

export const keyHere = (key: string): string => {
  const code = codeHere();
  return code === null ? key : `${key}@${code}`;
};

/** The same, for a script written into the page: the end to put on a name. */
export const KEY_END = '((/^\\/g\\/([A-Za-z0-9_-]{8,64})(?:\\/|$)/.exec(location.pathname)||["",""])[1].replace(/^(?=.)/,"@"))';
