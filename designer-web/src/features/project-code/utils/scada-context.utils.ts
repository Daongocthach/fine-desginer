/**
 * Type definitions of the `ctx` object scripts receive (plan section 3.3),
 * loaded into Monaco so `ctx.` completes and `checkJs` flags basic type errors.
 */
export const SCADA_CONTEXT_DTS = `
/** Context of one run of a script function. A new object is passed to every run. */
declare interface ScadaContext {
  /** Event that started the run: CLICK, LOAD, VALUE_CHANGE, INPUT_CHANGE, TIMER, SCREEN_OPEN... */
  event: {
    type: string;
    /** id of the clicked/changed element of the widget HTML. */
    targetId?: string;
    /** New value (INPUT_CHANGE: the input value; VALUE_CHANGE / TAG_CHANGE: the tag value). */
    value?: unknown;
    /** INPUT_CHANGE of a checkbox. */
    checked?: boolean;
    /** Tag that changed (VALUE_CHANGE with watched tags, TAG_CHANGE). */
    tagId?: string;
  };
  /** Arguments of the RUN_SCRIPT action. */
  args: Record<string, unknown>;
  /** Bound values of the widget that runs the action. */
  values: Record<string, unknown>;
  /** Widget that runs the action (absent for screen and project events). */
  widget?: { id: string; name: string };
  /** Screen the script runs on. */
  screen: { id: string; name: string };
  /** Current value of a tag listed in "Tags the script reads/writes" of the action. */
  readTag(tagId: string): unknown;
  /**
   * Writes a tag listed in "Tags the script writes" of the action, through the server
   * (role, release and limits are checked). Rejects with the server error (e.g. 403).
   * @example await ctx.writeTag('<tag-id>', true)
   */
  writeTag(tagId: string, value: unknown): Promise<void>;
  /** Reads an internal variable of the project by name. */
  getVar(name: string): Promise<unknown>;
  /**
   * Writes an internal variable of the project (NUMBER, STRING, BOOLEAN or JSON); null clears it.
   * @example await ctx.setVar('weather', await (await fetch(url)).json())
   */
  setVar(name: string, value: unknown): Promise<void>;
  /** Opens another screen of the project. */
  navigate(screenId: string): void;
  /** Opens a popup (popup widget id or popup screen id). */
  openPopup(popupId: string): void;
  /** Closes the popup on top. */
  closePopup(): void;
  /** Replaces the text the widget shows. */
  setText(text: string): void;
  /** Writes to the console of the code editor test run and of Preview. */
  log(...args: unknown[]): void;
}
`
