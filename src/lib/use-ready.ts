"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

/**
 * Whether this page's code is running yet. On a slow connection the page shows seconds before that,
 * and a form sent then is sent by the browser itself, with what was typed in the page's address.
 * Forms with a password keep their button off until this is true (and use method="post", so
 * nothing typed can land in the address either way).
 */
export const useReady = () => useSyncExternalStore(never, () => true, () => false);
