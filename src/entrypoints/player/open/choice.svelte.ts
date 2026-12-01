/** The subtitle files opened in the player, which of them shows, and what the viewer set for each. */
import { SvelteMap } from "svelte/reactivity"
import { languageInName } from "./language"
import { loadSubtitles, problemOf, type FileTrack } from "./subtitles"

/** Tells a file opened again from another of the same name, like the `English.srt` of two films. */
const keyOf = ({ name, size, lastModified }: File): string => `${name}:${size}:${lastModified}`

/** What is set for a file lasts until the page closes. */
export class SubtitleChoice {
  files = $state.raw<ReadonlyArray<File>>([])
  /** Raw, since the controller searches its cues every frame. */
  track = $state.raw<FileTrack | undefined>()
  off = $state(false)
  /** A file in another language, shown as a hint at the other edge of the player while the track shows. */
  translation = $state.raw<FileTrack | undefined>()
  #shifts = new SvelteMap<string, number>()
  /** How much later each file shows than its file says while it is the translation, on top of the track's shift. */
  #translationShifts = new SvelteMap<string, number>()
  #languages = new SvelteMap<string, string>()
  /** The language each file was found to be in when read. */
  #found = new SvelteMap<string, string>()
  /** The file being read to be the track, if any. */
  #wanted: File | undefined
  /** Counts the reads, so one that ends after a newer one started is dropped. */
  #reads = 0
  /** Whether the read under way turns the subtitles on, as its file was picked. */
  #turningOn = false
  /** The language that was set for the track's file when it was read. */
  #readAs: string | undefined
  /** The file being read to be the translation, if any. */
  #wantedTranslation: File | undefined
  /** Counts the translation's reads, like `#reads` the track's. */
  #translationReads = 0
  /** The language that was set for the translation's file when it was read. */
  #translationReadAs: string | undefined

  /** `report` is told what to say when a file could not be used, and nothing once one could. */
  constructor(
    private report: (problem: string | undefined) => void,
    private load = loadSubtitles,
  ) {}

  /** How much later the subtitles show than their file says. */
  get shiftMs(): number {
    return this.track === undefined ? 0 : (this.#shifts.get(keyOf(this.track.file)) ?? 0)
  }

  set shiftMs(ms: number) {
    if (this.track !== undefined) {
      this.#shifts.set(keyOf(this.track.file), ms)
    }
  }

  /** How much later the translation shows than its file says, against the subtitles. */
  get translationShiftMs(): number {
    return this.translation === undefined
      ? 0
      : (this.#translationShifts.get(keyOf(this.translation.file)) ?? 0)
  }

  set translationShiftMs(ms: number) {
    if (this.translation !== undefined) {
      this.#translationShifts.set(keyOf(this.translation.file), ms)
    }
  }

  /** The translation as it shows, with its shift. */
  readonly shownTranslation = $derived.by((): FileTrack | undefined => {
    const { translation, translationShiftMs: ms } = this
    return translation === undefined || ms === 0
      ? translation
      : {
          ...translation,
          cues: translation.cues.map((cue) => ({ ...cue, startMs: cue.startMs + ms, endMs: cue.endMs + ms })),
        }
  })

  /** Adds `files` to the list, or starts the list over with them. One replaces another of its name. */
  add(files: ReadonlyArray<File>, startOver: boolean) {
    if (startOver) {
      this.#dropTranslation()
    }
    const kept = startOver ? [] : this.files
    const named = (name: string) => files.find((file) => file.name === name)
    // A file replaced is no longer in the list to show as the translation.
    for (const file of kept.filter(({ name }) => named(name) !== undefined)) {
      if (this.#dropTranslationOf(file)) {
        void this.#catchUpTranslation()
      }
    }
    this.files = [
      ...kept.map((file) => named(file.name) ?? file),
      ...files.filter((file) => !kept.some(({ name }) => name === file.name)),
    ]
    // So the list names each file's language before it is shown.
    for (const file of files) {
      void this.#find(file)
    }
  }

  /** Shows `file`'s subtitles. */
  async pick(file: File) {
    this.#turningOn = true
    await this.#read(file)
  }

  /** Shows `file` as the translation, or none. */
  async pickTranslation(file: File | undefined) {
    if (file === undefined) {
      this.#dropTranslation()
      return
    }
    await this.#readTranslation(file)
  }

  /**
   * Makes `file` the translation, unless it could not be read, something else was wanted meanwhile, or it became the
   * track. `keepProblem` leaves what was last reported, about another file, to stay.
   */
  async #readTranslation(file: File, keepProblem = false) {
    const read = ++this.#translationReads
    this.#wantedTranslation = file
    const chosen = this.chosenLanguage(file)
    const loaded = await this.load(file, chosen)
    if (read !== this.#translationReads) {
      return
    }
    this.#wantedTranslation = undefined
    // A file is not its own translation.
    if (this.track?.file === file) {
      await this.#catchUpTranslation()
      return
    }
    if (loaded.isErr()) {
      this.report(problemOf(file.name, loaded.error))
      // Not the translation's own file, whose failure would only repeat.
      if (this.translation?.file !== file) {
        await this.#catchUpTranslation()
      }
      return
    }
    if (!keepProblem) {
      this.report(undefined)
    }
    this.translation = loaded.value
    this.#translationReadAs = chosen
  }

  /** Adds `files` to the list and shows the first as the translation, leaving the track as it is. */
  async addTranslation(files: ReadonlyArray<File>) {
    const [first] = files
    if (first !== undefined) {
      this.add([first], false)
      await this.pickTranslation(this.files.find(({ name }) => name === first.name))
    }
  }

  turnOff() {
    this.#drop()
    this.off = true
  }

  /** Takes `file` off the list. Nothing else takes its place if it was showing. */
  remove(file: File) {
    this.files = this.files.filter((other) => other !== file)
    if (this.#dropTranslationOf(file)) {
      void this.#catchUpTranslation()
    }
    const waitedOn = this.#wanted === file
    if (waitedOn) {
      this.#drop()
    }
    if (this.track?.file === file) {
      this.track = undefined
      this.off = true
    }
    if (this.files.length === 0) {
      this.off = false
    }
    if (waitedOn) {
      void this.#catchUp()
    }
  }

  /** The language the viewer set for `file`, if any. */
  chosenLanguage(file: File): string | undefined {
    return this.#languages.get(keyOf(file))
  }

  /** The language of `file`: the one set for it, or else the one it was found to be in. */
  languageOf(file: File): string | undefined {
    return this.chosenLanguage(file) ?? this.#found.get(keyOf(file)) ?? languageInName(file.name)
  }

  /** Sets the language of `file`, or leaves it to be told from the file when unset. */
  async setLanguage(file: File, lang: string | undefined) {
    if (lang === undefined) {
      this.#languages.delete(keyOf(file))
    } else {
      this.#languages.set(keyOf(file), lang)
    }
    // Read again, as the language also says which encoding an older file is in. A file on its way to being the
    // track counts over the one it replaces.
    if ((this.#wantedTranslation ?? this.translation?.file) === file) {
      void this.pickTranslation(file)
    }
    if ((this.#wanted ?? this.track?.file) === file) {
      await this.#read(file)
    }
  }

  /** Reads `file` for its language alone. One that cannot be read is only reported once it is picked. */
  async #find(file: File) {
    if (this.#found.has(keyOf(file)) || languageInName(file.name) !== undefined) {
      return
    }
    const loaded = await this.load(file)
    if (loaded.isOk()) {
      this.#found.set(keyOf(file), loaded.value.lang)
    }
  }

  /** Shows no translation, and leaves its read under way, if any, without effect. */
  #dropTranslation() {
    this.#translationReads++
    this.#wantedTranslation = undefined
    this.translation = undefined
  }

  /**
   * Drops `file` as the translation showing, and as the one on its way, leaving the other be. Whether a read was left
   * without effect.
   */
  #dropTranslationOf(file: File): boolean {
    if (this.translation?.file === file) {
      this.translation = undefined
    }
    if (this.#wantedTranslation !== file) {
      return false
    }
    this.#translationReads++
    this.#wantedTranslation = undefined
    return true
  }

  /**
   * Reads the translation's file again if its language changed while another file was on the way to replacing it,
   * keeping what was reported.
   */
  async #catchUpTranslation() {
    const kept = this.translation
    if (kept !== undefined && this.chosenLanguage(kept.file) !== this.#translationReadAs) {
      await this.#readTranslation(kept.file, true)
    }
  }

  /** Leaves the read under way, if any, without effect. */
  #drop() {
    this.#reads++
    this.#wanted = undefined
    this.#turningOn = false
  }

  /** Reads the track's file again if its language changed while another file was on the way to replacing it. */
  async #catchUp() {
    const { track } = this
    if (track !== undefined && this.chosenLanguage(track.file) !== this.#readAs) {
      await this.#read(track.file, true)
    }
  }

  /**
   * Makes `file` the track, unless it could not be read or something else was wanted meanwhile. `keepProblem` leaves
   * what was last reported, about another file, to stay.
   */
  async #read(file: File, keepProblem = false) {
    const read = ++this.#reads
    this.#wanted = file
    const chosen = this.chosenLanguage(file)
    const loaded = await this.load(file, chosen)
    if (read !== this.#reads) {
      return
    }
    const turnOn = this.#turningOn
    this.#drop()
    if (loaded.isErr()) {
      this.report(problemOf(file.name, loaded.error))
      // Not the track's own file, whose failure would only repeat.
      if (this.track?.file !== file) {
        await this.#catchUp()
      }
      return
    }
    if (!keepProblem) {
      this.report(undefined)
    }
    this.track = loaded.value
    this.#readAs = chosen
    // A file is not its own translation.
    if (this.#dropTranslationOf(file)) {
      void this.#catchUpTranslation()
    }
    if (turnOn) {
      this.off = false
    }
  }
}
