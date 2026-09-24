# HTML and script links

1. Open Designer → Code. Create an HTML or SCRIPT asset and save it.
2. Drag an HTML widget onto the canvas (or select an existing widget).
3. In Properties → HTML & Script, select HTML and/or a script, exported function,
   and event. “Mở code liên kết” opens the same asset in Code management.
4. Wait for the design autosave, then open Preview. Designer renders HTML but
   does not execute linked user scripts.

An HTML link replaces the widget's usual visual content. A script without HTML
adds behavior to its normal renderer. Scripts are JavaScript ES modules:

```js
export function main(ctx) {
  ctx.setText(`Temperature: ${ctx.values.value ?? '—'}`)
}
```

Events: `onLoad` once per frame initialization, `onClick`, `onChange` when bound
values or an HTML input change. `ctx.event` contains the event type and, for input
changes, its value. `ctx.values` is the widget's resolved binding properties.
`ctx.setText(text)` replaces HTML contents or updates text/label/value in a normal
renderer (depending on what that renderer displays). `ctx.navigate(screenId)`
opens another preview; existing screen API authorization still applies.
Named `export function` declarations are suggested by the function picker;
other named exported functions can be entered explicitly.

HTML can contain CSS in a style element and `data-value="value"` elements to
show resolved bindings. Raw script tags and inline event handlers in HTML do not
execute. The selected script runs in an opaque-origin iframe with restricted CSP;
no external imports, direct API requests, tag writes, or parent DOM access are exposed.
A script can manipulate its own iframe DOM. This is not a CPU execution quota;
a nonterminating script can still consume browser resources.

Code IDs survive renaming. Save reports affected saved widgets, requires confirmation
when there are usages, and rejects stale revisions. Delete is blocked for saved
references. Unsaved references may become invalid; design-save validation reports
the error and the widget displays a missing-link message. Reopen the editor to reload
a conflicting revision. Preview reads current saved code; reload an already-open
preview after changing code. Code assets are project resources and aren't embedded
in exported screen JSON; move/copy them separately and relink for another project.

Database prerequisite: deploy Prisma migration `20260924000000_project_code_assets`
after checking the target database. API routes are `/api/projects/:projectId/code`:
GET requires VIEW; POST, PATCH `/:id`, DELETE `/:id` require EDIT. PATCH includes
`revision`; kind is immutable. No database seed is needed.

Browser reference: [iframe sandbox behavior](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe#sandbox).
