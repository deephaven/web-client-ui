# DH-19334 pop-out panels: UX options

Describes the user-facing behavior of pop-out panels and the options for each
decision. Pop-out lets a user move a dashboard panel into a separate browser
window, for example to put a blotter or chart on another monitor.

## 1. Technical options

Three implementation options influence what users experience.

### 1.1 Overview

| Option                       | Connection                                               | Technical overview                                                                                                                                                                                         |
| ---------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🟦 **Satellite Windows**     | Single                                                   | The main window runs the whole app and renders panels into popout windows through React portals.                                                                                                           |
| 🟩 **Shared Render Windows** | Per window                                               | Uses existing embed widget to open each panel by URL. dh.ui panels share server-side render via a render id. Other panels load independently and need a separate state-sync mechanism.                     |
| 🟧 **Synced App Windows**    | Per window (or single, with a `SharedWorker` connection) | Each popout is a full copy of the app. Windows keep shared state in sync through a leader window over `BroadcastChannel`, or a `SharedWorker` hub. A variant holds the one connection in a `SharedWorker`. |

```mermaid
---
title: Technical options at a glance
---
flowchart TB
  subgraph SW["🟦 Satellite Windows"]
    direction LR
    M1[Main window<br/>app + connection] -- renders into --> P1[Popout page]
  end
  subgraph SR["🟩 Shared Render Windows"]
    direction LR
    M2[Main window<br/>app + connection] --> R2[(dh.ui render<br/>on server)]
    P2[Popout embed page<br/>+ connection] --> R2
  end
  subgraph SA["🟧 Synced App Windows"]
    direction LR
    M3[Main window<br/>app + connection] <-- state sync --> H3{{Leader window or<br/>SharedWorker hub}}
    P3[Popout app<br/>+ connection] <-- state sync --> H3
  end
  SW ~~~ SR ~~~ SA
  classDef blue fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
  classDef green fill:#dcfce7,stroke:#16a34a,color:#14532d
  classDef orange fill:#ffedd5,stroke:#ea580c,color:#7c2d12
  class M1,P1 blue
  class M2,P2,R2 green
  class M3,P3,H3 orange
```

### 1.2 Differences users could notice

With enough effort, all three can behave the same in most respects. These are
the differences users could still notice, because they are inherent to the
option or costly to remove:

| Difference                                          | 🟦 **Satellite Windows**                      | 🟩 **Shared Render Windows**                                      | 🟧 **Synced App Windows**                                |
| --------------------------------------------------- | --------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------- |
| Popouts outlive the main window closing/reloading   | No; they close and reopen from saved state    | Yes                                                               | Yes                                                      |
| Time to open a popout                               | Near instant; the panel is already loaded     | Short: loads the embed page and fetches the object again          | Longest: loads the full app and fetches the object again |
| Cost per popout                                     | Small; no new connection                      | A new connection and page                                         | A new connection (unless shared) and a full app instance |
| Panels that can never pop out                       | Monaco panels until an upgrade                | Panels with no loadable object (console, notebook, file explorer) | Few; verify Monaco panels and console sessions           |
| Popouts when the main window is hidden or minimized | May update less smoothly (browser throttling) | Unaffected                                                        | Unaffected                                               |

## 2. Technical requirement for `allow_popout` flag in dh.ui

The PDF attached to the ticket (`Deephaven_UI_Enhancements_Requirements.pdf`)
states a technical requirement:

> Add `allow_popout=True` argument to `ui.panel(...)`.

This section looks at what that requirement implies.

### 2.1 Does the flag restrict the feature to dh.ui?

No. The flag is a parameter on `ui.panel`, so it can only control dh.ui
panels. It says nothing about tables, charts, and other panels, which have no
equivalent parameter. Pop-out can still apply to every panel, with the flag
controlling dh.ui panels only.

| Scope               | What users see                                            | Pros                                         | Cons                                                                                       |
| ------------------- | --------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------ |
| dh.ui only          | Only dh.ui panels show a pop-out action                   | Literal reading of the PDF; smallest surface | Inconsistent: a PQ table next to a dh.ui panel can't pop out; Enterprise blotters left out |
| All eligible panels | Every panel that can technically pop out shows the action | Consistent; covers PQ tables and charts      | Larger test surface; needs a clear story for ineligible panels (section 3)                 |

Impact by option:

|                                     | 🟦 **Satellite Windows** | 🟩 **Shared Render Windows**                                 | 🟧 **Synced App Windows**                      |
| ----------------------------------- | ------------------------ | ------------------------------------------------------------ | ---------------------------------------------- |
| Cost of supporting non-dh.ui panels | Same as dh.ui panels     | Extra: each object must be loadable by name or shared ticket | Same as dh.ui panels (the full app loads them) |
| dh.ui-only would save work?         | No                       | Yes                                                          | No                                             |

### 2.2 Is the flag worth having?

The alternative is to treat pop-out like moving a panel: users can drag,
split, and stack any panel without the author's permission, and they could
pop out any panel the same way. Panels that technically can't pop out are
already handled by the system (section 3), without author input.

| Choice                       | Pros                                                                                                    | Cons                                                                                                                                               |
| ---------------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| No flag (always on)          | Consistent with moving panels; no new API, docs, or tests; same behavior for dh.ui and non-dh.ui panels | Authors can't prevent pop-out for panels that don't make sense on their own (small helper panels, panels that depend on layout next to others)     |
| Per-panel flag               | Author control per panel; matches the PDF                                                               | New API to document and test; plumbing from Python through the document to the panel's pop-out action; dh.ui panels behave differently from others |
| App- or dashboard-level flag | One switch for apps that should never pop out (for example kiosk-style dashboards)                      | Coarser; still new API                                                                                                                             |

Adding a parameter later is not a breaking change, but removing one is. That
favors starting without the flag and adding it if authors ask for it.

### 2.3 If there is a flag, what is the default?

| Default | Pros                                                                                                   | Cons                                                                                            |
| ------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `True`  | Consistent with non-dh.ui panels; existing apps get pop-out with no changes                            | Apps not written with popouts in mind can be popped out                                         |
| `False` | Safe for existing apps; matches a literal reading of the PDF (authors opt in with `allow_popout=True`) | Users see pop-out on some dh.ui panels and not others; most existing apps never get the feature |

**Recommendation**: pop-out on for all eligible panels, without a flag in the
first release. Confirm with the PDF's authors whether `allow_popout=True`
means "this must exist" or "authors need control". If a flag is needed,
default it to on so it acts as an opt-out.

## 3. Panels that can't pop out

### 3.1 Eligibility by panel type

Some panels can't pop out for technical reasons. Users need to understand why
the action is missing or disabled.

| Panel type                               | 🟦 **Satellite Windows**     | 🟩 **Shared Render Windows**                              | 🟧 **Synced App Windows**                  |
| ---------------------------------------- | ---------------------------- | --------------------------------------------------------- | ------------------------------------------ |
| Tables, charts, widgets from a PQ        | Yes                          | Yes (variable name or shared ticket)                      | Yes                                        |
| Code Studio tables/charts                | Yes                          | Yes while the session is open (shared ticket)             | Yes while the session is open              |
| Derived tables (rollup, select distinct) | Yes                          | Yes with a shared ticket; grid state passed separately    | Yes (grid state rehydrated)                |
| Chart builder charts                     | Yes                          | Verify: source table + settings must be passed            | Yes (settings rehydrated)                  |
| Parameterized query results              | Yes                          | Shared ticket only; can't be restored after reload        | Verify                                     |
| dh.ui panels                             | Yes                          | Yes if the panel can be identified (key or root position) | Yes                                        |
| Console, notebook, log, command history  | Blocked until Monaco upgrade | Blocked (no object to load)                               | Likely yes (verify console session attach) |
| File explorer, other app panels          | Yes                          | Blocked (no object to load)                               | Yes                                        |
| Author or plugin opted out               | Blocked                      | Blocked                                                   | Blocked                                    |

```mermaid
---
title: Pop-out eligibility check
---
flowchart TD
  P[User picks Pop out] --> O{Author or plugin<br/>opted out?}
  O -->|Yes| X0[Disabled: not allowed for this panel]
  O -->|No| M{Option}
  M -->|"🟦 Satellite Windows"| S1{Monaco-based?}
  S1 -->|Yes| X1[Disabled: not supported yet]
  S1 -->|No| OK[Pops out]
  M -->|"🟩 Shared Render Windows"| R1{dh.ui panel?}
  R1 -->|Yes| R2{Panel identifiable<br/>in a new window?}
  R2 -->|No| X2[Disabled: can't be opened separately]
  R2 -->|Yes| OK
  R1 -->|No| R3{Backed by a<br/>loadable object?}
  R3 -->|No| X3[Disabled: app panel]
  R3 -->|Yes| OK
  M -->|"🟧 Synced App Windows"| A1{Can the panel be<br/>rehydrated from saved state?}
  A1 -->|No| X4[Disabled: can't be restored]
  A1 -->|Yes| OK
  classDef blue fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
  classDef green fill:#dcfce7,stroke:#16a34a,color:#14532d
  classDef orange fill:#ffedd5,stroke:#ea580c,color:#7c2d12
  class S1 blue
  class R1,R2,R3 green
  class A1 orange
```

### 3.2 How to present ineligible panels

| Presentation                  | Pros                               | Cons                              |
| ----------------------------- | ---------------------------------- | --------------------------------- |
| Hide the action               | Clean menus                        | Users don't know why it's missing |
| Disable with a tooltip        | Explains why ("Can't pop out yet") | Some visual noise                 |
| Show, then explain on failure | Discoverable                       | Feels broken                      |

**Recommendation**: disable with a tooltip that gives the reason. Reject
drops of ineligible panels outside the window with the same message.

## 4. How to pop out

### 4.1 Entry points

| Entry point                           | Discoverability  | 🟦 **Satellite Windows**                               | 🟩 **Shared Render Windows**          | 🟧 **Synced App Windows**   |
| ------------------------------------- | ---------------- | ------------------------------------------------------ | ------------------------------------- | --------------------------- |
| Right-click menu "Pop out"            | Medium           | Yes                                                    | Yes                                   | Yes                         |
| Stack header button                   | High             | Yes (golden-layout has a popout icon slot)             | Yes                                   | Yes                         |
| Drag a tab outside the browser window | Low, but natural | Yes (proven in the earlier spike)                      | Yes                                   | Yes                         |
| Drag a tab into an existing popout    | Natural          | No (golden-layout's drag can't cross windows; see 4.2) | No (separate apps; see 4.2)           | No (separate apps; see 4.2) |
| Keyboard shortcut                     | Low              | Yes                                                    | Yes                                   | Yes                         |
| "Move to window ▸" menu               | Medium           | Yes                                                    | Only once popouts hold several panels | Yes                         |

Technical limits that apply to every option:

- **Pop-up blocker**: the window must open directly in the user's click or
  mouse-up. All entry points above qualify, as long as nothing async happens
  before the window opens.
- **Drag between windows**: golden-layout drags with mouse events, which
  can't cross into another window. Dragging out of the main window works
  (the drop lands outside); dragging into another window does not. See 4.2
  for an alternative.
- **Drop position**: the popout opens where the tab was dropped. Placing it
  on another monitor needs the Window Management permission in Chromium.
- **Accessibility**: drag needs a menu or shortcut alternative.

```mermaid
---
title: Popping out a panel
---
sequenceDiagram
  actor U as User
  participant M as Main window
  participant P as Popout window
  U->>M: Right-click menu → Pop out (or button / drag out)
  M->>M: Check eligibility (section 3)
  M->>P: Open window (same click)
  alt Pop-up blocked
    M-->>U: Toast: allow pop-ups for this site
  else Opened
    M->>M: Move panel out of the dashboard
    P->>P: Render panel
  end
```

**Recommendation**: right-click menu "Pop out" and a stack header button first; drag
out of the window as a follow-up; "Move to window ▸" for combining.

### 4.2 Alternative: native drag and drop between windows

The browser's built-in HTML5 drag and drop (`draggable`, `dragstart`,
`dragover`, `drop`) carries data between windows of the same origin. It could
replace golden-layout's mouse-event drag for tabs:

- The source tab puts the panel id or its saved config on the drag with a
  custom type (for example `application/x-deephaven-panel`).
- The receiving window handles `drop` and adds the panel. The source removes
  it when the drag ends with a successful move.
- A drop outside every browser window is detected at drag end (no successful
  drop, plus screen position) and can still mean "pop out here".

Costs and limits:

- **No switching mid-drag**: a golden-layout drag can't turn into a native
  drag once started, so tabs would use native drag and drop for every drag,
  including within a window.
- **Drop zones rebuilt**: golden-layout's drop-zone highlighting, insertion
  indicator, and drag preview are built on mouse events and would be rebuilt
  on `dragover`. In effect, a rewrite of golden-layout's drag layer; the
  layout engine stays.
- **Less control over visuals**: the native drag image is static, with no live
  preview of the panel.
- **Source window goes quiet**: while the pointer is over another window, only
  that window receives events.
- **Browser quirks**: Firefox has had bugs reporting a zero screen position at
  drag end, which affects "drop on the desktop to pop out". Touch devices
  don't support HTML5 drag and drop.

What the receiving window does:

|             | 🟦 **Satellite Windows**                                           | 🟩 **Shared Render Windows**                                                               | 🟧 **Synced App Windows**                  |
| ----------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ | ------------------------------------------ |
| On drop     | Moves the panel between layouts; handled by the main window's code | The receiving page loads the panel from the dropped config; it must support several panels | Rebuilds the panel from the dropped config |
| Feasibility | Good                                                               | Only once popouts can hold several panels                                                  | Good                                       |

Native drag and drop is the only way to drag a tab into an existing popout or
between popouts. It is feasible for all three options but requires rewriting
golden-layout's drag layer.

**Hybrid variant**: keep golden-layout's existing drag on tab headers for moving
panels within a window, and add a separate "pop-out drag" icon on the panel
header that starts a native drag for moving between windows. This avoids
rewriting golden-layout's drag layer, but adds a second drag interaction users
have to learn, and still needs drop handling and drop-zone feedback in the
receiving window. Likely complicated; worth considering only if cross-window
drag becomes a requirement.

## 5. Multiple panels per window and panels from different dashboards

There are three levels of what a popout window can hold:

1. **Single panel**: a popout shows one panel. The exception is a dh.ui
   widget, whose panels could come together because they share one render.
2. **Several panels from one dashboard**: a popout has its own golden-layout,
   so users can arrange panels in stacks, rows, and columns, as in the main
   window.
3. **Several panels from several dashboards**: as level 2, plus a dashboard
   tab bar at the top of the popout so each dashboard's panels stay
   separate.

| Capability                               | 🟦 **Satellite Windows**                      | 🟩 **Shared Render Windows**                                                               | 🟧 **Synced App Windows**                     |
| ---------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------ | --------------------------------------------- |
| One panel per window                     | Yes                                           | Yes (simplest; first release)                                                              | Yes                                           |
| Several panels, one dashboard per window | Yes (tabs and stacks)                         | Only panels from the same dh.ui widget; otherwise the embed page must load several objects | Yes (tabs and stacks)                         |
| Several dashboards per window            | Yes (dashboard tabs at the top of the popout) | Much harder: one embed page loading objects from several dashboards and PQs                | Yes (dashboard tabs at the top of the popout) |

```mermaid
---
title: "Example: popout windows with dashboard tabs"
---
flowchart TB
  subgraph Main[Main window]
    DA[Dashboard A tab]
    DB[Dashboard B tab]
  end
  subgraph W1[Popout window 1]
    TA[Dashboard A tab] --> S1[Stack: Trades, Positions]
    TB[Dashboard B tab] --> S2[Stack: Risk chart]
  end
  subgraph W2[Popout window 2]
    TA2[Dashboard A tab] --> S3[Stack: Blotter]
  end
  DA -. owns .- TA
  DA -. owns .- TA2
  DB -. owns .- TB
```

Implications of mixing dashboards:

- Links (linker) still only connect panels from the same dashboard.
- Closing a dashboard tab in the popout returns that dashboard's panels.
- Closing a dashboard in the main window closes its panels in every popout.

**Recommendation**: tabs and dashboard tabs for 🟦 **Satellite Windows** and
🟧 **Synced App Windows**. For 🟩 **Shared Render Windows**, start with one
panel per window and revisit.

## 6. Workspace save and load

### 6.1 Storage options

| Option                    | What is stored where                                                                                                  | Pros                                                                                                                                                      | Cons                                                                                                                                                                                                                                                         |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Workspace row**         | A `popoutWindows` list in the user's `Workspace` row: window position, screen, and each window's panels per dashboard | One place for all popouts, including windows that mix dashboards; personal by nature; loads with the workspace; works the same in Community               | Grows the workspace row with panel state; every popout change rewrites the whole row; one writer needed, and the workspace is already last-write-wins across browser tabs                                                                                    |
| **Dashboard row**         | Each dashboard's `Dashboard` (or `DashboardOverride`) row records which of its panels are popped out and where        | Popout state lives with the panels it describes; deleting or sharing a dashboard naturally includes it                                                    | Popping out on a shared dashboard creates a `DashboardOverride`, so the user stops seeing the owner's updates; window positions are personal and device-specific but would sit in a shareable row; windows that mix dashboards are split across several rows |
| **New `Popout` row type** | One row per popout window (`dataType: 'PopoutWindow'`, owner = user), like `DraftQuery` and command history           | Personal and separate from shared data; no workspace or dashboard rewrites; each popout window can own and write its own row, so no single-writer problem | New storage class and migrations; orphaned rows to clean up if a window is lost; Community needs an equivalent (`localStorage` key)                                                                                                                          |

### 6.2 Does popping out change the saved dashboard layout?

Independent of where popout records live, there are two ways to treat the
dashboard's own layout:

| Approach                       | How it works                                                                                                        | Pros                                                                                                                  | Cons                                                                                                                               |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| **Remove from layout**         | Popping out removes the panel from the dashboard's saved layout; the popout record holds it                         | Saved layout matches what the main window shows                                                                       | On shared dashboards, every pop-out creates a `DashboardOverride`; share/export must merge popouts back in                         |
| **Overlay (layout unchanged)** | The saved layout keeps the panel; the popout record marks it as popped out, and the main window hides it at runtime | No overrides created just by popping out; share/export includes the panel automatically; returning a panel is trivial | Saved layout and the main window differ; the panel's state must be saved somewhere while it's popped out (popout record or layout) |

The overlay approach pairs naturally with the workspace row or a new popout
row.

### 6.3 Ramifications by technical option

| Storage           | 🟦 **Satellite Windows**                                                               | 🟩 **Shared Render Windows**                                                                                                            | 🟧 **Synced App Windows**                                                                       |
| ----------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| **Workspace row** | Simple: the main window already writes the workspace and owns all panels               | Popouts must send changes to the main window, which writes; if the main window is closed, changes are lost or queued in browser storage | The leader window or `SharedWorker` hub writes; works while any window is open                  |
| **Dashboard row** | Simple: the main window already autosaves dashboard rows; override side effect remains | Popout pages don't own the dashboard; changes must go through the main window; same lost-changes risk                                   | Every window loads the dashboard; writes must go through one leader to avoid clobbering the row |
| **Popout row**    | Works, but adds little: the main window could write it as easily as the workspace row  | Best fit: each popout writes its own row, so popouts persist state even while the main window is closed                                 | Good fit: each window writes its own row; no leader needed for popout state                     |

### 6.4 What users should expect

| Situation                       | 🟦 **Satellite Windows**                                                                                      | 🟩 **Shared Render Windows**                                                 | 🟧 **Synced App Windows**                           |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------- |
| Reload the main window          | Popouts close, then reopen in place with the same panels and state                                            | Popouts stay open; the main window finds them and rejoins their dh.ui render | Popouts stay open; the main window rejoins the sync |
| Close and reopen the browser    | Popouts reopen in place                                                                                       | Popouts reopen in place                                                      | Popouts reopen in place                             |
| App open in two browser tabs    | Only one tab should restore popouts; the other skips them                                                     | Same                                                                         | Same                                                |
| Log in on another machine       | Popouts reopen, fitted onto available screens                                                                 | Same                                                                         | Same                                                |
| Pop-up blocker on restore       | Banner: "N popped-out windows were not restored. [Restore] [Return to dashboard]"                             | Same                                                                         | Same                                                |
| Share/export a dashboard        | Depends on 6.2: included automatically with the overlay approach; merged back in when removed from the layout | Same                                                                         | Same                                                |
| Open a dashboard someone shared | Opens docked; no popouts                                                                                      | Same                                                                         | Same                                                |

```mermaid
---
title: Restoring popouts on load
---
sequenceDiagram
  participant M as Main window
  participant S as Workspace (server)
  participant P as Popout
  M->>S: Load workspace and popout records
  loop Each popout record
    alt Popout already open (🟩 / 🟧)
      M->>P: Reconnect
    else Not open
      M->>P: Open at saved position
      alt Blocked
        M-->>M: Show restore banner
      else Opened
        P->>P: Render panels from saved state
      end
    end
  end
  P-->>S: Panel state and position changes (directly with a popout row, otherwise through the main window)
```

## 7. State updates in popped-out panels

Users expect a popped-out panel to behave exactly as it did docked: live data
ticks, and changes in one window show in the others.

| What changes                               | 🟦 **Satellite Windows** | 🟩 **Shared Render Windows**          | 🟧 **Synced App Windows**                                              |
| ------------------------------------------ | ------------------------ | ------------------------------------- | ---------------------------------------------------------------------- |
| Live table data                            | Yes                      | Yes (each window subscribes)          | Yes (each window subscribes)                                           |
| dh.ui `use_state` / effects                | Shared, effects run once | Shared, effects run once (one render) | Separate per window, unless the connection is held in a `SharedWorker` |
| Linked filters across windows              | Yes                      | Needs cross-window messaging          | Yes (synced)                                                           |
| Grid state (sorts, filters, column widths) | Saved with the panel     | Saved with the popout record          | Saved with the panel, synced                                           |
| Theme and settings changes                 | Immediate                | Needs cross-window messaging          | Yes (synced)                                                           |
| Server disconnect / PQ restart             | Same handling as docked  | Each window handles it separately     | Each window handles it separately                                      |

Without a shared render, dh.ui authors would have to move shared state into
`create_user_state` stores and audit `use_effect`, which runs in every window.

```mermaid
---
title: dh.ui state update through a shared render
---
sequenceDiagram
  actor U as User
  participant P as Popout (dh.ui panel)
  participant R as Server render (shared)
  participant M as Main window (dh.ui panel)
  Note over P,M: 🟦 Satellite Windows and 🟩 Shared Render Windows
  U->>P: Click button
  P->>R: callCallable
  R->>R: set_state → re-render once (effects run once)
  R-->>P: documentPatched
  R-->>M: documentPatched
```

**Recommendation**: whichever option is chosen, dh.ui panels must share one
render. Two copies of a dh.ui panel with different state would surprise
users.

## 8. Closing windows

Assumption: closing a popout returns its panels to their dashboards, so
nothing is lost by accident. Closing the last tab in a popout closes the
window.

| Event                                         | 🟦 **Satellite Windows**                           | 🟩 **Shared Render Windows**                   | 🟧 **Synced App Windows**                      |
| --------------------------------------------- | -------------------------------------------------- | ---------------------------------------------- | ---------------------------------------------- |
| User closes the popout window                 | Panels return to their dashboards                  | Same                                           | Same                                           |
| User closes a panel tab in the popout         | Panel closes (goes to the dashboard's closed list) | Same                                           | Same                                           |
| User closes a dashboard tab in the popout     | That dashboard's panels return to it               | n/a (one panel per window at first)            | That dashboard's panels return to it           |
| Last panel/tab in a popout closes             | Window closes                                      | Same                                           | Same                                           |
| User closes a dashboard in the main window    | Its panels in popouts close; empty popouts close   | Same                                           | Same                                           |
| Main window reloads                           | Popouts close and reopen                           | Popouts stay open                              | Popouts stay open                              |
| Main window closes                            | Popouts close; restored next session               | Popouts stay open                              | Popouts stay open                              |
| Popout closes while the main window is closed | n/a                                                | Panels marked as returned; docked on next load | Panels marked as returned; docked on next load |

```mermaid
---
title: Panel lifecycle
---
stateDiagram-v2
  [*] --> Docked
  Docked --> PoppedOut: Pop out
  PoppedOut --> Docked: Close popout window
  PoppedOut --> Docked: Return to dashboard
  PoppedOut --> Closed: Close panel tab
  Docked --> Closed: Close panel tab
  PoppedOut --> Restoring: Main window reload (🟦 only)
  Restoring --> PoppedOut: Reopened
  Restoring --> Blocked: Pop-up blocked
  Blocked --> PoppedOut: Restore
  Blocked --> Docked: Return to dashboard
  Closed --> [*]
```

## 9. Other UX concerns

### 9.1 What stays in the main window

| Choice                                            | Pros                              | Cons                                                   |
| ------------------------------------------------- | --------------------------------- | ------------------------------------------------------ |
| Panel moves out; nothing left behind              | Clean; frees space                | Users may lose track of where it went                  |
| Placeholder tab ("Popped out ↗", click to focus) | Easy to find; one click to return | Uses a tab slot                                        |
| Panel mirrored in both windows                    | Possible with a shared render     | Duplicate subscriptions; confusing which one is "real" |

Mirroring is natural for dh.ui panels under 🟩 **Shared Render Windows**,
where both windows attach to the same render. Under 🟦 **Satellite Windows**
and 🟧 **Synced App Windows** it would mean two copies of the same panel.

### 9.2 Finding popped-out panels

- A "Windows" menu or indicator in the main window listing popouts, with
  "Focus" and "Return to dashboard".
- Opening a panel that is already popped out focuses its window instead of
  opening a duplicate.
- Popout window title: "{dashboard} – {panel}".

### 9.3 Multi-monitor placement

- Chromium asks for the Window Management permission the first time a user
  pops out, so popouts reopen on the right monitor. Firefox and Safari keep
  windows on the current screen.
- Explain the permission prompt before it appears.

### 9.4 Pop-up blocker

- First pop-out: if blocked, show how to allow pop-ups for the site.
- Restoring several windows on reload may need pop-ups allowed.

### 9.5 Linking across windows

- Can users link panels in different windows? Linker overlay lines can't be
  drawn across windows. Option: show a link indicator on each end instead.

### 9.6 Focus and keyboard

- Keyboard shortcuts work in the focused window.
- Copy/paste works in popouts (the clipboard must come from the focused
  window).

### 9.7 Permissions

- View-only users and view-only dashboards: can they pop out? Popping out
  doesn't change the dashboard's saved layout, so likely yes.

### 9.8 Errors

- Worker or PQ restarts: the popout shows the same error/reconnect UI as a
  docked panel.
- Code Studio session ends: under 🟩 **Shared Render Windows** and
  🟧 **Synced App Windows**, popouts backed by it show "Session ended" with
  "Return to dashboard".

### 9.9 Limits

- Should there be a maximum number of popouts? 🟩 **Shared Render Windows**
  and 🟧 **Synced App Windows** cost a connection and an app instance per
  window. 🟦 **Satellite Windows** costs one connection in total.

### 9.10 Mobile and unsupported browsers

- Hide pop-out where popup windows aren't practical (mobile).

### 9.11 Future: author-declared multi-window layouts

- A possible dh.ui API (for example `ui.multi_dashboard`) could let authors
  declare layouts that span several windows. Out of scope for this document.

## 10. Open questions

1. Does the PDF's `allow_popout=True` require an author flag, or is pop-out
   on for all eligible panels enough? If a flag is needed, should it default
   to `True` or `False`? (section 2)
2. Is drag-out-of-window required for the first release, or are the
   right-click menu and header button enough? Is dragging between windows
   (native or hybrid drag and drop) needed later? (section 4)
3. Which level should a popout support: single panel, several panels from one
   dashboard, or several dashboards? Under 🟩 **Shared Render Windows**, is
   one panel per window acceptable for the first release? (section 5)
4. Where are popouts saved: workspace row, dashboard row, or a new popout row?
   (section 6.1)
5. Does popping out remove the panel from the saved dashboard layout, or is
   it an overlay that leaves the layout unchanged? (section 6.2)
6. Is the assumption that closing a popout returns its panels to their
   dashboards correct? (section 8)
7. What stays in the main window: nothing, a placeholder tab, or a mirror?
   (section 9.1)
8. Should panels be linkable across windows? (section 9.5)
9. Should view-only users be able to pop out? (section 9.7)
10. Is there a limit on the number of popouts? (section 9.9)
