import type { CurrentUser } from "./types";
// Swap the role to "contributor" to see read-only behavior
export const currentUser: CurrentUser = { name: "Alice", role: "admin" };
