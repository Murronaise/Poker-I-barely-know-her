// Asking our own server for something, for the group whose page this is.

import { inGroup } from "./address";
import { codeHere } from "./here";

export const siteAddress = (path: string): string => inGroup(codeHere(), path);

export const askSite = (path: string, init?: RequestInit): Promise<Response> => fetch(siteAddress(path), init);
