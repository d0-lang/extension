/**
 * Whether `event` is the user's own input. A page can make up any event, like an Alt press over the word it wants
 * looked up, which would send that word to the user's servers without them doing anything.
 */
export const isFromUser = (event: Event): boolean => event.isTrusted
