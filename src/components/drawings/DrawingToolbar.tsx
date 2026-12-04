import { AlignVerticalSpaceAround, ArrowRightFromLine, Eye, EyeOff, Lock, Minus, MousePointer2, MoveHorizontal, MoveUpRight, RectangleHorizontal, Ruler, SeparatorVertical, Slash, Trash2, Type, type LucideIcon } from "lucide-react";
import { TOOL_LABEL, type DrawingTool } from "./geometry";

const TOOLS: Array<{ tool: DrawingTool; icon: LucideIcon; key?: string }> = [
  { tool: "trendLine", icon: Slash, key: "Alt+T" },
  { tool: "ray", icon: MoveUpRight },
  { tool: "extendedLine", icon: MoveHorizontal },
  { tool: "horizontalLine", icon: Minus, key: "Alt+H" },
  { tool: "horizontalRay", icon: ArrowRightFromLine },
  { tool: "verticalLine", icon: SeparatorVertical, key: "Alt+V" },
  { tool: "rectangle", icon: RectangleHorizontal },
  { tool: "fibRetracement", icon: AlignVerticalSpaceAround, key: "Alt+F" },
  { tool: "measure", icon: Ruler },
  { tool: "text", icon: Type },
];

/** Keyboard shortcuts TradingView uses for its most common tools. */
export const TOOL_SHORTCUTS: Record<string, DrawingTool> = { t: "trendLine", h: "horizontalLine", v: "verticalLine", f: "fibRetracement" };

/** TradingView's left-hand drawing toolbar: cursor, line tools, then stay-in-drawing-mode, hide and remove-all. */
export function DrawingToolbar({
  activeTool,
  onTool,
  keepTool,
  onKeepTool,
  hidden,
  onHidden,
  count,
  onRemoveAll,
  disabled,
}: {
  activeTool: DrawingTool | null;
  onTool: (tool: DrawingTool | null) => void;
  keepTool: boolean;
  onKeepTool: (keep: boolean) => void;
  hidden: boolean;
  onHidden: (hidden: boolean) => void;
  count: number;
  onRemoveAll: () => void;
  /** Price-based chart types (Renko, Kagi...) have no time axis to anchor drawings to. */
  disabled: boolean;
}) {
  const off = disabled || hidden;
  return (
    <div className="drawing-tools" role="toolbar" aria-label="Drawing tools" aria-orientation="vertical">
      <button type="button" className={activeTool === null ? "active" : ""} onClick={() => onTool(null)} aria-pressed={activeTool === null} title="Cursor (Esc)">
        <MousePointer2 size={16} />
      </button>
      {TOOLS.map(({ tool, icon: Icon, key }) => (
        <button
          key={tool}
          type="button"
          className={activeTool === tool ? "active" : ""}
          onClick={() => onTool(activeTool === tool ? null : tool)}
          aria-pressed={activeTool === tool}
          disabled={off}
          title={`${TOOL_LABEL[tool]}${key ? ` (${key})` : ""}${disabled ? " - time-based chart types only" : ""}`}
          aria-label={TOOL_LABEL[tool]}
        >
          <Icon size={16} />
        </button>
      ))}
      <span className="drawing-tools-divider" />
      <button type="button" className={keepTool ? "active" : ""} onClick={() => onKeepTool(!keepTool)} aria-pressed={keepTool} title="Stay in drawing mode" aria-label="Stay in drawing mode">
        <Lock size={15} />
      </button>
      <button type="button" className={hidden ? "active" : ""} onClick={() => onHidden(!hidden)} aria-pressed={hidden} disabled={count === 0 && !hidden} title={hidden ? "Show drawings" : "Hide drawings"} aria-label={hidden ? "Show drawings" : "Hide drawings"}>
        {hidden ? <EyeOff size={15} /> : <Eye size={15} />}
      </button>
      <button type="button" onClick={onRemoveAll} disabled={count === 0} title={`Remove ${count} drawing${count === 1 ? "" : "s"}`} aria-label="Remove all drawings">
        <Trash2 size={15} />
      </button>
    </div>
  );
}
