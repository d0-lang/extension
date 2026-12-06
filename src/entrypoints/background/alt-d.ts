/** Reminds a user whose browser keeps Alt + D to free it up, as only a setting of the browser's own does that. */
import { needsAltDFix } from "$lib/alt-d"
import { getOnboarding } from "$lib/storage"

const NOTIFICATION_ID = "alt-d-fix"

/**
 * Shows the reminder until it is marked done, in Get started or in Hotkeys. Also while Get started is open, as a list
 * finished before this step came is still open until its Close. The notification opens Hotkeys, which has the guide.
 */
export const remindAltDFix = async (): Promise<void> => {
  const [needsFix, { zenAltD }] = await Promise.all([needsAltDFix(), getOnboarding()])
  if (!needsFix || zenAltD) {
    return
  }
  await browser.notifications.create(NOTIFICATION_ID, {
    type: "basic",
    iconUrl: browser.runtime.getURL("/icon/128.png"),
    title: "Zen keeps Alt + D for its address bar",
    message: "So D can't move between the parts of a word. Click to see the one Zen setting that fixes it.",
  })
}

export const isAltDNotification = (notificationId: string): boolean => notificationId === NOTIFICATION_ID
