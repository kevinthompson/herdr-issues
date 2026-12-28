// An issue's status icon on its row in the list. When the tracker is writable, clicking it changes the status
// instead of opening the issue; otherwise it only shows the status, and a click on it reaches the row.
import { div, svg } from "gpui-kit";
import { statusIcon } from "./core.js";
import { statusColor } from "./colors.js";

/** @import { Context } from "gpui-kit" */
/** @import { Issue } from "./core.js" */
/** @import { Theme } from "./menu.js" */

const ICON_PX = 14;
const TARGET_PX = 20;
const ICON_ALIGNED_WITH_TITLE_PX = (ICON_PX - TARGET_PX) / 2;
const UNKNOWN_STATUS_ICON = "mods/issues/icons/circle-dashed.svg";

/**
 * @param {Pick<Issue, "id" | "status">} issue
 * @param {{ writable: boolean, onClick: (cx: Context) => void }} options
 * @param {Theme} t
 */
export const statusButton = ({ id, status }, { writable, onClick }, t) =>
  div()
    .id(`row-status-${id}`)
    .flex_none()
    .size(TARGET_PX)
    .ml(ICON_ALIGNED_WITH_TITLE_PX)
    .flex()
    .items_center()
    .justify_center()
    .rounded(4)
    .when(writable, (e) =>
      e
        .cursor_pointer()
        .tooltip("Change status")
        .hover((s) => s.bg(t.hover))
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_mouse_up("left", (_e, cx) => cx.stop_propagation())
        .on_click((_e, cx) => onClick(cx)),
    )
    .child(
      svg(statusIcon(status) ?? UNKNOWN_STATUS_ICON)
        .flex_none()
        .size(ICON_PX)
        .text_color(statusColor(status) ?? t.muted),
    );
