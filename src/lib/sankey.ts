export interface SankeyInput {
  key: string;
  name: string;
  cents: number;
}
export interface SankeyNode extends SankeyInput {
  x: number;
  y: number;
  height: number;
}
export interface SankeyLayout {
  left: SankeyNode[];
  middle: { x: number; y: number; height: number; cents: number };
  right: SankeyNode[];
  /** Ribbon outlines, in the same order as `left` and `right`. */
  leftPaths: string[];
  rightPaths: string[];
}

/** A ribbon between two vertical edges, `h` tall at both ends. */
function ribbon(x0: number, y0: number, x1: number, y1: number, h: number): string {
  const mid = (x0 + x1) / 2;
  return (
    `M${x0},${y0}C${mid},${y0} ${mid},${y1} ${x1},${y1}` +
    `V${y1 + h}C${mid},${y1 + h} ${mid},${y0 + h} ${x0},${y0 + h}Z`
  );
}

/**
 * Lays out money coming in on the left, joined in the middle, going out on
 * the right. Both sides must add up to the same total; the caller adds "Left
 * over" or "From savings" to make that so.
 */
export function layoutSankey(
  left: SankeyInput[],
  right: SankeyInput[],
  { width, height, node = 10, gap = 14 }: { width: number; height: number; node?: number; gap?: number },
): SankeyLayout {
  const total = left.reduce((n, s) => n + s.cents, 0);
  const tallest = Math.max(left.length, right.length, 1);
  const scale = total > 0 ? (height - gap * (tallest - 1)) / total : 0;
  const midX = (width - node) / 2;
  const midHeight = total * scale;
  const midY = (height - midHeight) / 2;

  const place = (items: SankeyInput[], x: number): SankeyNode[] => {
    let y = (height - midHeight - gap * (items.length - 1)) / 2;
    return items.map((s) => {
      const n = { ...s, x, y, height: s.cents * scale };
      y += n.height + gap;
      return n;
    });
  };
  const join = (nodes: SankeyNode[], path: (n: SankeyNode, y: number) => string) => {
    let y = midY;
    return nodes.map((n) => {
      const d = path(n, y);
      y += n.height;
      return d;
    });
  };
  const l = place(left, 0);
  const r = place(right, width - node);
  return {
    left: l,
    middle: { x: midX, y: midY, height: midHeight, cents: total },
    right: r,
    leftPaths: join(l, (n, y) => ribbon(node, n.y, midX, y, n.height)),
    rightPaths: join(r, (n, y) => ribbon(midX + node, y, n.x, n.y, n.height)),
  };
}
