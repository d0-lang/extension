import {
  isAcceptLegalMessage,
  isAudioRequestMessage,
  isInAnkiMessage,
  isLookupRequestMessage,
  isOpenReportMessage,
  isOpenServersMessage,
  isShownLookupMessage,
} from "$lib/messages"
import { clearLastLookup, closeOnboardingIfSetUp, getServers, isSeedKey, startOnboarding } from "$lib/storage"
import { isAltDNotification, remindAltDFix } from "./alt-d"
import { action, openSetup, openSetupIfUnbound, syncAction, syncBadge } from "./action"
import { inAnki } from "./anki"
import { fetchAudio } from "./audio"
import { acceptFromPopover } from "./legal"
import { checkServers, isDailyCheck, scheduleDailyCheck } from "./check"
import { answer, senderHost } from "./lookup"
import { createMenuItem, listenToMenu, showMenuItem } from "./menu"
import { isServerNotification, notify } from "./notifications"
import { openReportBeside } from "./report"
import { rememberShown } from "./shown"

const setUp = () => {
  void syncAction()
  void syncBadge()
  void createMenuItem()
}

const check = () => checkServers().match(notify, (error) => console.warn("Could not check servers", error))

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(({ reason }) => {
    setUp()
    if (reason === "install") {
      // Stored at once, so a later update knows this one started with Get started.
      void startOnboarding()
      void openSetup()
    }
    // An update restarts the client too, and a dev reload counts as one.
    if (reason === "update") {
      void check()
      void getServers()
        .then((servers) => closeOnboardingIfSetUp(Object.keys(servers).length > 0))
        .then(remindAltDFix)
    }
  })
  // A persistent Firefox background page does not keep its menu items across restarts.
  browser.runtime.onStartup.addListener(() => {
    setUp()
    void openSetupIfUnbound()
    void check()
    void remindAltDFix()
  })

  // Not every browser keeps alarms across a restart, and the background starts for other reasons too.
  void scheduleDailyCheck()
  browser.alarms.onAlarm.addListener((alarm) => {
    if (isDailyCheck(alarm)) {
      void check()
    }
  })

  browser.notifications.onClicked.addListener((notificationId) => {
    if (isServerNotification(notificationId)) {
      void browser.notifications.clear(notificationId)
      void openSetup()
    }
    if (isAltDNotification(notificationId)) {
      void browser.notifications.clear(notificationId)
      void openSetup("#hotkeys")
    }
  })

  browser.storage.onChanged.addListener((changes) => {
    if ("serverByLang" in changes) {
      void syncAction()
    }
    if (
      ["serverIssues", "ankiEnabled"].some((key) => key in changes) ||
      Object.keys(changes).some(isSeedKey)
    ) {
      void syncBadge()
    }
    if ("lookupEnabled" in changes) {
      showMenuItem(changes.lookupEnabled?.newValue === true)
    }
  })

  action.onClicked.addListener(() => {
    void openSetup()
  })

  listenToMenu()

  browser.tabs.onRemoved.addListener((tabId) => {
    void clearLastLookup(tabId)
  })

  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (isAudioRequestMessage(message)) {
      void fetchAudio(message.url).then(sendResponse)
      return true
    }
    if (isInAnkiMessage(message)) {
      void inAnki(message.lemmas).then(sendResponse)
      return true
    }
    if (isShownLookupMessage(message)) {
      rememberShown(message, sender.tab?.id).catch((error) =>
        console.warn("Could not keep the last lookup", error),
      )
      return
    }
    if (isAcceptLegalMessage(message)) {
      void acceptFromPopover(message).then(sendResponse)
      return true
    }
    if (isOpenServersMessage(message)) {
      openSetup("#servers", message.review).catch((error: unknown) =>
        console.warn("Could not open settings", error),
      )
      return
    }
    if (isOpenReportMessage(message)) {
      openReportBeside(sender.tab).catch((error) => console.warn("Could not open the report page", error))
      return
    }
    if (!isLookupRequestMessage(message)) {
      return
    }
    void answer(message, senderHost(sender), senderHost(sender.tab ?? {})).then(sendResponse)
    // Chrome only keeps the channel open for `sendResponse` when the listener returns true.
    return true
  })
})
