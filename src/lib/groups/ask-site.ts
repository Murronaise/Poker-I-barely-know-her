// Asking our own server for something, for the group whose page this is.

import { codeIn, inGroup } from "./address";

export const siteAddress = (path: string): string => inGroup(typeof window === "undefined" ? null : codeIn(window.location?.pathname ?? "/"), path);

export const askSite = (path: string, init?: RequestInit): Promise<Response> => fetch(siteAddress(path), init);
