/** The shape of every signed code Questify prints or sends: 50 letters, digits, dashes and underlines. */
export const isCodeShape = (token: string): boolean => /^[A-Za-z0-9_-]{50}$/.test(token);
